use super::*;

fn fixture() -> (Manifest, Vec<u8>) {
    let mut pack = Vec::new();
    let files = [
        "src/HeadlessWrapper.lua",
        "src/tree",
        "runtime/lua/dkjson.lua",
        "LICENSE.md",
    ]
    .into_iter()
    .map(|path| {
        let data = path.as_bytes();
        let compressed = zstd::bulk::compress(data, 1).unwrap();
        let entry = Entry {
            path: path.into(),
            hash: hash(data),
            offset: pack.len() as u64,
            size: compressed.len() as u64,
            length: data.len(),
        };
        pack.extend(compressed);
        entry
    })
    .collect();
    (
        Manifest {
            version: "1.0.0".into(),
            app_size: 100,
            app_hash: String::new(),
            files,
        },
        pack,
    )
}

#[test]
fn unchanged_engine_needs_no_ranges_and_changed_files_are_grouped() -> Result<()> {
    let (manifest, pack) = fixture();
    let temp = tempfile::tempdir()?;
    let root = temp.path();
    fs::create_dir_all(root.join("src"))?;
    fs::create_dir_all(root.join("runtime/lua"))?;
    unpack(root, &manifest.files, &pack)?;
    assert!(manifest.ranges(&manifest.changes(root)?).is_empty());
    fs::write(root.join("src/tree"), b"old")?;
    fs::remove_file(root.join("runtime/lua/dkjson.lua"))?;
    let ranges = manifest.ranges(&manifest.changes(root)?);
    assert_eq!(ranges.len(), 1);
    assert_eq!(ranges[0], 1..3);
    let slice = &pack[manifest.files[1].offset as usize..manifest.files[3].offset as usize];
    unpack(root, &manifest.files[1..3], slice)?;
    assert!(manifest.ranges(&manifest.changes(root)?).is_empty());
    assert_eq!(
        manifest.ranges(&[true, false, true, false]),
        vec![0..1, 2..3]
    );
    Ok(())
}

#[test]
fn rejects_bad_paths_and_corrupt_packs() -> Result<()> {
    let (mut manifest, pack) = fixture();
    let temp = tempfile::tempdir()?;
    for path in [
        "../bad",
        "C:/bad",
        "/bad",
        "src/../bad",
        "src\\bad",
        "SRC/tree",
    ] {
        manifest.files[0].path = path.into();
        assert!(manifest.changes(temp.path()).is_err());
    }
    let file = &mut manifest.files[3];
    let slice = &pack[file.offset as usize..];
    file.hash = hash(b"wrong");
    assert!(unpack(temp.path(), &manifest.files[3..], slice).is_err());
    assert!(unpack(temp.path(), &manifest.files[3..], &[]).is_err());
    assert!(!temp.path().join("LICENSE.md").exists());
    Ok(())
}

#[test]
fn desktop_and_mcp_use_the_engine_for_the_installed_version() -> Result<()> {
    let temp = tempfile::tempdir()?;
    let root = temp.path();
    let original = root.join("pob2");
    let current = snapshot(root, env!("CARGO_PKG_VERSION"));
    fs::create_dir_all(&original)?;
    fs::create_dir_all(snapshot(root, "9999.0.0"))?;
    assert_eq!(engine_dir(root), original);
    fs::create_dir_all(&current)?;
    assert_eq!(engine_dir(root), current);
    Ok(())
}

#[test]
fn cleanup_keeps_the_running_and_pending_engines() -> Result<()> {
    let temp = tempfile::tempdir()?;
    let root = temp.path();
    for version in ["0.1.0", "0.1.1", "0.2.0"] {
        let engine = snapshot(root, version);
        fs::create_dir_all(engine.join("src"))?;
        fs::write(engine.join("src/HeadlessWrapper.lua"), [])?;
        fs::write(engine.with_file_name("update.exe"), [])?;
    }
    prune_updates(root, &semver::Version::new(0, 1, 1))?;
    assert!(!snapshot(root, "0.1.0").exists());
    assert!(snapshot(root, "0.1.1").exists());
    assert!(!snapshot(root, "0.1.1")
        .with_file_name("update.exe")
        .exists());
    assert!(snapshot(root, "0.2.0")
        .with_file_name("update.exe")
        .exists());
    Ok(())
}

#[test]
fn release_round_trip() -> Result<()> {
    let Some(dir) = std::env::var_os("ATLASFORGE_TEST_RELEASE").map(PathBuf::from) else {
        return Ok(());
    };
    let mut context = tauri::test::mock_context(tauri::test::noop_assets());
    context.config_mut().plugins = serde_json::from_value(
        serde_json::from_str::<serde_json::Value>(include_str!("../../tauri.conf.json"))?
            ["plugins"]
            .clone(),
    )?;
    context.package_info_mut().version = semver::Version::new(0, 0, 0);
    let app = tauri::test::mock_builder()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(context)?;
    let raw = serde_json::from_slice(&fs::read(dir.join("latest.json"))?)?;
    let update = app
        .updater()?
        .restore_update(raw)?
        .ok_or("No update for this target")?;
    let mut binary = fs::read(dir.join("update.exe"))?;
    let mut index = fs::read(dir.join("engine.json"))?;
    update.verify(&binary)?;
    let manifest = Manifest::verified(&update, &index)?;
    assert_eq!(manifest.app_hash, hash(&binary));
    assert_eq!(manifest.app_size, binary.len() as u64);
    binary[0] ^= 1;
    assert!(update.verify(&binary).is_err());
    index[0] ^= 1;
    assert!(Manifest::verified(&update, &index).is_err());
    let pack = fs::read(dir.join("engine.pack"))?;
    let temp = tempfile::tempdir()?;
    for file in &manifest.files {
        fs::create_dir_all(temp.path().join(&file.path).parent().unwrap())?;
    }
    unpack(temp.path(), &manifest.files, &pack)?;
    assert!(manifest.ranges(&manifest.changes(temp.path())?).is_empty());
    let changed = manifest
        .files
        .iter()
        .position(|f| f.path == "src/GameVersions.lua")
        .unwrap();
    let file = &manifest.files[changed];
    fs::write(temp.path().join(&file.path), b"previous release")?;
    let ranges = manifest.ranges(&manifest.changes(temp.path())?);
    assert_eq!(ranges.len(), 1);
    assert_eq!(ranges[0], changed..changed + 1);
    let bytes = &pack[file.offset as usize..(file.offset + file.size) as usize];
    unpack(temp.path(), &manifest.files[ranges[0].clone()], bytes)?;
    assert!(manifest.ranges(&manifest.changes(temp.path())?).is_empty());
    println!(
        "App {} bytes, changed {} {} bytes",
        manifest.app_size, file.path, file.size
    );
    let checkout = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../engine/pob2");
    assert!(manifest.ranges(&manifest.changes(&checkout)?).is_empty());
    Ok(())
}
