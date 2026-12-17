use std::{fs, io, path::Path};
use tauri::{Manager, PhysicalPosition, WebviewWindow, WindowEvent};

fn choose(names: &[&str], primary: Option<usize>, saved: Option<&str>) -> Option<usize> {
    saved
        .and_then(|name| names.iter().position(|candidate| *candidate == name))
        .or_else(|| (0..names.len()).find(|index| Some(*index) != primary))
        .or(primary)
}

fn remember(window: &WebviewWindow, path: &Path) -> Result<(), Box<dyn std::error::Error>> {
    if window.available_monitors()?.len() < 2 || window.is_minimized()? {
        return Ok(());
    }
    if let Some(name) = window
        .current_monitor()?
        .and_then(|monitor| monitor.name().cloned())
    {
        fs::create_dir_all(path.parent().ok_or("Missing configuration directory")?)?;
        fs::write(path, name)?;
    }
    Ok(())
}

fn place(window: &WebviewWindow) -> Result<(), Box<dyn std::error::Error>> {
    let path = window
        .app_handle()
        .path()
        .app_config_dir()?
        .join("monitor.txt");
    let saved = match fs::read_to_string(&path) {
        Ok(name) => Some(name),
        Err(err) if err.kind() == io::ErrorKind::NotFound => None,
        Err(err) => return Err(err.into()),
    };
    let monitors = window.available_monitors()?;
    let primary = window.primary_monitor()?.and_then(|main| {
        monitors
            .iter()
            .position(|m| m.position() == main.position())
    });
    let names: Vec<_> = monitors
        .iter()
        .map(|m| m.name().map_or("", String::as_str))
        .collect();
    if let Some(index) = choose(&names, primary, saved.as_deref()) {
        let area = monitors[index].work_area();
        let size = window.outer_size()?;
        let scale = monitors[index].scale_factor() / window.scale_factor()?;
        let offset = |space: u32, length: u32| {
            space.saturating_sub((f64::from(length) * scale).round() as u32) as i32 / 2
        };
        window.set_position(PhysicalPosition::new(
            area.position.x + offset(area.size.width, size.width),
            area.position.y + offset(area.size.height, size.height),
        ))?;
    }
    let handle = window.clone();
    window.on_window_event(move |event| {
        if !matches!(event, WindowEvent::CloseRequested { .. }) {
            return;
        }
        if let Err(err) = remember(&handle, &path) {
            eprintln!("Could not save the selected monitor: {err}");
        }
    });
    Ok(())
}

pub fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let window = app
        .get_webview_window("main")
        .ok_or("Missing main window")?;
    if let Err(err) = place(&window) {
        eprintln!("Could not restore the selected monitor: {err}");
    }
    window.show()?;
    Ok(())
}

#[test]
fn prefers_secondary_until_the_user_chooses_a_display() {
    let names = ["main", "left", "right"];
    assert_eq!(choose(&names, Some(0), None), Some(1));
    assert_eq!(choose(&names, Some(0), Some("right")), Some(2));
    assert_eq!(choose(&names, Some(0), Some("main")), Some(0));
    assert_eq!(choose(&names[..1], Some(0), Some("right")), Some(0));
    assert_eq!(choose(&[], None, None), None);
}
