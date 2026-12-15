use atlasforge_core::{decode_build_code, Engine, EngineConfig, ItemEdit, NoteTarget, PlannerExport, PlannerStage, SkillEdit};

#[test]
fn notes_round_trip_and_export() -> atlasforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    let gem = engine.gem_list()?.into_iter().find(|g| g.name == "Leap Slam").unwrap();
    engine.edit_skills(&SkillEdit::NewGroupWithGem { gem_id: gem.id })?;
    let skill = engine.notes()?.into_iter().find(|n| n.label == "Leap Slam").unwrap().target;
    let NoteTarget::Gem { group, .. } = skill else { panic!("Expected a gem") };
    let support = engine.gem_list()?.into_iter().find(|g| g.support && !g.lineage && g.tags.contains("Melee")).unwrap();
    engine.edit_skills(&SkillEdit::AddGem { group, gem_id: support.id })?;
    let support = NoteTarget::Gem { group, gem: 1 };
    engine.edit_note(&support, "<i>{Support}")?;
    let node = engine.tree_layout()?.nodes.iter()
        .filter(|n| n.kind == "Notable" && n.ascendancy.is_none())
        .find(|n| engine.node_preview(n.id).unwrap().action == "add" && engine.node_choices(n.id).unwrap().is_empty())
        .unwrap().id;
    assert!(engine.toggle_node(node, None)?.changed);
    let targets = [NoteTarget::Node { id: node }, skill, NoteTarget::Slot { slot: "Boots".into() }];
    let text = "<b>{<gold>{Speed & life}}\n<rgb(20, 40, 60)>{第二}";
    for target in &targets {
        engine.edit_note(target, text)?;
    }
    engine.edit_note(&NoteTarget::General, "Private build memo")?;
    engine.load_xml(&engine.snapshot_xml()?, "Notes")?;
    let notes = engine.notes()?;
    assert!(notes.iter().any(|n| n.target == NoteTarget::General && n.text == "Private build memo"));
    let options = engine.export_options()?;
    let mut plan = PlannerExport {
            guide: false, variant: None,
        link: String::new(), uniques: true, stages: vec![],
        name: "Notes".into(), author: String::new(), description: String::new(), generated: false,
        tree: options.tree, skill: options.skill, item: options.item, path: "Notes.build".into(), all: false,
    };
    let files = engine.planner_files(&plan)?;
    assert!(!files[0].contents.contains("Private build memo"));
    let data: serde_json::Value = serde_json::from_str(&files[0].contents).unwrap();
    assert!(data.get("link").is_none());
    assert!(data["skills"].as_array().unwrap().iter().any(|entry|
        entry["support_skills"][0]["additional_text"] == "<i>{Support}"));
    plan.stages.push(PlannerStage { first: 1, last: 35, tree: plan.tree, skill: plan.skill, item: plan.item });
    let staged: serde_json::Value = serde_json::from_str(&engine.planner_files(&plan)?[0].contents).unwrap();
    for field in ["passives", "skills", "inventory_slots"] {
        assert_eq!(staged[field][0]["level_interval"], serde_json::json!([1, 35]));
    }
    let gem = &staged["skills"][0]["support_skills"][0];
    assert_eq!(gem["level_interval"], serde_json::json!([1, 35]));
    assert_eq!(gem["additional_text"], "<i>{Support}");
    engine.edit_note(&support, "")?;
    for (field, target) in ["passives", "skills", "inventory_slots"].iter().zip(&targets) {
        assert_eq!(notes.iter().find(|n| &n.target == target).unwrap().text, text);
        assert!(data[field].as_array().unwrap().iter().any(|entry| entry["additional_text"] == text), "{field}");
        engine.edit_note(target, "")?;
    }
    engine.load_xml(&engine.snapshot_xml()?, "Cleared")?;
    assert!(engine.notes()?.iter().all(|n| n.target == NoteTarget::General || n.text.is_empty()));
    Ok(())
}

#[test]
fn guide_variants() -> atlasforge_core::Result<()> {
    use atlasforge_core::VariantEdit::*;
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    let original = engine.variants()?.remove(0);
    let initial = engine.stats()?;
    let slot = NoteTarget::Slot { slot: "Boots".into() };
    engine.edit_note(&slot, "Early")?;
    engine.edit_variant(&Update { previous: original.name, name: "Start".into(), first: Some(1), last: Some(20) })?;
    engine.edit_variant(&Add { name: "Maps".into(), copy: true, first: Some(21), last: Some(100) })?;
    assert!(engine.notes()?.iter().any(|n| n.target == slot && n.text == "Early"));
    engine.edit_note(&slot, "Later")?;
    let node = engine.tree_layout()?.nodes.iter()
        .filter(|n| n.kind == "Notable" && n.ascendancy.is_none())
        .find(|n| engine.node_preview(n.id).unwrap().action == "add" && engine.node_choices(n.id).unwrap().is_empty())
        .unwrap().id;
    assert!(engine.toggle_node(node, None)?.changed);
    engine.set_level(30)?;
    engine.edit_configuration(&atlasforge_core::ConfigEdit::PointBudget {
        budget: atlasforge_core::PointBudget { passives: 1, per_weapon_set: 0 },
    })?;
    let maps = engine.stats()?;
    assert_ne!(maps.character.level, initial.character.level);
    for (name, expected) in [("Start", &initial), ("Maps", &maps)] {
        engine.edit_variant(&Select { name: name.into() })?;
        let stats = engine.stats()?;
        assert_eq!(stats.character.level, expected.character.level);
        assert_eq!(stats.output["Life"], expected.output["Life"]);
        assert_eq!(engine.tree_allocation()?.points.unwrap().manual_budget.is_some(), name == "Maps");
    }
    assert!(engine.edit_variant(&Add { name: "Overlap".into(), copy: true, first: Some(20), last: Some(25) }).is_err());
    engine.edit_variant(&Add { name: "Budget".into(), copy: false, first: None, last: None })?;
    assert!(engine.notes()?.iter().any(|n| n.target == slot && n.text.is_empty()));
    engine.load_xml(&engine.snapshot_xml()?, "Guide")?;
    let variants = engine.variants()?;
    assert_eq!(variants.len(), 3);
    assert!(variants[2].active);
    assert_eq!(variants[0].last, Some(20));
    engine.edit_variant(&Select { name: "Start".into() })?;
    assert!(engine.notes()?.iter().any(|n| n.target == slot && n.text == "Early"));
    let mut plan = PlannerExport {
        guide: true, variant: None, link: String::new(), uniques: true, stages: vec![],
        name: "Guide".into(), author: String::new(), description: String::new(), generated: false,
        tree: 1, skill: 1, item: 1, path: "Guide.build".into(), all: false,
    };
    let files = engine.planner_files(&plan)?;
    assert_eq!(files.len(), 2);
    assert!(files[0].path.contains("Budget"));
    let data: serde_json::Value = serde_json::from_str(&files[1].contents).unwrap();
    let slots = &data["inventory_slots"];
    assert_eq!(slots[0]["additional_text"], "Early");
    assert_eq!(slots[1]["additional_text"], "Later");
    assert_eq!(slots[1]["level_interval"], serde_json::json!([21, 100]));
    plan.guide = false;
    plan.variant = Some("Maps".into());
    let single = engine.planner_files(&plan)?;
    assert_eq!(single.len(), 1);
    assert!(single[0].contents.contains("Later"));
    assert!(engine.variants()?[0].active);
    engine.set_level(45)?;
    engine.edit_variant(&Select { name: "Maps".into() })?;
    assert_eq!(engine.stats()?.character.level, maps.character.level);
    assert_eq!(engine.tree_allocation()?.points.unwrap().manual_budget.unwrap().passives, 1);
    engine.edit_variant(&Select { name: "Start".into() })?;
    assert_eq!(engine.stats()?.character.level, Some(45));
    engine.edit_variant(&Create {
        name: "Bossing".into(), source: "Maps".into(), tree: false, items: true, skills: false, config: true,
        first: None, last: None,
    })?;
    assert!(engine.notes()?.iter().any(|n| n.target == slot && n.text == "Later"));
    assert_eq!(engine.tree_allocation()?.points.unwrap().manual_budget.unwrap().passives, 1);
    assert_eq!(engine.stats()?.character.level, initial.character.level);
    let code = engine.snapshot_xml()?;
    use atlasforge_core::CompareEdit;
    let data = engine.compare("Summary", CompareEdit::Import { code, name: "Guide".into() })?;
    let control = data.controls.iter().find(|c| c.id == "compareVariant").unwrap();
    assert_eq!(control.options, ["Start", "Maps", "Budget", "Bossing"]);
    assert_eq!(control.value, "4");
    let other = engine.compare("Summary", CompareEdit::Choose { id: "compareVariant".into(), value: "1".into() })?;
    assert_eq!(other.controls.iter().find(|c| c.id == "compareVariant").unwrap().value, "1");
    assert!(engine.variants()?.iter().any(|v| v.name == "Bossing" && v.active));
    engine.edit_variant(&Remove { name: "Bossing".into() })?;
    engine.edit_variant(&Remove { name: "Start".into() })?;
    assert_eq!(engine.variants()?.len(), 2);
    Ok(())
}

#[test]
fn export_current_build() -> atlasforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    let options = engine.export_options()?;
    assert!(!options.loadouts.is_empty());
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
            guide: false, variant: None,
        link: "https://example.com/guide".into(), uniques: true, stages: vec![],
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
            assert_eq!(data["link"], request.link);
            assert_eq!(data["description"], "A\nB");
            for field in ["passives", "skills", "inventory_slots"] {
                assert!(data[field].is_array());
            }
        }
    }
    Ok(())
}

#[test]
fn progression_preserves_unique_recommendations_and_slot_notes() -> atlasforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    let options = engine.export_options()?;
    let ring = NoteTarget::Slot { slot: "Ring 2".into() };
    engine.edit_note(&ring, "Any resistance ring")?;
    engine.edit_items(&ItemEdit::CreateItemSet { title: "Maps".into() })?;
    let maps = engine.items()?.item_set;
    let name = engine.item_catalog("Ring 2", false, "Name")?.into_iter()
        .find(|row| row.item.title.as_deref() == Some("Andvarius")).unwrap().item.name;
    engine.edit_items(&ItemEdit::ImportItem { slot: "Ring 2".into(), name, rare: false })?;
    let stage = |first, last, item| PlannerStage { first, last, item, tree: options.tree, skill: options.skill };
    let mut plan = PlannerExport {
            guide: false, variant: None,
        name: "Progression".into(), author: String::new(), description: String::new(),
        generated: false, tree: options.tree, skill: options.skill, item: maps,
        path: "Progression.build".into(), all: false, link: "https://example.com/guide".into(),
        uniques: true, stages: vec![stage(1, 39, options.item), stage(40, 100, maps)],
    };
    let export = |engine: &Engine, plan: &PlannerExport| -> serde_json::Value {
        let files = engine.planner_files(plan).unwrap();
        assert_eq!(files.len(), 1);
        serde_json::from_str(&files[0].contents).unwrap()
    };
    let data = export(&engine, &plan);
    assert_eq!(data["link"], plan.link);
    let slots = data["inventory_slots"].as_array().unwrap();
    assert_eq!(slots.len(), 2);
    assert_eq!(slots[0]["additional_text"], "Any resistance ring");
    assert_eq!(slots[0]["level_interval"], serde_json::json!([1, 39]));
    assert_eq!(slots[1]["level_interval"], serde_json::json!([40, 100]));
    assert_eq!(slots[1]["unique_name"], "Andvarius");
    assert_eq!(slots[1]["inventory_id"], "Ring2");
    assert!(slots[1].get("additional_text").is_none());
    assert_eq!(engine.items()?.item_set, maps);
    engine.edit_note(&ring, "<gold>{Upgrade}")?;
    let data = export(&engine, &plan);
    assert_eq!(data["inventory_slots"][1]["unique_name"], "Andvarius");
    assert_eq!(data["inventory_slots"][1]["additional_text"], "<gold>{Upgrade}");
    plan.uniques = false;
    assert!(export(&engine, &plan)["inventory_slots"][1].get("unique_name").is_none());
    plan.stages[1].first = 39;
    assert!(engine.planner_files(&plan).is_err());
    plan.stages[1].first = 40;
    plan.stages[1].last = 101;
    assert!(engine.planner_files(&plan).is_err());
    plan.stages.clear();
    plan.link = "file:///local".into();
    assert!(engine.planner_files(&plan).is_err());
    Ok(())
}
