use super::SaveRequest;
use std::{future::Future, io, path::PathBuf, time::Duration};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::windows::named_pipe::{ClientOptions, NamedPipeClient, NamedPipeServer, ServerOptions},
    time::timeout,
};
use uuid::Uuid;

fn endpoint() -> io::Result<PathBuf> {
    let root =
        std::env::var_os("LOCALAPPDATA").ok_or_else(|| io::Error::other("Missing LOCALAPPDATA"))?;
    Ok(PathBuf::from(root).join("Atlasforge").join("approval-v1"))
}

fn name(id: Uuid) -> String {
    format!(r"\\.\pipe\atlasforge-{id}")
}

pub struct Listener(NamedPipeServer, Uuid);

impl Listener {
    pub fn start() -> io::Result<Self> {
        Self::publish(&endpoint()?)
    }

    fn publish(path: &std::path::Path) -> io::Result<Self> {
        let id = Uuid::new_v4();
        let server = ServerOptions::new()
            .first_pipe_instance(true)
            .reject_remote_clients(true)
            .create(name(id))?;
        let dir = path.parent().unwrap();
        std::fs::create_dir_all(dir)?;
        let file = tempfile::NamedTempFile::new_in(dir)?;
        std::fs::write(file.path(), id.as_bytes())?;
        file.persist(path)?;
        Ok(Self(server, id))
    }

    pub async fn accept(&mut self) -> io::Result<SaveRequest> {
        self.0.connect().await?;
        timeout(Duration::from_secs(5), async {
            let len = self.0.read_u16().await?;
            let mut data = vec![0; len.into()];
            self.0.read_exact(&mut data).await?;
            Ok(serde_json::from_slice(&data)?)
        })
        .await?
    }

    pub async fn respond(
        &mut self,
        decision: impl Future<Output = bool>,
    ) -> io::Result<Option<PathBuf>> {
        let approved = tokio::select! {
            approved = decision => approved,
            disconnected = self.0.read_u8() => return Err(io::Error::other(format!("Save request ended: {disconnected:?}"))),
        };
        self.0.write_u8(u8::from(approved)).await?;
        timeout(Duration::from_secs(30), async {
            let len = self.0.read_u16().await?;
            if !approved {
                return Ok(None);
            }
            let mut data = vec![0; len.into()];
            self.0.read_exact(&mut data).await?;
            let saved = serde_json::from_slice(&data)?;
            self.0.write_u8(1).await?;
            Ok(Some(saved))
        })
        .await?
    }

    pub fn disconnect(&mut self) -> io::Result<()> {
        self.0 = ServerOptions::new()
            .reject_remote_clients(true)
            .create(name(self.1))?;
        Ok(())
    }
}

async fn request(
    path: &std::path::Path,
    request: &SaveRequest,
) -> io::Result<Option<NamedPipeClient>> {
    let mut pipe = (|| {
        let id = Uuid::from_slice(&std::fs::read(path)?).map_err(io::Error::other)?;
        ClientOptions::new().open(name(id))
    })()
    .map_err(|e| {
        io::Error::other(format!(
            "Open Atlasforge and finish any pending save before requesting approval ({e})."
        ))
    })?;
    let data = serde_json::to_vec(request)?;
    pipe.write_u16(data.len().try_into().map_err(io::Error::other)?)
        .await?;
    pipe.write_all(&data).await?;
    if pipe.read_u8().await? == 1 {
        Ok(Some(pipe))
    } else {
        pipe.write_u16(0).await?;
        Ok(None)
    }
}

async fn notify(mut pipe: NamedPipeClient, path: &std::path::Path) -> io::Result<()> {
    let data = serde_json::to_vec(path)?;
    pipe.write_u16(data.len().try_into().map_err(io::Error::other)?)
        .await?;
    pipe.write_all(&data).await?;
    timeout(Duration::from_secs(5), pipe.read_u8()).await??;
    Ok(())
}

pub fn confirm(save: &SaveRequest) -> io::Result<Option<super::OnSaved>> {
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?;
    let pipe = runtime.block_on(async {
        timeout(Duration::from_secs(120), request(&endpoint()?, save)).await?
    })?;
    let Some(pipe) = pipe else { return Ok(None) };
    Ok(Some(Box::new(move |path| {
        if let Err(error) = runtime.block_on(notify(pipe, path)) {
            eprintln!("Build saved but Atlasforge could not refresh: {error}");
        }
    })))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn approvals_are_per_request_and_require_an_open_app() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("endpoint");
        let save = SaveRequest {
            destination: "AI - Example.xml".into(),
            replace_library: None,
            character: "Level 50".into(),
        };
        assert!(request(&path, &save).await.is_err());
        let mut listener = Listener::publish(&path).unwrap();
        for approved in [false, true, false] {
            let server = async {
                assert_eq!(listener.accept().await.unwrap(), save);
                let saved = listener.respond(async { approved }).await.unwrap();
                assert_eq!(
                    saved,
                    approved.then(|| PathBuf::from("AI - Example (2).xml"))
                );
                listener.disconnect().unwrap();
            };
            timeout(Duration::from_secs(8), async {
                tokio::join!(
                    async {
                        let pipe = request(&path, &save).await.unwrap();
                        assert_eq!(pipe.is_some(), approved);
                        if let Some(pipe) = pipe {
                            notify(pipe, std::path::Path::new("AI - Example (2).xml"))
                                .await
                                .unwrap();
                        }
                    },
                    server
                )
            })
            .await
            .unwrap();
        }
        let failed_save = async {
            let pipe = request(&path, &save).await.unwrap().unwrap();
            drop(pipe);
        };
        let server = async {
            assert_eq!(listener.accept().await.unwrap(), save);
            assert!(listener.respond(async { true }).await.is_err());
        };
        timeout(Duration::from_secs(8), async {
            tokio::join!(failed_save, server)
        })
        .await
        .unwrap();
        drop(listener);
        assert!(request(&path, &save).await.is_err());
    }
}
