use atlasforge_core::{decode_build_code, Engine, EngineConfig, PlannerExport};

#[test]
fn export_current_build() -> atlasforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    let options = engine.export_options()?;
    assert_eq!(options.sites.len(), 5);
    for site in options.sites {
        assert!(engine.share_site(&site)?.url.starts_with("https://"));
    }
    assert!(engine.share_site("https://example.com").is_err());
    let code = engine.export_code(true)?;
    assert!(decode_build_code(&code)?.contains("exportParty=\"true\""));
    assert!(!engine.export_options()?.support);
    engine.load_build_code(&code)?;
    assert!(engine.export_options()?.support);
    let path = engine.planner_path("Test/Build", options.tree)?;
    assert!(path.contains("Test-Build"));
    let mut request = PlannerExport {
        name: "Test/Build".into(), author: "Atlas".into(), description: "A\nB".into(),
        generated: true, tree: options.tree, skill: options.skill, item: options.item,
        path, all: false,
    };
    for all in [false, true] {
        request.all = all;
        let files = engine.planner_files(&request)?;
        assert!(!files.is_empty());
        for file in files {
            assert_eq!(file.path != request.path, all);
            let data: serde_json::Value = serde_json::from_str(&file.contents).unwrap();
            assert_eq!(data["author"], "Atlas");
            assert_eq!(data["description"], "A\nB");
            for field in ["passives", "skills", "inventory_slots"] {
                assert!(data[field].is_array());
            }
        }
    }
    Ok(())
}
