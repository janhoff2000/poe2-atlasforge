use std::{fs, io::Write, path::Path, time::Duration};

use atlasforge_core::{EngineHandle, ExportOptions, PlannerExport, PlannerFile};
use tauri::State;

use super::run;

#[tauri::command]
pub async fn export_options(engine: State<'_, EngineHandle>) -> Result<ExportOptions, String> {
    run(&engine, |engine| engine.export_options()).await
}

#[tauri::command]
pub async fn export_code(engine: State<'_, EngineHandle>, support: bool) -> Result<String, String> {
    run(&engine, move |engine| engine.export_code(support)).await
}

#[tauri::command]
pub async fn share_code(engine: State<'_, EngineHandle>, site: String, code: String) -> Result<String, String> {
    let target = run(&engine, move |engine| engine.share_site(&site)).await?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent(concat!("Atlasforge/", env!("CARGO_PKG_VERSION")))
        .build().map_err(|e| e.to_string())?;
    let response = client.post(target.url)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(target.fields + &code)
        .send().await.map_err(|e| e.to_string())?;
    if !response.status().is_success() {
        return Err(format!("The sharing site returned {}.", response.status()));
    }
    let body = response.text().await.map_err(|e| e.to_string())?;
    let link = target.prefix + body.trim();
    run(&engine, move |engine| engine.build_url(&link).map(|_| link)).await
}

#[tauri::command]
pub async fn planner_path(engine: State<'_, EngineHandle>, name: String, tree: u32) -> Result<String, String> {
    run(&engine, move |engine| engine.planner_path(&name, tree)).await
}

fn folder(path: &str) -> Result<&Path, String> {
    let file = Path::new(path);
    if !file.is_absolute() || file.extension().is_none_or(|ext| !ext.eq_ignore_ascii_case("build"))
        || file.components().any(|part| matches!(part, std::path::Component::Normal(s) if s.to_string_lossy().contains(':')))
    {
        return Err("Enter an absolute path ending in .build.".into());
    }
    file.parent().ok_or_else(|| "Missing export folder".into())
}

#[tauri::command]
pub async fn open_planner_folder(path: String) -> Result<(), String> {
    let dir = folder(&path)?;
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    std::process::Command::new("explorer.exe").arg(dir).spawn().map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(serde::Serialize, specta::Type)]
pub struct ExportResult {
    conflicts: Vec<String>,
    written: Vec<String>,
}

fn write_files(files: Vec<PlannerFile>, replace: &[String]) -> Result<ExportResult, String> {
    let mut result = ExportResult { conflicts: vec![], written: vec![] };
    for file in &files {
        folder(&file.path)?;
        if Path::new(&file.path).try_exists().map_err(|e| e.to_string())? {
            result.conflicts.push(file.path.clone());
        }
    }
    if !result.conflicts.is_empty() && result.conflicts != replace {
        return Ok(result);
    }
    result.conflicts.clear();
    for file in files {
        let dir = folder(&file.path)?;
        let save = || -> std::io::Result<()> {
            fs::create_dir_all(dir)?;
            let mut temp = tempfile::NamedTempFile::new_in(dir)?;
            temp.write_all(file.contents.as_bytes())?;
            if replace.contains(&file.path) {
                temp.persist(&file.path)?;
            } else {
                temp.persist_noclobber(&file.path)?;
            }
            Ok(())
        };
        save().map_err(|e| format!("Saved {} files. Could not write {}. {e}", result.written.len(), file.path))?;
        result.written.push(file.path);
    }
    Ok(result)
}

#[tauri::command]
pub async fn preview_planner(engine: State<'_, EngineHandle>, plan: PlannerExport) -> Result<Vec<String>, String> {
    folder(&plan.path)?;
    let files = run(&engine, move |engine| engine.planner_files(&plan)).await?;
    Ok(files.into_iter().map(|file| file.path).collect())
}

#[tauri::command]
pub async fn export_planner(engine: State<'_, EngineHandle>, plan: PlannerExport, replace: Vec<String>) -> Result<ExportResult, String> {
    folder(&plan.path)?;
    let files = run(&engine, move |engine| engine.planner_files(&plan)).await?;
    write_files(files, &replace)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_entire_batch_before_writing() {
        assert!(folder("relative.build").is_err());
        let dir = tempfile::tempdir().unwrap();
        let file = |name: &str| PlannerFile {
            path: dir.path().join(name).to_str().unwrap().to_owned(),
            contents: "new".into(),
        };
        let batch = || vec![file("a.build"), file("b.build")];
        let existing = file("b.build").path;
        fs::write(&existing, "old").unwrap();
        let check = write_files(batch(), &[]).unwrap();
        assert_eq!(check.conflicts, std::slice::from_ref(&existing));
        assert!(!Path::new(&file("a.build").path).exists());
        assert_eq!(fs::read_to_string(&existing).unwrap(), "old");
        assert_eq!(write_files(batch(), &check.conflicts).unwrap().written.len(), 2);
        assert_eq!(fs::read_to_string(existing).unwrap(), "new");
    }
}
