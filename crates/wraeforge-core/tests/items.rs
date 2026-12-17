//! The Items tab: items are pasted, equipped and switched as PoB's controls do it.

use wraeforge_core::{Engine, EngineConfig, ItemEdit, ItemRef, Items, TooltipLine};

const RING: &str = "Item Class: Rings
Rarity: Rare
Golem Loop
Ruby Ring
--------
Requires: Level 8
--------
Item Level: 40
--------
+25% to Fire Resistance (implicit)
--------
+40 to maximum Life
+30% to Cold Resistance";

const LIFE_FLASK: &str = "Item Class: Life Flasks
Rarity: Normal
Gargantuan Life Flask
--------
Recovers 1460 Life over 3 Seconds
Consumes 10 of 75 Charges on use
--------
Item Level: 50";

fn edit(engine: &mut Engine, edit: ItemEdit) -> Option<u32> {
    let result = engine.edit_items(&edit).expect("edit");
    assert!(result.changed, "{edit:?} changed nothing: {:?}", result.message);
    result.item
}

fn slot<'a>(items: &'a Items, name: &str) -> &'a wraeforge_core::ItemSlot {
    items.slots.iter().find(|s| s.name == name).unwrap_or_else(|| panic!("{name} is listed"))
}

fn text(lines: &[TooltipLine]) -> String {
    lines
        .iter()
        .filter_map(|line| match line {
            TooltipLine::Text { runs, .. } => Some(runs.iter().map(|r| r.text.as_str()).collect::<String>()),
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn stat(engine: &mut Engine, name: &str) -> f64 {
    engine.stats().expect("stats").output.get(name).copied().unwrap_or(0.0)
}

#[test]
fn equipping_items_works_as_in_pob() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");

    let items = engine.items().expect("items");
    assert!(items.items.is_empty());
    assert!(slot(&items, "Weapon 2").blocked_by.is_none());
    for (base, blocked) in [("Montante", true), ("Crude Bow", false)] {
        let id = edit(&mut engine, ItemEdit::Craft {
            draft: wraeforge_core::ItemDraft {
                base: Some(base.into()),
                slot: Some("Weapon 1".into()),
                ..Default::default()
            },
        }).expect("main-hand item");
        let equipped = engine.items().expect("equipment");
        let offhand = slot(&equipped, "Weapon 2");
        assert!(offhand.item.is_none());
        assert_eq!(offhand.blocked_by.as_ref().map(|item| item.id), blocked.then_some(id));
        edit(&mut engine, ItemEdit::Undo);
        assert!(slot(&engine.items().unwrap(), "Weapon 2").blocked_by.is_none());
    }
    assert_eq!((items.weapon_set, items.weapon_sets), (1, 2));
    assert_eq!(items.item_sets.len(), 1);
    let names: Vec<&str> = items.slots.iter().map(|s| s.name.as_str()).collect();
    for name in ["Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt", "Flask 1", "Charm 1"] {
        assert!(names.contains(&name), "{name} is listed: {names:?}");
    }
    assert!(!names.contains(&"Weapon 1 Swap"), "only the active weapon set's weapons");
    assert_eq!(slot(&items, "Flask 1").active, Some(false));
    assert_eq!(slot(&items, "Helmet").active, None);

    let life = stat(&mut engine, "Life");
    let ring = edit(&mut engine, ItemEdit::Paste { text: RING.into() }).expect("the pasted ring's id");
    let items = engine.items().expect("items");
    let equipped = slot(&items, "Ring 1").item.as_ref().expect("PoB equips a pasted item into the first empty slot");
    assert_eq!((equipped.id, equipped.title.as_deref(), equipped.base.as_deref()), (ring, Some("Golem Loop"), Some("Ruby Ring")));
    assert_eq!(equipped.rarity, "RARE");
    assert!(equipped.color.as_deref().is_some_and(|c| c.starts_with('#')));
    assert_eq!(slot(&items, "Ring 2").choices, [ring], "the ring can go in either ring slot");
    assert!(slot(&items, "Helmet").choices.is_empty());
    assert_eq!(items.items[0].slot.as_deref(), Some("Ring 1"));
    assert!(stat(&mut engine, "Life") > life + 39.0, "the ring's life counts");

    let tooltip = engine.item_tooltip(&ItemRef { id: ring, slot: Some("Ring 2".into()) }).expect("tooltip");
    assert_eq!(tooltip.rarity, "RARE");
    let lines = text(&tooltip.lines);
    assert!(lines.starts_with("Golem Loop\nRuby Ring"), "{lines}");
    assert!(lines.contains("+40 to maximum Life") && lines.contains("+30% to Cold Resistance"), "{lines}");
    assert!(!lines.contains("Tip:"), "PoB's tips name its own keys");
    assert_eq!(tooltip.comparisons.len(), 1, "only the slot asked about");
    let heading: String = tooltip.comparisons[0].heading[0].iter().map(|r| r.text.as_str()).collect();
    assert_eq!(heading, "Equipping this item in Ring 2 will give you:");
    let more_life = tooltip.comparisons[0].changes.iter().find(|c| c.label == "Total Life").expect("a second ring adds life");
    assert!(more_life.better && more_life.change.starts_with('+'), "{more_life:?}");

    let removing = engine.item_tooltip(&ItemRef { id: ring, slot: Some("Ring 1".into()) }).expect("tooltip");
    let heading: String = removing.comparisons[0].heading[0].iter().map(|r| r.text.as_str()).collect();
    assert_eq!(heading, "Removing this item from Ring 1 will give you:");
    let lost_life = removing.comparisons[0].changes.iter().find(|c| c.label == "Total Life").expect("life changes");
    assert!(!lost_life.better && lost_life.change.starts_with('-'), "{lost_life:?}");

    edit(&mut engine, ItemEdit::Equip { slot: "Ring 1".into(), item: None });
    assert!(slot(&engine.items().expect("items"), "Ring 1").item.is_none());
    assert!((stat(&mut engine, "Life") - life).abs() < 0.01);
    let refused = engine.edit_items(&ItemEdit::Equip { slot: "Helmet".into(), item: Some(ring) }).expect("edit");
    assert!(!refused.changed && refused.message.is_some(), "a ring can't go on the head");

    edit(&mut engine, ItemEdit::Undo);
    let items = engine.items().expect("items");
    assert_eq!(slot(&items, "Ring 1").item.as_ref().map(|i| i.id), Some(ring), "undo puts the ring back");
    assert!(items.can_redo);
    edit(&mut engine, ItemEdit::Redo);
    assert!(slot(&engine.items().expect("items"), "Ring 1").item.is_none());

    let unreadable = engine.edit_items(&ItemEdit::Paste { text: "not an item".into() }).expect("edit");
    assert!(!unreadable.changed && unreadable.message.is_some());

    edit(&mut engine, ItemEdit::Delete { item: ring });
    assert!(engine.items().expect("items").items.is_empty());
}

#[test]
fn flasks_and_weapon_sets_switch_as_in_pob() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");

    let flask = edit(&mut engine, ItemEdit::Paste { text: LIFE_FLASK.into() }).expect("the flask's id");
    let items = engine.items().expect("items");
    assert_eq!(slot(&items, "Flask 1").item.as_ref().map(|i| i.id), Some(flask));
    assert_eq!(slot(&items, "Flask 1").active, Some(false));

    let tooltip = engine.item_tooltip(&ItemRef { id: flask, slot: Some("Flask 1".into()) }).expect("tooltip");
    let heading: String = tooltip.comparisons[0].heading[0].iter().map(|r| r.text.as_str()).collect();
    assert_eq!(heading, "Activating this flask will give you:");

    edit(&mut engine, ItemEdit::Active { slot: "Flask 1".into(), active: true });
    edit(&mut engine, ItemEdit::Undo);
    assert_eq!(slot(&engine.items().unwrap(), "Flask 1").active, Some(false));
    edit(&mut engine, ItemEdit::Redo);
    assert_eq!(slot(&engine.items().expect("items"), "Flask 1").active, Some(true));
    let refused = engine.edit_items(&ItemEdit::Active { slot: "Flask 2".into(), active: true }).expect("edit");
    assert!(!refused.changed && refused.message.is_some(), "an empty slot has nothing to switch on");

    edit(&mut engine, ItemEdit::WeaponSet { set: 2 });
    let items = engine.items().expect("items");
    assert_eq!(items.weapon_set, 2);
    let names: Vec<&str> = items.slots.iter().map(|s| s.name.as_str()).collect();
    assert!(names.contains(&"Weapon 1 Swap") && !names.contains(&"Weapon 1"), "{names:?}");
    assert_eq!(slot(&items, "Weapon 1 Swap").place, "Weapon 1");
    assert!(engine.edit_items(&ItemEdit::WeaponSet { set: 3 }).is_err(), "no third set without the passive");
}

#[test]
fn trade_filters_follow_the_selected_build() {
    use wraeforge_core::TradePreset::{Budget, Comparable, Exact, Similar};
    use base64::{engine::general_purpose::URL_SAFE, Engine as _};

    fn query(trade: &wraeforge_core::TradeSearch) -> serde_json::Value {
        let bytes = URL_SAFE.decode(trade.url.rsplit('/').next().unwrap()).unwrap();
        serde_json::from_reader(flate2::read::GzDecoder::new(bytes.as_slice())).unwrap()
    }

    let mut engine = Engine::new(&EngineConfig::default()).unwrap();
    let standalone = engine.price_check(RING, "Test League", 1, Comparable, &[]).unwrap();
    engine.new_build().unwrap();
    let before = engine.snapshot_xml().unwrap();
    let mut price = engine.price_check(RING, "Test League", 1, Comparable, &[]).unwrap();
    assert_eq!(query(&standalone), query(&price));
    assert!(price.item_name.contains("Golem Loop"), "{}", price.item_name);
    let comparable = query(&price);
    assert_eq!(comparable["type"], "Ruby Ring");
    assert_eq!(comparable["filters"]["type_filters"]["filters"]["category"]["option"], "accessory.ring");
    assert_eq!(comparable["stats"][0]["type"], "and");
    let roll = price.filters.iter_mut().find(|f| f.label.contains("maximum Life")).unwrap();
    assert_eq!(roll.min.as_deref(), Some("34"));
    assert_eq!(roll.max.as_deref(), Some("46"));
    roll.checked = false;
    let adjusted = engine.price_check(RING, "Test League", 1, Comparable, &price.filters).unwrap();
    assert_ne!(query(&adjusted), comparable);
    assert!(engine.price_check("Unrelated text", "Test League", 1, Exact, &[]).is_err());
    assert_eq!(before, engine.snapshot_xml().unwrap());
    edit(&mut engine, ItemEdit::Paste { text: RING.into() });
    let mut trade = engine.trade_search(false, "Ring 1", "Test League", 1, Some(Exact), &[]).unwrap();
    let pasted = engine.price_check(RING, "Test League", 1, Exact, &[]).unwrap();
    assert_eq!(query(&trade), query(&pasted));
    assert!(trade.url.starts_with("https://www.pathofexile.com/trade2/search/poe2/Test%20League/"));
    let life = trade.filters.iter_mut().find(|f| f.label.contains("maximum Life")).unwrap();
    assert!(life.checked && life.enabled);
    assert_eq!(life.min.as_deref(), Some("40"));
    assert_eq!(life.max, life.min);
    life.checked = false;
    let relaxed = engine.trade_search(false, "Ring 1", "Test League", 1, Some(Exact), &trade.filters).unwrap();
    assert_ne!(query(&trade), query(&relaxed));
    assert_eq!(query(&trade)["type"], "Ruby Ring");

    let similar = engine.trade_search(false, "Ring 1", "Standard", 1, Some(Similar), &[]).unwrap();
    let similar_query = query(&similar);
    assert!(similar_query.get("type").is_none());
    assert_eq!(similar_query["stats"][0]["value"]["min"], 2);
    assert!(similar.filters.iter().any(|f| f.label.contains("maximum Life") && f.min.as_deref() == Some("30")));

    let mut budget = engine.trade_search(false, "Ring 1", "Standard", 1, Some(Budget), &[]).unwrap();
    let budget_query = query(&budget);
    assert_eq!(budget_query["stats"][0]["value"]["min"], 1);
    let price = "/filters/trade_filters/filters/price";
    assert_eq!(budget_query.pointer(price).unwrap(), &serde_json::json!({"option":"exalted","max":10}));
    let limit = budget.filters.iter().position(|f| f.id == "price").unwrap();
    let with_limit = |filters: &[wraeforge_core::TradeFilter]| engine.trade_search(false, "Ring 1", "Standard", 1, Some(Budget), filters);
    budget.filters[limit].max = Some("3".into());
    assert_eq!(query(&with_limit(&budget.filters).unwrap()).pointer(price).unwrap()["max"], 3);
    budget.filters[limit].max = Some("0".into());
    assert!(with_limit(&budget.filters).is_err());

    let code = engine.snapshot_xml().unwrap();
    edit(&mut engine, ItemEdit::Equip { slot: "Ring 1".into(), item: None });
    engine.compare("Items", wraeforge_core::CompareEdit::Import { code, name: "Other".into() }).unwrap();
    assert!(engine.trade_search(false, "Ring 1", "Standard", 1, None, &[]).is_err());
    let other = engine.trade_search(true, "Ring 1", "Standard", 1, None, &[]).unwrap();
    assert!(other.filters.iter().any(|f| f.label.contains("maximum Life") && f.checked));
}
