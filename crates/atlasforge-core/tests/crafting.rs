use atlasforge_core::{Engine, EngineConfig, ItemAffixEdit, ItemDraft, ItemEdit, ItemRollEdit};

fn save(engine: &mut Engine, draft: ItemDraft) -> u32 {
    let result = engine
        .edit_items(&ItemEdit::Craft { draft })
        .expect("save craft");
    assert!(result.changed);
    result.item.expect("saved item id")
}

#[test]
fn variant_edits_fork_shared_gear_only_on_change() -> atlasforge_core::Result<()> {
    use atlasforge_core::VariantEdit;
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    let original = engine.variants()?.remove(0).name;
    let id = save(&mut engine, ItemDraft {
        base: Some("Crude Bow".into()), slot: Some("Weapon 1".into()),
        sockets: Some(1), runes: Some(vec!["Iron Rune".into()]), ..Default::default()
    });
    let bow = ItemDraft { item: Some(id), ..Default::default() };
    let before = engine.item_draft(&bow)?.text;
    let weapon = |engine: &mut Engine| {
        engine.items().unwrap().slots.into_iter().find(|s| s.name == "Weapon 1").unwrap()
    };
    engine.edit_variant(&VariantEdit::Add { name: "Maps".into(), copy: true, first: None, last: None })?;
    assert_eq!(weapon(&mut engine).item.unwrap().id, id);
    assert!(!engine.edit_items(&ItemEdit::Craft { draft: bow.clone() })?.changed);
    assert!(!engine.edit_items(&ItemEdit::Delete { item: id })?.changed);
    let edit = ItemDraft {
        sockets: Some(2), runes: Some(vec!["None".into(), "Adept Rune".into()]), ..bow.clone()
    };
    engine.item_draft(&edit)?;
    assert_eq!(engine.items()?.items.len(), 1);
    let fork = save(&mut engine, edit);
    assert_ne!(fork, id);
    let inventory = engine.items()?.items;
    let original_row = inventory.iter().find(|row| row.item.id == id).unwrap();
    assert_eq!(original_row.owners, [original.as_str()]);
    assert_eq!(original_row.runes, ["Iron Rune"]);
    let copy = inventory.iter().find(|row| row.item.id == fork).unwrap();
    assert_eq!(copy.owners, ["Maps"]);
    assert_eq!(copy.runes, ["None", "Adept Rune"]);
    assert_eq!(weapon(&mut engine).item.unwrap().id, fork);
    let equipped = weapon(&mut engine);
    assert_eq!(equipped.runes, ["None", "Adept Rune"]);
    assert_eq!(equipped.equipped_runes.len(), 1);
    assert_eq!(equipped.equipped_runes[0].name, "Adept Rune");
    assert!(!equipped.equipped_runes[0].lines.is_empty());
    engine.edit_items(&ItemEdit::Undo)?;
    assert_eq!(weapon(&mut engine).runes, ["Iron Rune"]);
    assert_eq!(engine.items()?.items.len(), 1);
    engine.edit_items(&ItemEdit::Redo)?;
    assert_eq!(weapon(&mut engine).item.unwrap().id, fork);
    assert_eq!(save(&mut engine, ItemDraft { item: Some(fork), sockets: Some(0), ..Default::default() }), fork);
    assert_eq!(engine.items()?.items.len(), 2);
    engine.load_xml(&engine.snapshot_xml()?, "Variants")?;
    assert!(weapon(&mut engine).runes.is_empty());
    engine.edit_variant(&VariantEdit::Select { name: original })?;
    assert_eq!(weapon(&mut engine).item.unwrap().id, id);
    assert_eq!(engine.item_draft(&bow)?.text, before);
    let inventory_copy = save(&mut engine, ItemDraft {
        item: Some(fork), sockets: Some(1), ..Default::default()
    });
    assert_ne!(inventory_copy, fork);
    assert_eq!(weapon(&mut engine).item.unwrap().id, id);
    engine.edit_variant(&VariantEdit::Select { name: "Maps".into() })?;
    assert_eq!(weapon(&mut engine).item.unwrap().id, fork);
    assert!(weapon(&mut engine).runes.is_empty());
    Ok(())
}

#[test]
fn drafts_preview_and_commit_pob_item_edits() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let before = engine.items().expect("initial items");
    let before_stats = engine.stats().expect("initial stats").output;

    let mut draft = ItemDraft {
        base: Some("Crude Bow".into()),
        slot: Some("Weapon 1".into()),
        sockets: Some(1),
        ..ItemDraft::default()
    };
    let base = engine.item_draft(&draft).expect("base preview");
    assert_eq!(base.base, "Crude Bow");
    let prefix = base
        .affixes
        .iter()
        .find(|affix| affix.kind == "prefix")
        .expect("prefix slot");
    let modifier = prefix
        .choices
        .iter()
        .find(|choice| choice.has_range)
        .expect("ranged bow prefix");
    let rune = base
        .rune_choices
        .iter()
        .find(|rune| rune.name == "Iron Rune")
        .expect("Iron Rune");
    draft.affixes.push(ItemAffixEdit {
        kind: prefix.kind.clone(),
        index: prefix.index,
        id: Some(modifier.id.clone()),
        roll: Some(0.0),
    });
    draft.runes = Some(vec![rune.name.clone()]);
    let low = engine.item_draft(&draft).expect("minimum roll");
    draft.affixes[0].roll = Some(1.0);
    let high = engine.item_draft(&draft).expect("maximum roll");
    assert_ne!(low.tooltip.lines, high.tooltip.lines);
    assert_eq!(high.runes, ["Iron Rune"]);
    assert_eq!(high.sockets, 1);
    assert!(high.text.contains("Rune: Iron Rune"));
    assert_eq!(rune.category, "Rune");
    assert!(high.rune_choices.iter().any(|choice| choice.category == "SoulCore"));
    let ranked = engine.rank_runes(&draft, 1, "Dex").expect("rank bow socket");
    let position = |name| ranked.iter().position(|entry| entry == name).expect("ranked rune");
    assert!(position("Adept Rune") < position("Lesser Adept Rune"));
    assert!(position("Lesser Adept Rune") < position("Iron Rune"));
    assert!(engine.rank_runes(&draft, 2, "Life").is_err());
    assert!(engine.rank_runes(&draft, 1, "Unknown").is_err());
    let limited = high.rune_choices.iter().find(|rune| rune.limit == Some(1)).expect("limited augment");
    let two_sockets = ItemDraft {
        sockets: Some(2),
        runes: Some(vec![limited.name.clone(), "None".into()]),
        ..draft.clone()
    };
    for sort in ["FullDPS", "CombinedDPS", "TotalEHP", "Life", "EnergyShield", "Mana", "Spirit", "Armour", "Evasion"] {
        let choices = engine.rank_runes(&two_sockets, 2, sort).expect("rank second socket");
        assert!(choices.contains(&rune.name));
        assert!(!choices.contains(&limited.name));
    }
    let invalid = ItemDraft {
        runes: Some(vec!["Unknown Rune".into()]),
        ..draft.clone()
    };
    assert!(engine.item_draft(&invalid).is_err());
    assert!(engine
        .edit_items(&ItemEdit::Craft { draft: invalid })
        .is_err());
    let after_preview = engine.items().expect("items after previews");
    assert_eq!(after_preview.items.len(), before.items.len());
    assert_eq!(after_preview.can_undo, before.can_undo);
    assert_eq!(
        engine.stats().expect("stats after previews").output,
        before_stats
    );

    let id = save(&mut engine, draft);
    let items = engine.items().expect("equipped craft");
    let weapon = items
        .slots
        .iter()
        .find(|slot| slot.name == "Weapon 1")
        .expect("weapon slot");
    assert_eq!(weapon.item.as_ref().map(|item| item.id), Some(id));
    assert_eq!(weapon.runes, ["Iron Rune"]);
    assert!(before.slots.iter().all(|slot| slot.runes.is_empty()));
    let original = ItemDraft {
        item: Some(id),
        ..ItemDraft::default()
    };
    let saved = engine.item_draft(&original).expect("saved bow");
    assert_eq!(saved.text, high.text);

    let mut text_draft = ItemDraft {
        item: Some(id),
        text: Some(saved.text.replacen("New Item", "Test Bow", 1)),
        ..ItemDraft::default()
    };
    assert_eq!(save(&mut engine, text_draft.clone()), id);
    let renamed = engine.item_draft(&original).expect("renamed bow");
    assert!(renamed.name.contains("Test Bow"));
    text_draft.copy = true;
    let copy_id = save(&mut engine, text_draft);
    assert_ne!(copy_id, id);
    assert!(
        engine
            .edit_items(&ItemEdit::Undo)
            .expect("undo copy")
            .changed
    );
    assert!(engine
        .item_draft(&ItemDraft {
            item: Some(copy_id),
            ..ItemDraft::default()
        })
        .is_err());
    assert!(
        engine
            .edit_items(&ItemEdit::Undo)
            .expect("undo rename")
            .changed
    );
    assert_eq!(
        engine.item_draft(&original).expect("restored bow").text,
        saved.text
    );
    assert!(
        engine
            .edit_items(&ItemEdit::Undo)
            .expect("undo bow")
            .changed
    );
    assert_eq!(
        engine.items().expect("restored build").items.len(),
        before.items.len()
    );
    assert!(
        engine
            .edit_items(&ItemEdit::Redo)
            .expect("redo bow")
            .changed
    );
    assert_eq!(
        engine.item_draft(&original).expect("redone bow").text,
        saved.text
    );

    let mut raw = ItemDraft {
        text: Some("Rarity: RARE\nTest Ring\nRuby Ring\nImplicits: 0\n{range:0.25}+(10-30) to maximum Life".into()),
        ..ItemDraft::default()
    };
    let ring = engine.item_draft(&raw).expect("raw ring preview");
    let roll = ring
        .rolls
        .iter()
        .find(|roll| roll.line.contains("maximum Life"))
        .expect("raw roll");
    raw.rolls.push(ItemRollEdit {
        kind: roll.kind.clone(),
        index: roll.index,
        roll: 1.0,
    });
    let max = engine.item_draft(&raw).expect("adjusted ring roll");
    assert_ne!(ring.tooltip.lines, max.tooltip.lines);
    assert_eq!(max.rolls[0].roll, 1.0);

    save(&mut engine, ItemDraft {
        sockets: Some(3),
        runes: Some(vec!["None".into(), "Iron Rune".into()]),
        ..original
    });
    let updated = engine.items().expect("equipment with mixed sockets");
    let weapon = updated.slots.iter().find(|slot| slot.name == "Weapon 1").expect("weapon slot");
    assert_eq!(weapon.runes, ["None", "Iron Rune", "None"]);
}
