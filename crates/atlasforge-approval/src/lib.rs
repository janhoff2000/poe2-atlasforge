#[derive(serde::Serialize, serde::Deserialize, Debug, PartialEq)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(deny_unknown_fields)]
pub struct SaveRequest {
    pub destination: String,
    pub replace_library: Option<String>,
    pub character: String,
}

#[cfg(windows)]
mod pipe;
#[cfg(windows)]
pub use pipe::*;

#[cfg(not(windows))]
pub fn confirm(_: &SaveRequest) -> std::io::Result<Option<OnSaved>> {
    Err(std::io::Error::other(
        "Open Atlasforge on Windows to approve saves.",
    ))
}

pub type OnSaved = Box<dyn FnOnce(&std::path::Path)>;
