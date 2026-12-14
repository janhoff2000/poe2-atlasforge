use atlasforge_core::{Engine, EngineConfig, PartyChange, PartyEdit::*, encode_build_code};

#[test]
fn support_import_rebuild_and_scoped_clear() {
    let mut engine = Engine::new(&EngineConfig::default()).unwrap();
    engine.new_build().unwrap();
    let life = engine.stats().unwrap().output["Life"];
    let xml = r#"<PathOfBuilding2><Party><ExportedBuffs name="Aura">Test Aura
100
50|Party|Life|BASE|-|-|type=GlobalEffect/effectType=Aura
---</ExportedBuffs><ExportedBuffs name="PartyMemberStats">Life=900</ExportedBuffs></Party></PathOfBuilding2>"#;
    let code = encode_build_code(xml).unwrap();
    assert_eq!(engine.party_exports(&code).unwrap(), ["Aura", "Party Member Stats"]);
    let data = engine.party(Import { code: code.clone() }).unwrap();
    assert_eq!(data.groups.len(), 7);
    assert!(data.groups.iter().any(|g| g.summary.contains("Test Aura")));
    assert!(engine.stats().unwrap().output["Life"] > life);
    assert!(engine.party(Import { code: "<PathOfBuilding2/>".into() }).is_err());
    assert!(engine.party(Disable).unwrap().disabled);
    assert_eq!(engine.stats().unwrap().output["Life"], life);
    engine.party(Rebuild { changes: vec![PartyChange {
        id: "EnemyConditions".into(), text: "Condition:Chilled".into(),
    }] }).unwrap();
    assert!(engine.stats().unwrap().output["Life"] > life);
    engine.party(Options { destination: "Party Member Stats".into(), append: true, advanced: true }).unwrap();
    let data = engine.party(Import { code }).unwrap();
    assert!(data.groups.iter().any(|g| g.text == "Life=900\nLife=900"));
    let data = engine.party(Clear).unwrap();
    assert!(data.groups.iter().any(|g| g.id == "Party Member Stats" && g.text.is_empty()));
    assert!(data.groups.iter().any(|g| g.text == "Condition:Chilled"));
    assert!(engine.stats().unwrap().output["Life"] > life);
    engine.party(Options { destination: "All".into(), append: false, advanced: false }).unwrap();
    assert!(engine.party(Clear).unwrap().groups.iter().all(|g| g.text.is_empty()));
    assert_eq!(engine.stats().unwrap().output["Life"], life);
}
