use crate::{build_libraries, BuildLibrary, Engine, Error, Result};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use tempfile::NamedTempFile;

pub enum DocumentSource {
    Blank,
    Create {
        name: String,
        class_id: u32,
        ascendancy: Option<String>,
    },
    Import(String),
    Open(PathBuf),
}

pub(crate) struct Document {
    root: PathBuf,
    path: Option<PathBuf>,
    copy_on_edit: bool,
    name: String,
    xml: String,
}

fn stage(root: &Path, xml: &str) -> Result<NamedTempFile> {
    let mut temp = NamedTempFile::new_in(root)?;
    temp.write_all(xml.as_bytes())?;
    temp.as_file().sync_all()?;
    Ok(temp)
}

fn build_stem(name: &str) -> String {
    let safe: String = name
        .chars()
        .take(100)
        .map(|c| {
            if c.is_control() || "<>:\"/\\|?*".contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    let mut stem = safe
        .trim_matches(|c: char| c.is_whitespace() || c == '.')
        .to_owned();
    if stem.is_empty() {
        stem = "Unnamed build".into()
    }
    let device = stem
        .split('.')
        .next()
        .unwrap_or_default()
        .trim()
        .to_ascii_uppercase();
    if matches!(
        device.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) || ["COM", "LPT"].iter().any(|prefix| {
        device
            .strip_prefix(prefix)
            .is_some_and(|s| s.chars().count() == 1 && "0123456789¹²³".contains(s))
    }) {
        stem.insert(0, '_');
    }
    stem
}

pub fn create_build_file(root: &Path, name: &str, xml: &str) -> Result<PathBuf> {
    let stem = build_stem(name);
    let mut temp = stage(root, xml)?;
    for index in 1..=10000 {
        let file = if index == 1 {
            format!("{stem}.xml")
        } else {
            format!("{stem} ({index}).xml")
        };
        let path = root.join(file);
        match temp.persist_noclobber(&path) {
            Ok(_) => return Ok(path),
            Err(err) if err.error.kind() == ErrorKind::AlreadyExists => temp = err.file,
            Err(err) => return Err(err.error.into()),
        }
    }
    Err(Error::Io("Choose a different build name".into()))
}

fn lock_builds() -> Result<std::fs::File> {
    let lock_dir = crate::default_user_dir();
    std::fs::create_dir_all(&lock_dir)?;
    let lock = std::fs::File::options()
        .create(true)
        .read(true)
        .write(true)
        .truncate(false)
        .open(lock_dir.join("build-write.lock"))?;
    lock.lock()?;
    Ok(lock)
}

pub fn update_build_file(path: &Path, expected: &str, xml: &str) -> Result<()> {
    let dir = path
        .parent()
        .ok_or_else(|| Error::Io("Missing build directory".into()))?;
    let temp = stage(dir, xml)?;
    let _lock = lock_builds()?;
    if !std::fs::symlink_metadata(path)?.is_file() || std::fs::read(path)? != expected.as_bytes() {
        return Err(Error::Io(
            "Build changed on disk. Reopen it before editing.".into(),
        ));
    }
    temp.persist(path).map_err(|e| e.error)?;
    Ok(())
}

#[cfg(windows)]
fn move_build(from: &Path, to: &Path) -> std::io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::MoveFileW;
    let wide = |path: &Path| {
        path.as_os_str()
            .encode_wide()
            .chain([0])
            .collect::<Vec<_>>()
    };
    let (from, to) = (wide(from), wide(to));
    if unsafe { MoveFileW(from.as_ptr(), to.as_ptr()) } == 0 {
        return Err(std::io::Error::last_os_error());
    }
    Ok(())
}

#[cfg(not(windows))]
fn move_build(from: &Path, to: &Path) -> std::io::Result<()> {
    std::fs::hard_link(from, to)?;
    std::fs::remove_file(from)
}

impl Document {
    fn save(&mut self, xml: String) -> Result<()> {
        if let Some(path) = self.path.as_ref().filter(|_| !self.copy_on_edit) {
            if xml == self.xml {
                return Ok(());
            }
            update_build_file(path, &self.xml, &xml)?;
        } else {
            let path = create_build_file(&self.root, &self.name, &xml)?;
            self.name = path
                .file_stem()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned();
            self.path = Some(path);
            self.copy_on_edit = false;
        }
        self.xml = xml;
        Ok(())
    }
}

impl Engine {
    pub fn open_document(&mut self, source: DocumentSource) -> Result<()> {
        self.open_in(source, &build_libraries()?)
    }

    fn open_in(&mut self, source: DocumentSource, libraries: &[BuildLibrary]) -> Result<()> {
        let root = libraries
            .first()
            .ok_or_else(|| Error::Io("Missing Atlasforge library".into()))?
            .dir
            .clone();
        let mut doc = Document {
            root,
            path: None,
            copy_on_edit: false,
            name: "Unnamed build".into(),
            xml: String::new(),
        };
        let result = (|| -> Result<()> {
            match source {
                DocumentSource::Blank => {
                    self.new_build()?;
                    doc.xml = self.snapshot_xml()?;
                }
                DocumentSource::Open(path) => {
                    let saved = libraries
                        .iter()
                        .flat_map(|l| &l.builds)
                        .find(|b| b.path == path)
                        .ok_or_else(|| Error::Io("Build not found in library".into()))?;
                    doc.name = saved.name.clone();
                    doc.xml = std::fs::read_to_string(&path)?;
                    self.load_xml(&doc.xml, &doc.name)?;
                    doc.copy_on_edit = !libraries[0].builds.iter().any(|b| b.path == path);
                    doc.path = Some(path);
                }
                DocumentSource::Create {
                    name,
                    class_id,
                    ascendancy,
                } => {
                    self.create_build(&name, class_id, ascendancy.as_deref())?;
                    doc.name = name;
                    doc.save(self.snapshot_xml()?)?;
                }
                DocumentSource::Import(code) => {
                    self.load_build_code(&code)?;
                    doc.name = "Imported build".into();
                    doc.save(self.snapshot_xml()?)?;
                }
            }
            Ok(())
        })();
        if let Err(error) = result {
            self.restore_document()?;
            return Err(error);
        }
        self.document = Some(doc);
        Ok(())
    }

    pub(crate) fn restore_document(&mut self) -> Result<()> {
        if let Some(doc) = &self.document {
            self.load_xml(&doc.xml.clone(), &doc.name.clone())?;
        }
        Ok(())
    }

    pub fn document_name(&self) -> Result<String> {
        self.document
            .as_ref()
            .map(|d| d.name.clone())
            .ok_or_else(|| Error::Io("No open build".into()))
    }

    pub fn document_path(&self) -> Option<&Path> {
        self.document.as_ref().and_then(|d| d.path.as_deref())
    }

    pub fn rename_build(
        &mut self,
        path: &Path,
        modified: Option<u64>,
        name: &str,
    ) -> Result<Option<PathBuf>> {
        let _lock = lock_builds()?;
        self.rename_in(path, modified, name, &build_libraries()?)
    }

    fn rename_in(
        &mut self,
        path: &Path,
        modified: Option<u64>,
        name: &str,
        libraries: &[BuildLibrary],
    ) -> Result<Option<PathBuf>> {
        if name.is_empty() || name != build_stem(name) {
            return Err(Error::Io("Choose a valid Windows file name of up to 100 characters, without leading or trailing dots or spaces.".into()));
        }
        let current = self
            .document
            .as_mut()
            .filter(|doc| doc.path.as_deref() == Some(path));
        let saved = libraries
            .iter()
            .flat_map(|library| &library.builds)
            .find(|build| build.path == path && (current.is_some() || build.modified == modified))
            .ok_or_else(|| {
                Error::Io("The build changed or moved. Refresh the list and try again.".into())
            })?;
        if let Some(doc) = &current {
            if std::fs::read(path)? != doc.xml.as_bytes() {
                return Err(Error::Io(
                    "Build changed on disk. Reopen it before renaming.".into(),
                ));
            }
        }
        let target = saved.path.with_file_name(format!("{name}.xml"));
        if target != saved.path {
            move_build(&saved.path, &target).map_err(|error| {
                if error.kind() == ErrorKind::AlreadyExists {
                    Error::Io("A build with that name already exists in this folder.".into())
                } else {
                    error.into()
                }
            })?;
        }
        if let Some(doc) = current {
            doc.name = name.to_owned();
            doc.path = Some(target.clone());
            Ok(Some(target))
        } else {
            Ok(None)
        }
    }

    pub fn is_open_document(&self, path: &Path) -> bool {
        self.document_path() == Some(path)
    }

    pub fn close_if_open(&mut self, path: &Path) -> bool {
        if !self.is_open_document(path) {
            return false;
        }
        self.document = None;
        true
    }

    pub fn autosave(&mut self) -> Result<()> {
        let result = self.snapshot_xml().and_then(|xml| {
            let doc = self
                .document
                .as_mut()
                .ok_or_else(|| Error::Io("No open build".into()))?;
            doc.save(xml)
        });
        if let Err(error) = result {
            self.restore_document()?;
            return Err(Error::Io(format!(
                "Autosave failed. Edit discarded. {error}"
            )));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{list_saved_builds, EngineConfig, SkillEdit};
    use std::fs;

    #[test]
    fn saves_edits_and_preserves_other_files() {
        let docs = tempfile::tempdir().unwrap();
        let root = docs.path().to_owned();
        let library = |dir: &Path| BuildLibrary {
            source: "Atlasforge".into(),
            dir: dir.into(),
            builds: list_saved_builds(dir).unwrap(),
            error: None,
        };
        let libraries = || [library(&root)];
        let mut e = Engine::new(&EngineConfig::default()).unwrap();
        let layout = e.latest_tree_layout().unwrap();
        assert!(e.document_name().is_err());
        assert!(libraries()[0].builds.is_empty());
        let class_id = layout
            .classes
            .iter()
            .find(|class| class.name == "Ranger")
            .unwrap()
            .id;
        let create = || DocumentSource::Create {
            name: "First".into(),
            class_id,
            ascendancy: None,
        };
        e.open_in(create(), &libraries()).unwrap();
        let path = root.join("First.xml");
        assert!(e.is_open_document(&path));
        let initial = fs::read_to_string(&path).unwrap();
        for name in ["", " ", "../outside", "invalid?", "con", "trailing."] {
            assert!(e.rename_in(&path, None, name, &libraries()).is_err());
        }
        let renamed = root.join("Ranger 1.0.xml");
        assert_eq!(
            e.rename_in(&path, None, "Ranger 1.0", &libraries())
                .unwrap(),
            Some(renamed.clone())
        );
        assert_eq!(e.document_name().unwrap(), "Ranger 1.0");
        assert!(!path.exists());
        assert_eq!(fs::read_to_string(&renamed).unwrap(), initial);
        e.set_level(24).unwrap();
        e.autosave().unwrap();
        assert_ne!(fs::read_to_string(&renamed).unwrap(), initial);
        assert!(!path.exists());
        e.rename_in(&renamed, None, "first", &libraries()).unwrap();
        e.rename_in(&root.join("first.xml"), None, "First", &libraries())
            .unwrap();
        assert!(fs::read_dir(&root)
            .unwrap()
            .any(|entry| entry.unwrap().file_name() == "First.xml"));
        let gem = e
            .gem_list()
            .unwrap()
            .into_iter()
            .find(|g| g.name == "Fireball" && !g.legacy)
            .unwrap();
        e.edit_skills(&SkillEdit::NewGroupWithGem { gem_id: gem.id })
            .unwrap();
        e.autosave().unwrap();
        e.open_in(create(), &libraries()).unwrap();
        assert_eq!(e.document_name().unwrap(), "First (2)");
        let second = root.join("First (2).xml");
        let before = fs::read(&path).unwrap();
        assert!(e.rename_in(&second, None, "First", &libraries()).is_err());
        assert_eq!(fs::read(&path).unwrap(), before);
        assert!(second.exists());
        assert_eq!(e.document_name().unwrap(), "First (2)");
        assert!(e.rename_in(&path, Some(0), "Stale", &libraries()).is_err());
        let folder = root.join("League");
        fs::create_dir(&folder).unwrap();
        let other_path = create_build_file(&folder, "Other", &initial).unwrap();
        let other_library = libraries();
        let other_build = other_library[0]
            .builds
            .iter()
            .find(|b| b.path == other_path)
            .unwrap();
        assert_eq!(
            e.rename_in(&other_path, other_build.modified, "New", &other_library)
                .unwrap(),
            None
        );
        assert_eq!(fs::read_to_string(folder.join("New.xml")).unwrap(), initial);
        assert!(e.is_open_document(&second));
        e.open_in(DocumentSource::Open(path.clone()), &libraries())
            .unwrap();
        assert_eq!(e.skills().unwrap().groups[0].gems[0].name, "Fireball");
        e.set_level(81).unwrap();
        e.autosave().unwrap();
        let saved = fs::read_to_string(&path).unwrap();
        assert_eq!(
            libraries()[0]
                .builds
                .iter()
                .find(|b| b.path == path)
                .unwrap()
                .level,
            Some(81)
        );
        fs::write(&path, &initial).unwrap();
        assert!(e.rename_in(&path, None, "Changed", &libraries()).is_err());
        e.set_level(82).unwrap();
        assert!(e.autosave().is_err());
        assert_eq!(e.stats().unwrap().character.level, Some(81));
        assert_eq!(fs::read_to_string(&path).unwrap(), initial);
        fs::remove_file(&path).unwrap();
        e.set_level(83).unwrap();
        assert!(e.autosave().is_err());
        assert!(!path.exists());
        assert!(!e.close_if_open(&root.join("First (2).xml")));
        assert!(e.close_if_open(&path));
        assert!(e.document_name().is_err());
        assert!(e.autosave().is_err());
        assert!(!path.exists());
        e.open_in(
            DocumentSource::Import(crate::encode_build_code(&saved).unwrap()),
            &libraries(),
        )
        .unwrap();
        assert!(root.join("Imported build.xml").exists());
        let pob = tempfile::tempdir().unwrap();
        let other = pob.path().join("Original.xml");
        fs::write(&other, &saved).unwrap();
        e.open_in(
            DocumentSource::Open(other.clone()),
            &[library(&root), library(pob.path())],
        )
        .unwrap();
        assert!(!root.join("Original.xml").exists());
        e.rename_in(
            &other,
            None,
            "Renamed",
            &[library(&root), library(pob.path())],
        )
        .unwrap();
        assert!(!other.exists());
        let other = pob.path().join("Renamed.xml");
        e.set_level(84).unwrap();
        e.autosave().unwrap();
        assert!(root.join("Renamed.xml").exists());
        assert!(e.is_open_document(&root.join("Renamed.xml")));
        assert_eq!(fs::read_to_string(other).unwrap(), saved);
    }
}
