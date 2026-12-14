use atlasforge_core::{Engine, EngineConfig, ItemEdit};

#[test]
fn catalog_is_slot_specific_and_imports_independent_copies() {
    let mut engine = Engine::new(&EngineConfig::default()).unwrap();
    engine.new_build().unwrap();
    let rings = engine.item_catalog("Ring 2", false, "Life").unwrap();
    assert!(rings.len() > 5);
    assert!(rings.iter().all(|row| row.category == "Ring"));
    let name = rings.iter().find(|row| row.item.title.as_deref() == Some("Andvarius")).unwrap().item.name.clone();
    let tooltip = engine.catalog_tooltip("Ring 2", &name, false).unwrap();
    assert!(!tooltip.lines.is_empty());
    assert_eq!(tooltip.comparisons.len(), 1);
    assert_eq!(tooltip.rarity, "UNIQUE");
    let preview = engine.item_draft(&atlasforge_core::ItemDraft {
        text: Some(rings.iter().find(|row| row.item.name == name).unwrap().raw.clone()),
        slot: Some("Ring 2".into()), ..Default::default()
    }).unwrap();
    assert_eq!(preview.rarity, "UNIQUE");
    assert!(engine.items().unwrap().items.is_empty());
    let equip = |slot: &str| ItemEdit::ImportItem { slot: slot.into(), name: name.clone(), rare: false };
    assert!(!engine.edit_items(&equip("Boots")).unwrap().changed);
    let added = engine.edit_items(&equip("Ring 2")).unwrap().item.unwrap();
    let items = engine.items().unwrap();
    assert!(items.slots.iter().find(|s| s.name == "Ring 1").unwrap().item.is_none());
    assert_eq!(items.slots.iter().find(|s| s.name == "Ring 2").unwrap().item.as_ref().unwrap().id, added);
    engine.edit_items(&ItemEdit::Undo).unwrap();
    assert!(engine.items().unwrap().items.is_empty());
    let rares = engine.item_catalog("Weapon 1", true, "Name").unwrap();
    let rare = rares.first().unwrap();
    assert_eq!(engine.catalog_tooltip("Weapon 1", &rare.item.name, true).unwrap().rarity, "RARE");
    assert!(!engine.catalog_tooltip("Weapon 1", &rare.item.name, true).unwrap().lines.is_empty());
    assert!(engine.edit_items(&ItemEdit::ImportItem {
        slot: "Weapon 1".into(), name: rare.item.name.clone(), rare: true,
    }).unwrap().changed);
}
