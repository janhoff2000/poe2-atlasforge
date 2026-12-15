use atlasforge_core::{Engine, EngineConfig, ItemEdit, ItemEditResult, Items};

const BUILD: &str = r#"
<PathOfBuilding2>
  <Build className="Duelist" ascendClassName="None" level="1" targetVersion="0_1"/>
  <Items activeItemSet="1">
    <Item id="2">Rarity: RARE
Golem Loop
Ruby Ring
Implicits: 0
+40 to maximum Life</Item>
    <Item id="6">Rarity: RARE
Mind Stone
Sapphire
Implicits: 0
8% increased maximum Energy Shield</Item>
    <Item id="9">Rarity: RARE
Iron Heart
Ruby Ring
Implicits: 0
+30 to maximum Life</Item>
    <ItemSet id="1" title="Mapping" weaponSet="2">
      <Slot name="Ring 1" itemId="2"/>
    </ItemSet>
    <ItemSet id="4" title="Bossing">
      <Slot name="Ring 2" itemId="9"/>
    </ItemSet>
  </Items>
  <Tree activeSpec="1">
    <Spec title="Mapping" treeVersion="1_0" classInternalId="3" ascendClassId="0" nodes=""/>
    <Spec title="Bossing" treeVersion="1_0" classInternalId="3" ascendClassId="0" nodes="">
      <Sockets><Socket nodeId="26725" itemId="6"/></Sockets>
    </Spec>
  </Tree>
</PathOfBuilding2>
"#;

fn edit(engine: &mut Engine, edit: ItemEdit) -> ItemEditResult {
    engine.edit_items(&edit).unwrap_or_else(|error| panic!("{edit:?}: {error}"))
}

fn change(engine: &mut Engine, action: ItemEdit) -> Items {
    let result = engine.edit_items(&action).unwrap_or_else(|error| panic!("{action:?}: {error}"));
    assert!(result.changed, "{action:?}: {:?}", result.message);
    engine.items().expect("items")
}

fn inventory(items: &Items) -> Vec<u32> {
    items.items.iter().map(|entry| entry.item.id).collect()
}

fn equipped(items: &Items, name: &str) -> Option<u32> {
    items.slots.iter().find(|slot| slot.name == name).expect("slot").item.as_ref().map(|item| item.id)
}

#[test]
fn imported_variants_with_one_item_set_keep_independent_modifiers() -> atlasforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    let start = BUILD.find("<ItemSet id=\"4\"").unwrap();
    let end = BUILD.find("</Items>").unwrap();
    engine.load_xml(&format!("{}{}", &BUILD[..start], &BUILD[end..]), "Shared gear")?;
    let life = engine.stats()?.output["Life"];
    let draft = atlasforge_core::ItemDraft {
        item: Some(2),
        text: Some("Rarity: RARE\nGolem Loop\nRuby Ring\nImplicits: 0\n+90 to maximum Life".into()),
        ..Default::default()
    };
    let changed = edit(&mut engine, ItemEdit::Craft { draft }).item.unwrap();
    assert_ne!(changed, 2);
    assert_eq!(equipped(&engine.items()?, "Ring 1"), Some(changed));
    assert!(engine.stats()?.output["Life"] > life);
    engine.edit_variant(&atlasforge_core::VariantEdit::Select { name: "Bossing".into() })?;
    assert_eq!(equipped(&engine.items()?, "Ring 1"), Some(2));
    assert_eq!(engine.stats()?.output["Life"], life);
    Ok(())
}

#[test]
fn editing_an_inactive_trees_jewel_preserves_its_original() -> atlasforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.load_xml(BUILD, "Jewel")?;
    let jewel = atlasforge_core::ItemDraft { item: Some(6), ..Default::default() };
    let original = engine.item_draft(&jewel)?.text;
    let draft = atlasforge_core::ItemDraft {
        text: Some(original.replace("Mind Stone", "Other Stone")),
        ..jewel.clone()
    };
    let copy = edit(&mut engine, ItemEdit::Craft { draft }).item.unwrap();
    assert_ne!(copy, 6);
    assert!(!edit(&mut engine, ItemEdit::Delete { item: 6 }).changed);
    assert_eq!(engine.item_draft(&jewel)?.text, original);
    assert!(inventory(&change(&mut engine, ItemEdit::DeleteUnused)).contains(&6));
    Ok(())
}

#[test]
fn manages_item_sets_and_inventory_with_undo() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.load_xml(BUILD, "Item management").expect("load fixture");

    let copied = change(&mut engine, ItemEdit::CopyItemSet { id: 1, title: "Leveling".into() });
    let copy_id = copied.item_set;
    assert!(![1, 4].contains(&copy_id));
    assert_eq!(copied.item_sets.len(), 3);
    assert_eq!(copied.weapon_set, 2);
    assert_eq!(equipped(&copied, "Ring 1"), Some(2));
    let renamed = change(&mut engine, ItemEdit::RenameItemSet { id: copy_id, title: "  Campaign  ".into() });
    assert_eq!(renamed.item_sets.iter().find(|set| set.id == copy_id).expect("copy").title, "Campaign");

    let deleted = change(&mut engine, ItemEdit::DeleteItemSet { id: copy_id });
    assert_eq!(deleted.item_set, 4);
    assert_eq!(equipped(&deleted, "Ring 2"), Some(9));
    let restored = change(&mut engine, ItemEdit::Undo);
    assert_eq!(restored.item_set, copy_id);
    assert_eq!(equipped(&restored, "Ring 1"), Some(2));
    assert_eq!(change(&mut engine, ItemEdit::Redo).item_set, 4);

    let empty = change(&mut engine, ItemEdit::CreateItemSet { title: "Empty".into() });
    assert_eq!(empty.weapon_set, 1);
    assert_eq!(equipped(&empty, "Ring 1"), None);
    assert_eq!(equipped(&empty, "Ring 2"), None);
    let switched = change(&mut engine, ItemEdit::ItemSet { id: 1 });
    assert_eq!(equipped(&switched, "Ring 1"), Some(2));

    let duplicated = change(&mut engine, ItemEdit::Duplicate { item: 2 });
    let duplicate = duplicated.items.last().expect("duplicate");
    let duplicate_id = duplicate.item.id;
    assert!(![2, 6, 9].contains(&duplicate_id));
    assert_eq!(duplicate.item.name, duplicated.items[0].item.name);
    assert_eq!(equipped(&duplicated, "Ring 2"), None);
    let equipped_second = change(&mut engine, ItemEdit::QuickEquip { item: duplicate_id, second: true });
    assert_eq!(equipped(&equipped_second, "Ring 2"), Some(duplicate_id));
    let unequipped = change(&mut engine, ItemEdit::QuickEquip { item: duplicate_id, second: true });
    assert_eq!(equipped(&unequipped, "Ring 2"), None);
    assert_eq!(equipped(&unequipped, "Ring 1"), Some(2));

    let sorted = inventory(&change(&mut engine, ItemEdit::SortItems));
    assert_ne!(sorted, inventory(&unequipped));
    assert_eq!(inventory(&change(&mut engine, ItemEdit::Undo)), inventory(&unequipped));
    assert_eq!(inventory(&change(&mut engine, ItemEdit::Redo)), sorted);

    let kept: Vec<_> = sorted.iter().copied().filter(|&id| id != duplicate_id).collect();
    assert_eq!(inventory(&change(&mut engine, ItemEdit::DeleteUnused)), kept);
    assert!(!edit(&mut engine, ItemEdit::DeleteUnused).changed);
    assert_eq!(inventory(&change(&mut engine, ItemEdit::Undo)), sorted);
    assert_eq!(inventory(&change(&mut engine, ItemEdit::Redo)), kept);
    assert_eq!(equipped(&change(&mut engine, ItemEdit::ItemSet { id: 4 }), "Ring 2"), Some(9));

    let linked = engine.edit_items(&ItemEdit::DeleteItemSet { id: 1 }).unwrap_err();
    assert!(linked.to_string().contains("Mapping"));
    engine.edit_variant(&atlasforge_core::VariantEdit::Remove { name: "Mapping".into() }).unwrap();
    change(&mut engine, ItemEdit::DeleteItemSet { id: 1 });
    change(&mut engine, ItemEdit::DeleteItemSet { id: empty.item_set });
    let refused = edit(&mut engine, ItemEdit::DeleteItemSet { id: 4 });
    assert!(!refused.changed && refused.message.is_some());
}
