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
    let preview = engine.configuration_preview("resistancePenalty", "1")?;
    assert!(preview.iter().any(|change| change.label.contains("Fire") && change.better), "{preview:?}");
    let reward = initial.fields.iter().find(|f| f.label.contains("Clearfell")).unwrap();
    assert!(!engine.configuration_preview(&reward.id, "false")?.is_empty());
    assert!(!engine.configuration_preview("enemyIsBoss", "1")?.is_empty());
    assert!(!engine.configuration_preview("presetBossSkills", "2")?.is_empty());
    assert!(!engine.configuration_preview("enemyLevel", "10")?.is_empty());
    assert!(engine.configuration_preview("enemyIsBoss", "999").is_err());
    assert_eq!(initial, engine.configuration()?);
    assert_eq!(before, engine.stats()?.output);
    assert!(engine.configuration_preview("resistancePenalty", "7")?.is_empty());
    engine.edit_configuration(&ConfigEdit::Copy { title: "Test".into() })?;
    engine.edit_configuration(&set("resistancePenalty", "1"))?;
    assert!(engine.stats()?.output["FireResist"] > resist);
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
