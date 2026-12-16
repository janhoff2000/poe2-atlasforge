use crate::{
    draft::{Draft, Original},
    Result,
};
use atlasforge_approval::{OnSaved, SaveRequest};
use atlasforge_core::BuildLibrary;
use std::path::Path;
use std::sync::Arc;

fn character(draft: &Draft) -> String {
    let character = &draft.summary["character"];
    let label = |key: &str| character[key].as_str().unwrap_or("—");
    format!(
        "Level {} {} • {}\nMain skill: {}",
        character["level"],
        label("class_name"),
        label("ascendancy"),
        label("main_skill")
    )
    .replace(['\r', '\0'], " ")
}

pub fn update(
    draft: &mut Draft,
    approve: impl FnOnce(&SaveRequest) -> std::io::Result<Option<OnSaved>>,
    libraries: impl Fn() -> atlasforge_core::Result<Vec<BuildLibrary>>,
) -> Result<String> {
    let original = draft
        .original
        .as_ref()
        .ok_or("No original file. Open a listed save or save a new build first.")?;
    let path = &original.path;
    let listed = || -> Result<String> {
        let library = libraries()?
            .into_iter()
            .find(|l| l.builds.iter().any(|b| b.path == *path))
            .ok_or("Original file is no longer in a build library. Reopen the build.")?;
        Ok(library.source)
    };
    let library = listed()?;
    if std::fs::read(path)? != original.xml.as_bytes() {
        return Err("Build changed on disk. Reopen it and reapply the changes.".into());
    }
    if original.xml == draft.xml {
        return Err("This draft is already saved.".into());
    }
    let request = SaveRequest {
        destination: path.display().to_string(),
        replace_library: Some(library.clone()),
        character: character(draft),
    };
    let Some(saved) = approve(&request)? else {
        return Err("Update declined. Do not retry or save a copy without permission.".into());
    };
    if listed()? != library {
        return Err("Build library changed. Reopen the build.".into());
    }
    atlasforge_core::update_build_file(path, &original.xml, &draft.xml)?;
    saved(path);
    let name = path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    draft.original = Some(Arc::new(Original {
        path: path.clone(),
        xml: draft.xml.clone(),
    }));
    Ok(name)
}

pub fn copy(
    root: &Path,
    name: &str,
    draft: &Draft,
    approve: impl FnOnce(&SaveRequest) -> std::io::Result<Option<OnSaved>>,
) -> Result<String> {
    if name.is_empty()
        || name.len() > 80
        || name.trim() != name
        || !name
            .chars()
            .all(|c| c.is_alphanumeric() || " -_()".contains(c))
    {
        return Err(
            "Use 1–80 bytes of letters, digits, spaces, hyphens, underscores or parentheses".into(),
        );
    }
    let file = format!("AI - {name}.xml");
    let path = root.join(&file);
    if path.try_exists()? {
        return Err("Name taken. Choose a new name.".into());
    }
    let request = SaveRequest {
        destination: file,
        replace_library: None,
        character: character(draft),
    };
    let Some(saved) = approve(&request)? else {
        return Err("Save declined. Do not retry without permission.".into());
    };
    let file_path = atlasforge_core::create_build_file(root, &format!("AI - {name}"), &draft.xml)?;
    saved(&file_path);
    Ok(file_path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn updates_only_the_approved_version_and_reuses_the_same_file() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let path = root.join("First.xml");
        let xml = |level| format!(r#"<Build level="{level}"/>"#);
        std::fs::write(&path, xml(10)).unwrap();
        let libraries = || {
            Ok(vec![BuildLibrary {
                source: "Atlasforge".into(),
                dir: root.into(),
                builds: atlasforge_core::list_saved_builds(root)?,
                error: None,
            }])
        };
        let original = Arc::new(Original {
            path: path.clone(),
            xml: xml(10),
        });
        let mut draft = Draft {
            original: Some(original.clone()),
            xml: xml(15),
            summary: serde_json::Value::Null,
        };
        assert!(update(&mut draft, |_| Ok(None), libraries).is_err());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), xml(10));
        update(
            &mut draft,
            |request| {
                assert!(request.destination.ends_with("First.xml"));
                assert_eq!(request.replace_library.as_deref(), Some("Atlasforge"));
                Ok(Some(Box::new(|path| {
                    assert_eq!(
                        std::fs::read_to_string(path).unwrap(),
                        r#"<Build level="15"/>"#
                    )
                })))
            },
            libraries,
        )
        .unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), xml(15));
        draft.xml = xml(20);
        update(&mut draft, |_| Ok(Some(Box::new(|_| {}))), libraries).unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), xml(20));
        assert_eq!(original.xml, xml(10));
        assert_eq!(root.read_dir().unwrap().count(), 1);
        draft.xml = xml(25);
        assert!(update(
            &mut draft,
            |_| {
                std::fs::write(&path, xml(30)).unwrap();
                Ok(Some(Box::new(|_| panic!("stale write"))))
            },
            libraries
        )
        .is_err());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), xml(30));
        assert!(update(&mut draft, |_| panic!("stale draft"), libraries).is_err());
        std::fs::remove_file(&path).unwrap();
        assert!(update(&mut draft, |_| panic!("deleted build"), libraries).is_err());
        assert!(!path.exists());
    }

    #[test]
    fn only_approved_new_files_are_written() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let draft = Draft {
            original: None,
            xml: "<Build />".into(),
            summary: serde_json::Value::Null,
        };
        assert!(copy(root, "Test", &draft, |_| Ok(None)).is_err());
        assert!(copy(root, "../Test", &draft, |_| Ok(Some(Box::new(|_| {})))).is_err());
        assert_eq!(root.read_dir().unwrap().count(), 0);
        let file = copy(root, "Test", &draft, |_| Ok(Some(Box::new(|_| {})))).unwrap();
        assert_eq!(std::fs::read_to_string(root.join(file)).unwrap(), draft.xml);
        assert!(copy(root, "Test", &draft, |_| Ok(Some(Box::new(|_| {})))).is_err());
    }
}
