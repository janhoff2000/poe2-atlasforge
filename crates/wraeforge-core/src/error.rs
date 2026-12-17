use std::path::PathBuf;

/// Errors carry plain messages so they can cross threads and reach the UI.
#[derive(Debug, Clone, thiserror::Error)]
pub enum Error {
    #[error("Path of Building engine not found at {0} (run `git submodule update --init`)")]
    EngineNotFound(PathBuf),
    #[error("engine failed to start: {0}")]
    Init(String),
    #[error("engine error: {0}")]
    Lua(String),
    #[error("invalid build code: {0}")]
    BuildCode(String),
    #[error("I/O error: {0}")]
    Io(String),
    #[error("engine thread has stopped")]
    Stopped,
}

pub type Result<T, E = Error> = std::result::Result<T, E>;

impl From<mlua::Error> for Error {
    fn from(err: mlua::Error) -> Self {
        Error::Lua(err.to_string())
    }
}

impl From<std::io::Error> for Error {
    fn from(err: std::io::Error) -> Self {
        Error::Io(err.to_string())
    }
}
