use atlasforge_approval::SaveRequest;
use serde::Serialize;
use std::{path::PathBuf, sync::Mutex};
use tauri::{ipc::Channel, State};
use tokio::sync::oneshot;

struct Pending {
    id: u32,
    decision: oneshot::Sender<bool>,
    result: oneshot::Receiver<Result<Option<PathBuf>, String>>,
}

#[derive(Default)]
pub struct Approvals {
    task: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
    pending: Mutex<Option<Pending>>,
}

#[derive(Serialize, specta::Type)]
pub struct Prompt {
    id: u32,
    request: SaveRequest,
}

#[tauri::command]
pub async fn answer_save(
    state: State<'_, Approvals>,
    id: u32,
    approved: bool,
) -> Result<Option<PathBuf>, String> {
    let pending = state
        .pending
        .lock()
        .unwrap()
        .take_if(|current| current.id == id)
        .ok_or("This save request has expired.")?;
    pending
        .decision
        .send(approved)
        .map_err(|_| "The assistant disconnected.")?;
    pending
        .result
        .await
        .map_err(|_| "The assistant disconnected.")?
}

#[tauri::command]
pub async fn watch_saves(
    window: tauri::Window,
    channel: Channel<Option<Prompt>>,
    state: State<'_, Approvals>,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        let listener = atlasforge_approval::Listener::start().map_err(|e| e.to_string())?;
        let mut task = state.task.lock().unwrap();
        if let Some(old) = task.replace(tauri::async_runtime::spawn(serve(
            window, channel, listener,
        ))) {
            old.abort();
        }
    }
    #[cfg(not(windows))]
    let _ = (window, channel, &state.task);
    Ok(())
}

#[cfg(windows)]
async fn serve(
    window: tauri::Window,
    channel: Channel<Option<Prompt>>,
    mut listener: atlasforge_approval::Listener,
) {
    use std::sync::atomic::{AtomicU32, Ordering};
    use tauri::Manager;
    static NEXT: AtomicU32 = AtomicU32::new(1);
    let state = window.state::<Approvals>();
    loop {
        match listener.accept().await {
            Ok(request) => {
                let id = NEXT.fetch_add(1, Ordering::Relaxed);
                let (reply, decision) = oneshot::channel();
                let (done, result) = oneshot::channel();
                *state.pending.lock().unwrap() = Some(Pending {
                    id,
                    decision: reply,
                    result,
                });
                if let Err(error) = channel.send(Some(Prompt { id, request })) {
                    eprintln!("Cannot display save request: {error}");
                    state.pending.lock().unwrap().take();
                    return;
                }
                if let Err(error) =
                    window.request_user_attention(Some(tauri::UserAttentionType::Informational))
                {
                    eprintln!("Cannot flag save request: {error}");
                }
                let outcome = listener
                    .respond(async { decision.await.unwrap_or(false) })
                    .await
                    .map_err(|e| {
                        format!("Could not confirm the save. Check the build library. ({e})")
                    });
                if let Err(Err(error)) = done.send(outcome) {
                    eprintln!("{error}");
                }
                state.pending.lock().unwrap().take();
                if let Err(error) = channel.send(None) {
                    eprintln!("Cannot dismiss save request: {error}");
                    return;
                }
            }
            Err(error) => eprintln!("Cannot read save request: {error}"),
        }
        if let Err(error) = listener.disconnect() {
            eprintln!("Cannot reset approval pipe: {error}");
            return;
        }
    }
}
