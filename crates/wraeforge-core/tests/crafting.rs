use wraeforge_core::{Engine, EngineConfig, ItemAffixEdit, ItemDraft, ItemEdit, ItemRollEdit};

fn save(engine: &mut Engine, draft: ItemDraft) -> u32 {
    let result = engine
        .edit_items(&ItemEdit::Craft { draft })
        .expect("save craft");
    assert!(result.changed);
    result.item.expect("saved item id")
}

#[test]
fn variant_edits_fork_shared_gear_only_on_change() -> wraeforge_core::Result<()> {
    use wraeforge_core::VariantEdit;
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

#[test]
fn regex_catalog_works_before_a_build_is_opened() -> wraeforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    let related = engine.regex_affixes("Piercing Crossbow", true)?;
    let exact = engine.regex_affixes("Piercing Crossbow", false)?;
    assert!(related.similar.iter().any(|base| base == "Makeshift Crossbow"));
    for kind in ["Prefix", "Suffix", "Corrupted", "Unique"] {
        assert!(related.mods.iter().any(|entry| entry.kind == kind));
    }
    assert!(exact.mods.len() < related.mods.len());
    assert!(exact.mods.iter().any(|entry| entry.lines.iter().any(|line| line.contains("Lightning Damage"))));
    Ok(())
}

#[test]
fn drop_comparison_checks_both_rings_without_saving() -> wraeforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    engine.set_level(45)?;
    let ring = |life| format!("Item Class: Rings\nRarity: Rare\nStorm Band\nIron Ring\n--------\nItem Level: 35\n--------\n+{life} to maximum Life");
    for (slot, life) in [("Ring 1", 10), ("Ring 2", 60)] {
        save(&mut engine, ItemDraft { text: Some(ring(life)), slot: Some(slot.into()), ..Default::default() });
    }
    let before = engine.snapshot_xml()?;
    let preview = engine.compare_drop(&ring(35))?;
    assert_eq!(preview.options.len(), 2);
    for (slot, verdict) in [("Ring 1", "Likely upgrade"), ("Ring 2", "Keep current item")] {
        let option = preview.options.iter().find(|row| row.slot == slot).unwrap();
        assert_eq!(option.verdict, verdict, "{option:?}");
        assert!(option.highlights.iter().any(|change| change.label == "Life" && change.better == (slot == "Ring 1")));
    }
    let mixed = engine.compare_drop(&(ring(35) + "\n+25% to Cold Resistance"))?;
    assert_eq!(mixed.options.iter().find(|row| row.slot == "Ring 2").unwrap().verdict, "Trade-off");
    assert!(engine.compare_drop("unrelated clipboard").is_err());
    assert!(engine.compare_drop(&(ring(35) + "\n--------\nUnidentified")).is_err());
    let high = engine.compare_drop("Item Class: Rings\nRarity: Rare\nStorm Band\nIron Ring\n--------\nRequirements:\nLevel: 60\n--------\nItem Level: 80\n--------\n+90 to maximum Life")?;
    assert!(high.options.iter().all(|option| !option.usable), "{high:?}");
    assert_eq!(before, engine.snapshot_xml()?);
    save(&mut engine, ItemDraft { text: Some(ring(35)), slot: Some("Ring 1".into()), ..Default::default() });
    assert_eq!(engine.items()?.items.len(), 3);
    assert!(engine.edit_items(&wraeforge_core::ItemEdit::Undo)?.changed);
    assert_eq!(engine.items()?.items.len(), 2);
    Ok(())
}

#[test]
fn gear_priorities_follow_level_and_resistance_gaps() -> wraeforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    for (level, speed) in [(15, 10), (16, 15), (33, 20)] {
        engine.set_level(level)?;
        let advice = engine.item_stat_gains("Boots", "Build")?;
        assert_eq!(advice.character_level, level);
        assert!(advice.gains.iter().all(|row| row.tier_level <= level));
        let movement = advice.gains.iter().find(|row| row.modifier.contains("Movement Speed")).unwrap();
        assert_eq!(movement.modifier, format!("{speed}% increased Movement Speed"));
        assert_eq!(movement.priority.as_deref(), Some("Movement speed"));
    }
    save(&mut engine, ItemDraft {
        text: Some("Rarity: RARE\nTest Ring\nIron Ring\nImplicits: 0\n+150% to Fire Resistance\n+70% to Cold Resistance".into()),
        slot: Some("Ring 1".into()), ..Default::default()
    });
    let advice = engine.item_stat_gains("Helmet", "Build")?;
    let resist = |element: &str| advice.gains.iter().find(|row| row.modifier.ends_with(&format!("to {element} Resistance")));
    assert!(resist("Fire").is_none_or(|row| row.priority.is_none()));
    assert_eq!(resist("Lightning").unwrap().priority.as_deref(), Some("Elemental resistance gap"));
    assert!(resist("Lightning").unwrap().gain > resist("Cold").unwrap().gain);
    let life = engine.item_stat_gains("Helmet", "Life")?;
    assert!(life.gains.iter().all(|row| row.priority.is_none() && row.tier_level <= 33
        && row.changes.len() == 1 && row.changes[0].stat == "Life" && row.gain == row.changes[0].value));
    Ok(())
}

#[test]
fn empty_gear_advice_uses_the_skill_without_equipping_the_sample() -> wraeforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    for slot in ["Weapon 1", "Weapon 2", "Boots"] {
        let advice = engine.item_stat_gains(slot, "Build")?;
        assert!(!advice.gains.is_empty(), "{slot} {:?}", advice.preview_base);
    }
    for (name, weapon) in [("Lightning Arrow", "Bow"), ("Spark", "Wand"), ("Galvanic Rounds", "Crossbow")] {
        engine.new_build()?;
        let gem = engine.gem_list()?.into_iter().find(|gem| gem.name == name && !gem.legacy).expect(name);
        engine.edit_skills(&wraeforge_core::SkillEdit::NewGroupWithGem { gem_id: gem.id })?;
        engine.set_level(45)?;
        let before = engine.snapshot_xml()?;
        let advice = engine.item_stat_gains("Weapon 1", "Build")?;
        assert!(advice.preview_base.as_deref().is_some_and(|s| s.contains(weapon)), "{name}: {:?} {:?}", advice.skill, advice.preview_base);
        assert!(advice.gains.iter().any(|row| row.changes.iter().any(|change| change.stat == advice.damage_stat && change.value > 0.0)), "{name} {:?}", advice.baseline);
        if name == "Galvanic Rounds" {
            assert!(advice.gains.iter().any(|row| row.modifier.contains("Lightning Damage")
                && row.priority.as_deref() == Some("Matches skill damage")), "{:?}", advice.gains);
        }
        if name == "Lightning Arrow" {
            let ring = engine.item_stat_gains_for_base("Ring 1", "CombinedDPS", Some("Iron Ring"))?;
            assert_eq!(ring.preview_weapon, advice.preview_base);
            assert_eq!(ring.preview_base.as_deref(), Some("Iron Ring"));
            assert!(!ring.gains.is_empty());
            for slot in ["Boots", "Helmet", "Body Armour", "Gloves", "Ring 2", "Amulet", "Belt"] {
                let result = engine.item_stat_gains(slot, "Build")?;
                assert!(!result.gains.is_empty(), "{slot}");
            }
        }
        assert_eq!(before, engine.snapshot_xml()?);
    }
    Ok(())
}

#[test]
fn imported_ring_stat_gains_follow_the_goal_without_editing_gear() -> wraeforge_core::Result<()> {
    let mut engine = Engine::new(&EngineConfig::default())?;
    engine.new_build()?;
    save(&mut engine, ItemDraft {
        text: Some("Rarity: RARE\nTest Ring\nRuby Ring\nImplicits: 0\n+15 to maximum Life".into()),
        slot: Some("Ring 1".into()), ..Default::default()
    });
    engine.load_xml(&engine.snapshot_xml()?, "Imported")?;
    let before = engine.snapshot_xml()?;
    for goal in ["Build", "Life", "Mana", "CombinedDPS", "TotalEHP"] {
        let advice = engine.item_stat_gains("Ring 1", goal)?;
        let gains = advice.gains;
        if goal == "Build" {
            assert!(advice.baseline.iter().any(|metric| metric.stat == "ColdResist" && metric.missing.is_some()));
            assert!(gains.iter().any(|row| row.changes.iter().any(|metric| metric.stat == "Life" && metric.value > 0.0)));
        }
        assert!(!gains.is_empty(), "{goal}");
        if matches!(goal, "Life" | "Mana") {
            assert!(gains.iter().any(|row| row.modifier.contains(&format!("maximum {goal}"))));
        }
        assert!(gains.iter().all(|row| row.gain > 0.0));
        assert!(gains.windows(2).all(|pair| pair[0].gain >= pair[1].gain));
    }
    assert_eq!(before, engine.snapshot_xml()?);
    Ok(())
}
