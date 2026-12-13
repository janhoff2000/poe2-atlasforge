// No console window in release builds on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::time::Instant;

use atlasforge_core::{BuildStats, Engine, EngineConfig, EngineHandle};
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

fn main() {
    // The engine boots on its own thread while the window opens.
    let engine = EngineHandle::spawn(EngineConfig::default()).expect("could not start the engine thread");

    tauri::Builder::default()
        .manage(engine)
        .invoke_handler(tauri::generate_handler![new_build, load_build])
        .run(tauri::generate_context!())
        .expect("error while running PoE2 Atlasforge");
}
