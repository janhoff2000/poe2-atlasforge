use std::sync::mpsc;
use std::thread;

use crate::{Engine, EngineConfig, Error, Result};

type Job = Box<dyn FnOnce(Result<&mut Engine, &Error>) + Send>;

/// A cheap, cloneable handle to an [`Engine`] running on its own thread.
///
/// Lua can only run on one thread at a time, so every request is queued and
/// executed in order on the engine thread. Use this from apps and servers.
#[derive(Clone)]
pub struct EngineHandle {
    jobs: mpsc::Sender<Job>,
}

impl EngineHandle {
    /// Starts the engine thread and returns immediately. The engine boots in
    /// the background; requests made meanwhile wait until it is ready.
    pub fn spawn(config: EngineConfig) -> Result<Self> {
        let (jobs, queue) = mpsc::channel::<Job>();
        thread::Builder::new()
            .name("pob-engine".into())
            // PoB's calculations recurse deeply; give LuaJIT plenty of C stack.
            .stack_size(16 * 1024 * 1024)
            .spawn(move || {
                let mut engine = Engine::new(&config).map_err(|e| Error::Init(e.to_string()));
                for job in queue {
                    match &mut engine {
                        Ok(engine) => job(Ok(engine)),
                        Err(err) => job(Err(err)),
                    }
                }
            })?;
        Ok(Self { jobs })
    }

    /// Runs `f` on the engine thread and waits for its result.
    pub fn call<R, F>(&self, f: F) -> Result<R>
    where
        R: Send + 'static,
        F: FnOnce(&mut Engine) -> Result<R> + Send + 'static,
    {
        let (reply, response) = mpsc::sync_channel(1);
        let job: Job = Box::new(move |engine| {
            let result = match engine {
                Ok(engine) => f(engine),
                Err(err) => Err(err.clone()),
            };
            let _ = reply.send(result);
        });
        self.jobs.send(job).map_err(|_| Error::Stopped)?;
        response.recv().map_err(|_| Error::Stopped)?
    }
}
