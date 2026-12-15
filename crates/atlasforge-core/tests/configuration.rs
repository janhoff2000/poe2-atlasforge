use atlasforge_core::{ConfigEdit, Engine, EngineConfig, ModifierGroup, Result};

fn set(id: &str, value: &str) -> ConfigEdit {
    ConfigEdit::Set { id: id.into(), value: value.into() }
}

#[test]
fn configuration_tracks_the_active_build() -> Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    let initial = engine.configuration()?;
    for field in &initial.fields {
        assert!(!field.label.is_empty(), "{}", field.id);
        if field.kind == "list" {
            assert!((1..=field.options.len()).contains(&field.value.parse::<usize>().unwrap()));
        }
    }
    assert!(initial.fields.iter().any(|f| f.section == "Skill Options" && !f.for_build));
    assert!(initial.fields.iter().any(|f| f.section == "Quest Rewards"));
    assert!(initial.fields.iter().filter(|f| f.section == "Quest Rewards").all(|f| f.for_build));
    assert!(!initial.fields.iter().any(|f| f.id == "overridePowerCharges"));
    let resist = engine.stats()?.output["FireResist"];
    let before = engine.stats()?.output;
    let preview = engine.configuration_preview("resistancePenalty", "7")?;
    assert!(preview.iter().any(|change| change.label.contains("Fire") && !change.better), "{preview:?}");
    let reward = initial.fields.iter().find(|f| f.label.contains("Clearfell")).unwrap();
    assert!(!engine.configuration_preview(&reward.id, "true")?.is_empty());
    assert!(!engine.configuration_preview("enemyIsBoss", "1")?.is_empty());
    assert!(!engine.configuration_preview("presetBossSkills", "2")?.is_empty());
    assert!(!engine.configuration_preview("enemyLevel", "10")?.is_empty());
    assert!(engine.configuration_preview("enemyIsBoss", "999").is_err());
    assert_eq!(initial, engine.configuration()?);
    assert_eq!(before, engine.stats()?.output);
    assert!(engine.configuration_preview("resistancePenalty", "1")?.is_empty());
    engine.edit_configuration(&ConfigEdit::Copy { title: "Test".into() })?;
    engine.edit_configuration(&set("resistancePenalty", "7"))?;
    assert!(engine.stats()?.output["FireResist"] < resist);
    engine.edit_configuration(&set("usePowerCharges", "true"))?;
    engine.edit_configuration(&set("overridePowerCharges", "2"))?;
    assert!(engine.configuration()?.fields.iter().any(|f| f.for_build && f.id == "overridePowerCharges" && f.value == "2"));
    assert!(engine.edit_configuration(&set("enemyIsBoss", "999")).is_err());
    let life = engine.stats()?.output["Life"];
    engine.edit_configuration(&ConfigEdit::AddGroup)?;
    engine.edit_configuration(&ConfigEdit::UpdateGroup {
        index: 2,
        group: ModifierGroup { title: "Life".into(), enabled: true, text: "+100 to maximum Life".into() },
    })?;
    assert!(engine.stats()?.output["Life"] > life);
    engine.edit_configuration(&ConfigEdit::RemoveGroup { index: 2 })?;
    assert_eq!(engine.stats()?.output["Life"], life);
    engine.edit_configuration(&ConfigEdit::Delete)?;
    assert_eq!(engine.configuration()?.active, initial.active);
    assert_eq!(engine.stats()?.output["FireResist"], resist);
    engine.edit_configuration(&set("enemyDamageType", "3"))?;
    let damage = engine.configuration()?;
    engine.configuration_preview("presetBossSkills", "2")?;
    engine.edit_configuration(&set("enemyDamageType", "3"))?;
    assert_eq!(damage, engine.configuration()?);
    engine.edit_configuration(&ConfigEdit::Create { title: "Boss".into() })?;
    engine.edit_configuration(&ConfigEdit::Rename { title: "Campaign".into() })?;
    let updated = engine.configuration()?;
    assert!(updated.sets.iter().any(|set| set.id == updated.active && set.title == "Campaign"));
    engine.edit_configuration(&ConfigEdit::Activate { id: initial.active })?;
    assert_eq!(engine.configuration()?.active, initial.active);
    Ok(())
}

#[test]
fn imported_tree_preserves_a_minimum_without_marking_quests_complete() -> Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    let layout = engine.tree_layout()?;
    let target = layout.nodes.iter().filter(|n| n.kind == "Notable" && n.ascendancy.is_none())
        .find(|n| {
            let preview = engine.node_preview(n.id).unwrap();
            preview.action == "add" && (3..=24).contains(&preview.points)
                && engine.node_choices(n.id).unwrap().is_empty()
        }).unwrap();
    engine.toggle_node(target.id, None)?;
    engine.set_level(1)?;
    let explicit = engine.snapshot_xml()?;
    engine.load_xml(&explicit, "Explicit zero")?;
    let points = |e: &mut Engine| e.tree_allocation().unwrap().points.unwrap();
    assert_eq!(points(&mut engine).imported_quest_minimum, None);
    let imported = explicit.lines().filter(|line| !line.contains("atlasforgeQuestPointsConfigured"))
        .collect::<Vec<_>>().join("\n");
    engine.load_xml(&imported, "Missing quest history")?;
    let initial = points(&mut engine);
    assert_eq!(initial.quest_points, 0);
    assert_eq!(initial.imported_quest_minimum, Some(initial.passives.used as u32));
    assert_eq!(initial.available, 0);
    let stage = engine.configuration()?.presets.into_iter()
        .find(|p| p.points >= initial.imported_quest_minimum.unwrap()).unwrap();
    assert_eq!(initial.suggested_campaign.as_deref(), Some(stage.name.as_str()));
    engine.set_level(2)?;
    engine.load_xml(&engine.snapshot_xml()?, "Reloaded")?;
    assert_eq!(points(&mut engine).available, 1);
    engine.reset_tree()?;
    assert_eq!(points(&mut engine).imported_quest_minimum, initial.imported_quest_minimum);
    let reward = engine.configuration()?.fields.into_iter().find(|f| f.quest_points.is_some()).unwrap();
    engine.edit_configuration(&set(&reward.id, "true"))?;
    let confirmed = points(&mut engine);
    assert_eq!(confirmed.imported_quest_minimum, None);
    assert_eq!(confirmed.suggested_campaign, None);
    assert_eq!(confirmed.quest_points, 2);
    engine.load_xml(&imported, "Level match")?;
    engine.set_level(50)?;
    let data = engine.configuration()?;
    let current = points(&mut engine);
    let stage = data.presets.iter().find(|p| Some(&p.name) == current.suggested_campaign.as_ref()).unwrap();
    if current.imported_quest_minimum.unwrap() <= 12 {
        assert_eq!(stage.name, "Act 3 complete");
    }
    let before = engine.stats()?.output;
    let values = data.fields.iter().filter(|f| f.quest_points.is_some())
        .map(|f| (f.id.clone(), stage.values[&f.id].clone())).collect();
    engine.edit_configuration(&ConfigEdit::ApplyCampaign { values, level: None })?;
    let applied = points(&mut engine);
    assert_eq!(applied.level_points, 49);
    assert_eq!(applied.quest_points, stage.points);
    assert_eq!(applied.suggested_campaign, None);
    assert_eq!(engine.stats()?.output, before);
    Ok(())
}

#[test]
fn campaign_rewards_are_explicit_and_variant_local() -> Result<()> {
    use atlasforge_core::VariantEdit;
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    let data = engine.configuration()?;
    let points = |engine: &mut Engine| engine.tree_allocation().unwrap().points.unwrap();
    assert_eq!(points(&mut engine).quest_points, 0);
    assert_eq!(data.fields.iter().filter(|f| f.quest_points.is_some()).count(), 12);
    assert_eq!(data.presets.iter().map(|p| p.points).collect::<Vec<_>>(), [0, 4, 8, 12, 16, 20, 22, 24, 0]);
    assert!(data.fields.iter().filter(|f| f.section == "Quest Rewards" && f.kind == "check").all(|f| f.value == "false"));
    let fresh = engine.stats()?.output;
    engine.load_xml(&engine.snapshot_xml()?, "Fresh")?;
    assert_eq!(engine.stats()?.output, fresh);
    for preset in &data.presets[..8] {
        engine.edit_configuration(&ConfigEdit::ApplyCampaign { values: preset.values.clone(), level: preset.level })?;
        let current = points(&mut engine);
        assert_eq!(current.quest_points, preset.points);
        assert_eq!(current.set_limit, preset.points);
        assert_eq!(current.level_limit, preset.level.unwrap() - 1 + preset.points);
    }
    let first = &data.presets[1];
    engine.edit_configuration(&ConfigEdit::ApplyCampaign { values: first.values.clone(), level: first.level })?;
    let budget = points(&mut engine);
    assert_eq!((budget.level_points, budget.quest_points, budget.level_limit, budget.set_limit), (14, 4, 18, 4));
    assert_eq!(engine.stats()?.output["FireResist"], -10.0);
    assert_eq!(engine.stats()?.output["ColdResist"], 0.0);
    let name = engine.variants()?.remove(0).name;
    engine.edit_variant(&VariantEdit::Add { name: "Custom".into(), copy: true, first: None, last: None })?;
    let crowbell = data.fields.iter().find(|f| f.help.contains("Crowbell")).unwrap();
    engine.edit_configuration(&set(&crowbell.id, "false"))?;
    engine.set_level(20)?;
    assert_eq!(points(&mut engine).level_limit, 21);
    engine.load_xml(&engine.snapshot_xml()?, "Campaign")?;
    assert_eq!(points(&mut engine).quest_points, 2);
    engine.edit_variant(&VariantEdit::Select { name })?;
    assert_eq!(points(&mut engine).quest_points, 4);
    assert_eq!(engine.stats()?.output["ColdResist"], 0.0);
    Ok(())
}
