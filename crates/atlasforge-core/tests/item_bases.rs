use atlasforge_core::{Engine, EngineConfig};

#[test]
fn item_bases_are_filtered_by_equipment_slot() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");

    let unrestricted = engine.item_bases(None).expect("all item bases");
    let weapon = engine.item_bases(Some("Weapon 1")).expect("weapon bases");
    let amulet = engine.item_bases(Some("Amulet")).expect("amulet bases");
    let ring = engine.item_bases(Some("Ring 2")).expect("ring bases");
    let weapon_swap = engine
        .item_bases(Some("Weapon 1 Swap"))
        .expect("weapon swap bases");

    let bow = String::from("Fanatic Bow");
    let necklace = String::from("Absent Amulet");
    assert!(unrestricted.contains(&bow) && unrestricted.contains(&necklace));
    assert!(weapon.contains(&bow) && !weapon.contains(&necklace));
    assert!(amulet.contains(&necklace) && !amulet.contains(&bow));
    assert!(!ring.contains(&necklace) && !ring.contains(&bow));
    for bases in [&weapon, &amulet, &ring, &weapon_swap] {
        assert!(!bases.is_empty());
        assert!(bases.iter().all(|base| unrestricted.contains(base)));
    }
    assert_eq!(weapon_swap, weapon);
    assert_eq!(
        ring,
        engine.item_bases(Some("Ring 1")).expect("first ring bases")
    );
    assert!(engine.item_bases(Some("Invalid Slot")).is_err());
}
