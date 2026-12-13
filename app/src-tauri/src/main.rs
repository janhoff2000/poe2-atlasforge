// No console window in release builds on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use std::time::Instant;

use atlasforge_core::{list_saved_builds, pob_build_dir, BuildStats, Engine, EngineConfig, EngineHandle, SavedBuild};
use serde::Serialize;
use tauri::State;

/// What every calculating command returns to the UI.
#[derive(Serialize)]
struct CalcResult {
    stats: BuildStats,
    /// Time the engine spent on the action (load + calculate), in milliseconds.
    elapsed_ms: f64,
}

/// Runs an engine action off the UI threads and returns the resulting stats.
async fn calculate<F>(engine: &EngineHandle, action: F) -> Result<CalcResult, String>
where
    F: FnOnce(&mut Engine) -> atlasforge_core::Result<()> + Send + 'static,
{
    let engine = engine.clone();
    tauri::async_runtime::spawn_blocking(move || {
        engine.call(move |engine| {
            let started = Instant::now();
            action(engine)?;
            let elapsed_ms = started.elapsed().as_secs_f64() * 1000.0;
            Ok(CalcResult { stats: engine.stats()?, elapsed_ms })
        })
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())
}

/// Starts a fresh level-1 character. The first call also waits for the engine to boot.
#[tauri::command]
async fn new_build(engine: State<'_, EngineHandle>) -> Result<CalcResult, String> {
    calculate(&engine, |engine| engine.new_build()).await
}

/// Loads a PoB build code or build XML.
#[tauri::command]
async fn load_build(engine: State<'_, EngineHandle>, code: String) -> Result<CalcResult, String> {
    calculate(&engine, move |engine| engine.load_build_code(&code)).await
}

/// Path of Building's build folder and the builds in it.
#[derive(Serialize)]
struct SavedBuilds {
    /// `None` when Path of Building (PoE2) has never saved a build on this computer.
    dir: Option<PathBuf>,
    builds: Vec<SavedBuild>,
}

/// Lists the builds saved by the installed Path of Building, as its own build list does.
#[tauri::command]
async fn saved_builds() -> Result<SavedBuilds, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let Some(dir) = pob_build_dir() else {
            return Ok(SavedBuilds { dir: None, builds: Vec::new() });
        };
        let builds = list_saved_builds(&dir)?;
        Ok(SavedBuilds { dir: Some(dir), builds })
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e: atlasforge_core::Error| e.to_string())
}

/// Opens a build file saved by Path of Building.
#[tauri::command]
async fn open_saved_build(engine: State<'_, EngineHandle>, path: PathBuf) -> Result<CalcResult, String> {
    calculate(&engine, move |engine| engine.load_file(&path)).await
}

fn main() {
    // The engine boots on its own thread while the window opens.
    let engine = EngineHandle::spawn(EngineConfig::default()).expect("could not start the engine thread");

    tauri::Builder::default()
        .manage(engine)
        .invoke_handler(tauri::generate_handler![new_build, load_build, saved_builds, open_saved_build])
        .run(tauri::generate_context!())
        .expect("error while running PoE2 Atlasforge");
}
