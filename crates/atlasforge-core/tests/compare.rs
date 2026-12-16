use atlasforge_core::{CompareEdit::*, Engine, EngineConfig};

#[test]
fn compare_without_replacing_current_build() {
    let mut engine = Engine::new(&EngineConfig::default()).unwrap();
    engine.new_build().unwrap();
    let level = engine.stats().unwrap().character.level;
    assert_eq!(engine.build_url("https://pobb.in/build-1").unwrap(), "https://pobb.in/pob/build-1");
    assert!(engine.build_url("https://example.com/build").is_err());
    let import = || Import {
        code: r#"<PathOfBuilding2><Build level="50" className="Warrior" ascendClassName="None" targetVersion="0_1"/></PathOfBuilding2>"#.into(),
        name: "Other".into(),
    };
    assert!(engine.compare("Summary", Read).unwrap().names.is_empty());
    let data = engine.compare("Summary", import()).unwrap();
    assert_eq!(data.names, ["Other"]);
    assert!(!data.rows.is_empty());
    assert!(engine.compare("Tree", Read).unwrap().allocation.is_some());
    engine.compare("Skills", Read).unwrap();
    assert!(!engine.compare("Items", Read).unwrap().rows.is_empty());
    assert_eq!(engine.compare("Config", Read).unwrap().configs.len(), 2);
    assert_eq!(engine.compare("Calcs", Read).unwrap().calcs.len(), 2);
    assert_eq!(engine.compare("Summary", import()).unwrap().active, 2);
    assert_eq!(engine.compare("Summary", Select { index: 1 }).unwrap().active, 1);
    assert_eq!(engine.compare("Summary", Remove).unwrap().names.len(), 1);
    assert_eq!(engine.stats().unwrap().character.level, level);
    let check_trees = |data: atlasforge_core::Comparison, count, active: &str| {
        let trees = data.controls.iter().find(|field| field.id == "primaryTree").unwrap();
        assert_eq!(trees.options.len(), count);
        assert_eq!(trees.value, active);
        assert_eq!(data.undo_tree_copy.is_some(), count > 1);
    };
    check_trees(engine.compare("Tree", CopyTree { activate: false }).unwrap(), 2, "1");
    check_trees(engine.compare("Tree", CopyTree { activate: true }).unwrap(), 3, "3");
    check_trees(engine.compare("Tree", Read).unwrap(), 3, "3");
    check_trees(engine.compare("Tree", UndoTreeCopy).unwrap(), 2, "1");
    check_trees(engine.compare("Tree", UndoTreeCopy).unwrap(), 1, "1");
    assert!(engine.compare("Tree", UndoTreeCopy).is_err());
    let version = engine.compare("Tree", Choose { id: "primaryVersion".into(), value: "1".into() }).unwrap();
    assert!(version.controls.iter().any(|field| field.id == "primaryTree" && field.options.len() == 2));
    engine.compare("Tree", CopyTree { activate: true }).unwrap();
    let node = engine.tree_layout().unwrap().nodes.into_iter().find(|node| {
        node.kind == "Notable" && node.ascendancy.is_none()
            && engine.node_preview(node.id).unwrap().action == "add"
            && engine.node_choices(node.id).unwrap().is_empty()
    }).unwrap();
    engine.toggle_node(node.id, None).unwrap();
    assert!(engine.compare("Tree", Read).unwrap().undo_tree_copy.is_none());
    assert!(engine.compare("Tree", UndoTreeCopy).is_err());
    assert!(engine.tree_allocation().unwrap().nodes.iter().any(|n| n.id == node.id));
    engine.new_build().unwrap();
    assert!(engine.compare("Summary", Read).unwrap().names.is_empty());
}

#[test]
fn compare_saved_builds() {
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tests/reference/local");
    if !dir.exists() { return; }
    let mut engine = Engine::new(&EngineConfig::default()).unwrap();
    engine.new_build().unwrap();
    for file in dir.read_dir().unwrap() {
        let path = file.unwrap().path();
        if path.extension().is_none_or(|ext| ext != "xml") { continue; }
        let data = engine.compare("Summary", Saved { path: path.display().to_string(), name: "Saved".into() }).unwrap();
        assert!(data.rows.iter().any(|r| r.difference.is_some()));
        for field in data.controls.iter().filter(|c| c.id.ends_with("Select")) {
            engine.compare("Summary", Choose { id: field.id.clone(), value: field.value.clone() }).unwrap();
        }
        if let Some(group) = data.controls.iter().find(|f| f.id == "cmpSocketGroup" && f.options.len() > 1) {
            let value = if group.value == "1" { "2" } else { "1" };
            let changed = engine.compare("Summary", Choose { id: group.id.clone(), value: value.into() }).unwrap();
            assert!(changed.controls.iter().any(|f| f.id == group.id && f.value == value));
        }
        let items = engine.compare("Items", Read).unwrap();
        if let Some(slot) = items.rows.into_iter().find_map(|r| r.slot) {
            let trade = engine.trade_search(true, &slot, "Standard", 1, None, &[]).unwrap();
            assert!(trade.url.starts_with("https://www.pathofexile.com/trade2/search/"));
            assert!(!trade.statuses.is_empty());
            let custom = engine.trade_search(true, &slot, "Hardcore", 2, None, &trade.filters).unwrap();
            assert!(custom.url.contains("/Hardcore/"));
            engine.compare("Items", CopyItem { slot, equip: false }).unwrap();
        }
        engine.compare("Skills", Read).unwrap();
        let calcs = engine.compare("Calcs", Calc { other: true, id: "mode".into(), value: "2".into() }).unwrap();
        assert!(calcs.calcs[1].controls.iter().any(|f| f.id == "mode" && f.value == "2"));
        let config = engine.compare("Config", Read).unwrap();
        let field = config.configs[1].fields.iter().find(|f| f.kind == "check" && f.for_build).unwrap();
        let changed = engine.compare("Config", Config { other: true, id: field.id.clone(), value: (field.value != "true").to_string() }).unwrap();
        assert!(changed.configs[1].fields.iter().any(|f| f.id == field.id && f.value != field.value));
        engine.compare("Config", CopyConfig).unwrap();
        engine.compare("Tree", CopyTree { activate: true }).unwrap();
        engine.comparison_search("life").unwrap();
        engine.comparison_tree().unwrap();

        engine.compare("Summary", Power { metric: 2, categories: vec!["items".into()] }).unwrap();
    }
}
