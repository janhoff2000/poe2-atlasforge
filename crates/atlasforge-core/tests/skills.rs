//! The Skills tab: socket groups and gems are edited as PoB's controls edit them.

use atlasforge_core::{Corruption, Engine, EngineConfig, GemInfo, GemRef, GemTooltip, ItemEdit, SkillEdit, Skills, Spirit, TooltipLine};

fn edit(engine: &mut Engine, edit: SkillEdit) {
    let result = engine.edit_skills(&edit).expect("edit");
    assert!(result.changed, "{edit:?} changed nothing: {:?}", result.message);
}

fn user_groups(skills: &Skills) -> Vec<&atlasforge_core::SocketGroup> {
    skills.groups.iter().filter(|g| g.deletable).collect()
}

#[test]
fn gem_slot_warning_uses_resolved_grants_and_tracks_edits() {
    let mut engine = Engine::new(&EngineConfig::default()).unwrap();
    engine.new_build().unwrap();
    let layout = engine.tree_layout().unwrap();
    let class = layout.classes.iter().find(|class| class.name == "Duelist").unwrap();
    engine.create_build("Granted skills", class.id, Some("Master at Arms")).unwrap();
    let node = layout.nodes.iter().find(|n| n.name == "Formative Years").unwrap();
    let choice = engine.node_choices(node.id).unwrap()[0].index;
    assert!(engine.toggle_node(node.id, Some(choice)).unwrap().changed);
    let gem = engine.gem_list().unwrap().into_iter().find(|g| g.name == "Fireball" && !g.legacy).unwrap();
    let add = |engine: &mut Engine| edit(engine, SkillEdit::NewGroupWithGem { gem_id: gem.id.clone() });
    let warnings = |engine: &mut Engine| engine.tree_allocation().unwrap().points.unwrap().warnings
        .into_iter().filter(|line| line.contains("too many gem groups")).collect::<Vec<_>>();
    for _ in 0..9 {
        add(&mut engine);
    }
    let saved = engine.snapshot_xml().unwrap();
    assert!(saved.contains("source=\"Tree:"));
    engine.load_xml(&saved, "Granted skills").unwrap();
    assert_eq!(user_groups(&engine.skills().unwrap()).len(), 9);
    assert!(warnings(&mut engine).is_empty());
    add(&mut engine);
    let excess = warnings(&mut engine);
    assert_eq!(excess.len(), 1);
    assert!(excess[0].contains("You have 10 "));
    engine.load_xml(&engine.snapshot_xml().unwrap(), "Over limit").unwrap();
    assert_eq!(warnings(&mut engine), excess);
    let group = engine.skills().unwrap().groups.iter().position(|g| g.deletable).unwrap() as u32;
    edit(&mut engine, SkillEdit::Group { group, enabled: Some(false), full_dps: None, label: None });
    assert!(warnings(&mut engine).is_empty());
}

#[test]
fn gem_catalog_exposes_pob_cutting_data() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let icons = engine.skills().expect("skills").weapon_icons;
    for family in ["Bow", "Crossbow", "Dagger", "Mace", "Quarterstaff", "Shield", "Spear", "Sword", "Talisman", "Unarmed"] {
        assert!(icons[family].starts_with("gem-icons_"), "{family}");
    }
    let gems = engine.gem_list().expect("gem list");
    let find = |name| gems.iter().find(|gem| gem.name == name && gem.tier.is_some()).unwrap_or_else(|| panic!("{name} has a cutting tier"));

    let leap_slam = find("Leap Slam");
    assert_eq!(leap_slam.tier, Some(7));
    assert_eq!(leap_slam.gem_type.as_deref(), Some("Attack"));
    assert_eq!(leap_slam.weapons, ["One Hand Mace", "Two Hand Mace"]);
    assert!(!leap_slam.persistent && !leap_slam.reserves_spirit);

    let arctic_armour = find("Arctic Armour");
    assert_eq!(arctic_armour.tier, Some(4));
    assert!(arctic_armour.weapons.is_empty());
    assert!(arctic_armour.persistent && arctic_armour.reserves_spirit);

    assert!(gems.iter().any(|gem| gem.tier.is_none()));
}

#[test]
fn spirit_tracks_equipment_and_active_reservations() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let spirit = |engine: &mut Engine| engine.skills().expect("skills").spirit;
    let rewards = engine.configuration().unwrap().presets.into_iter().find(|p| p.name == "Epilogue complete").unwrap();
    engine.edit_configuration(&atlasforge_core::ConfigEdit::ApplyCampaign {
        values: rewards.values, level: rewards.level,
    }).unwrap();
    assert_eq!(spirit(&mut engine), Spirit { total: 100.0, reserved: 0.0, remaining: 100.0 });

    let gems = engine.gem_list().expect("gem list");
    let add_skill = |engine: &mut Engine, name: &str| {
        let gem = gems.iter().find(|gem| gem.name == name).unwrap_or_else(|| panic!("{name} is offered"));
        edit(engine, SkillEdit::NewGroup);
        let group = engine.skills().expect("skills").groups.len() as u32 - 1;
        edit(engine, SkillEdit::AddGem { group, gem_id: gem.id.clone() });
        group
    };
    add_skill(&mut engine, "Arctic Armour");
    assert_eq!(spirit(&mut engine), Spirit { total: 100.0, reserved: 30.0, remaining: 70.0 });
    let group = add_skill(&mut engine, "Cast on Critical");
    assert_eq!(spirit(&mut engine), Spirit { total: 100.0, reserved: 130.0, remaining: -30.0 });

    let amulet = "Item Class: Amulets\nRarity: Rare\nSpirit Knot\nAmber Amulet\n--------\n+40 to Spirit";
    assert!(engine.edit_items(&ItemEdit::Paste { text: amulet.into() }).expect("paste amulet").changed);
    let reserved = spirit(&mut engine);
    assert_eq!(reserved, Spirit { total: 140.0, reserved: 130.0, remaining: 10.0 });

    edit(&mut engine, SkillEdit::Group { group, enabled: Some(false), full_dps: None, label: None });
    assert_eq!(spirit(&mut engine), Spirit { total: 140.0, reserved: 30.0, remaining: 110.0 });
    edit(&mut engine, SkillEdit::Undo);
    assert_eq!(spirit(&mut engine), reserved);
}

#[test]
fn editing_skills_works_as_in_pob() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");

    let gems = engine.gem_list().expect("gem list");
    assert!(gems.len() > 200, "PoB offers hundreds of gems, got {}", gems.len());
    assert!(gems.iter().any(|g| g.support) && gems.iter().any(|g| !g.support));
    assert!(gems.windows(2).all(|w| w[0].name <= w[1].name), "sorted by name");
    let find = |name: &str| -> &GemInfo { gems.iter().find(|g| g.name == name).unwrap_or_else(|| panic!("{name} is offered")) };
    let skill = find("Spark");
    assert!(!skill.support && skill.color.is_some() && skill.max_level >= 20);
    let icon = skill.icon.as_deref().expect("Spark has art");
    assert!(icon.starts_with("gem-icons_") && icon.rsplit('/').next().unwrap().parse::<u32>().unwrap() >= 1, "{icon}");
    assert!(gems.iter().filter(|g| !g.support).filter(|g| g.icon.is_some()).count() > 100, "most skills have art");
    let support = gems
        .iter()
        .find(|g| g.support && g.tier.is_some() && g.tags.contains("Melee"))
        .expect("a melee support");

    let start = engine.skills().expect("skills");
    assert!(user_groups(&start).is_empty(), "a new build has no gems");
    assert!(!start.can_undo && !start.can_redo, "and no history");

    edit(&mut engine, SkillEdit::NewGroup);
    let skills = engine.skills().expect("skills");
    let group = skills.groups.len() as u32 - 1;
    assert!(skills.groups[group as usize].gems.is_empty() && skills.groups[group as usize].enabled);
    assert!(skills.can_undo);

    edit(&mut engine, SkillEdit::AddGem { group, gem_id: skill.id.clone() });
    edit(&mut engine, SkillEdit::AddGem { group, gem_id: support.id.clone() });
    edit(&mut engine, SkillEdit::SetMain { group, skill: None });
    let skills = engine.skills().expect("skills");
    let added = &skills.groups[group as usize];
    assert_eq!(skills.main_group, Some(group));
    assert_eq!(added.gems.len(), 2);
    assert_eq!(added.gems[0].name, "Spark");
    assert_eq!(added.gems[0].icon, skill.icon);
    assert_eq!(added.gems[0].tier, skill.tier);
    assert_eq!(added.gems[1].tier, support.tier);
    assert_eq!(added.gems[0].game_id, skill.game_id);
    assert!(gems.iter().all(|g| g.game_id.as_deref().is_some_and(|id| id.starts_with("Metadata/Items/Gem"))));
    assert_eq!(added.gems[0].level, skill.max_level, "PoB's default level is the gem's maximum");
    assert!(!added.gems[0].support && added.gems[1].support);
    assert!(added.display_label.contains("Spark"), "PoB labels the group by its skill: {}", added.display_label);
    assert!(added.skills.iter().any(|s| s.name.contains("Spark") && s.gem == Some(0)));
    let stats = engine.stats().expect("stats");
    assert_eq!(stats.character.main_skill.as_deref(), Some("Spark"), "the stats are for the main skill");
    let damage = |engine: &mut Engine| engine.stats().expect("stats").output.get("AverageDamage").copied().unwrap_or(0.0);
    let full = damage(&mut engine);
    assert!(full > 0.0);

    edit(&mut engine, SkillEdit::Gem { group, gem: 0, level: Some(1), quality: Some(10), enabled: None, count: None, corruption: None });
    let low = damage(&mut engine);
    assert!(low < full, "a level 1 gem hits softer: {low} vs {full}");
    let gem = &engine.skills().expect("skills").groups[group as usize].gems[0];
    assert_eq!((gem.level, gem.quality), (1, 10));

    edit(&mut engine, SkillEdit::Undo);
    assert_eq!(damage(&mut engine), full, "undo restores the level and the numbers");
    edit(&mut engine, SkillEdit::Redo);
    assert_eq!(damage(&mut engine), low);
    edit(&mut engine, SkillEdit::Undo);

    edit(&mut engine, SkillEdit::Gem { group, gem: 1, level: None, quality: None, enabled: Some(false), count: None, corruption: None });
    assert!(!engine.skills().expect("skills").groups[group as usize].gems[1].enabled);
    edit(&mut engine, SkillEdit::RemoveGem { group, gem: 1 });
    assert_eq!(engine.skills().expect("skills").groups[group as usize].gems.len(), 1);

    edit(&mut engine, SkillEdit::Group { group, enabled: Some(false), full_dps: Some(true), label: Some("Clear".into()) });
    let changed = &engine.skills().expect("skills").groups[group as usize];
    assert!(!changed.enabled && changed.full_dps);
    assert_eq!((changed.label.as_str(), changed.display_label.as_str()), ("Clear", "Clear"));

    let fixed = engine.skills().expect("skills").groups.iter().position(|g| !g.deletable);
    if let Some(fixed) = fixed {
        let refused = engine.edit_skills(&SkillEdit::DeleteGroup { group: fixed as u32 }).expect("delete");
        assert!(!refused.changed && refused.message.is_some(), "an item's group stays");
    }

    edit(&mut engine, SkillEdit::DeleteGroup { group });
    assert!(user_groups(&engine.skills().expect("skills")).is_empty());
    edit(&mut engine, SkillEdit::Undo);
    let restored = engine.skills().expect("skills");
    assert_eq!(restored.groups[group as usize].label, "Clear", "undo brings a deleted group back");
}

fn inspect_group(engine: &mut Engine, group: u32) -> atlasforge_core::Calculations {
    let view = engine.calculations().unwrap();
    let selected = view.controls.iter().find(|field| field.id == "mainSocketGroup").unwrap();
    let value = (group + 1).to_string();
    if selected.value == value {
        view
    } else {
        engine.edit_calcs("mainSocketGroup", &value).unwrap();
        engine.calculations().unwrap()
    }
}

#[test]
fn calcs_can_inspect_minions() {
    let mut engine = Engine::new(&EngineConfig::default()).unwrap();
    engine.new_build().unwrap();
    let gem = engine.gem_list().unwrap().into_iter().find(|gem| gem.name == "Skeletal Sniper").unwrap();
    edit(&mut engine, SkillEdit::NewGroup);
    let group = engine.skills().unwrap().groups.len() as u32 - 1;
    edit(&mut engine, SkillEdit::AddGem { group, gem_id: gem.id });
    inspect_group(&mut engine, group);
    engine.edit_calcs("showMinion", "true").unwrap();
    let minion = engine.calculations().unwrap();
    assert!(minion.controls.iter().any(|field| field.id == "mainSkillMinionSkill"));
    assert!(minion.sections.iter().any(|section| section.id == "HitDamage"));
    engine.edit_calcs("showMinion", "false").unwrap();
    edit(&mut engine, SkillEdit::RemoveGem { group, gem: 0 });
    let spectre = engine.gem_list().unwrap().into_iter().find(|gem| gem.name == "Summon Spectre").unwrap();
    edit(&mut engine, SkillEdit::AddGem { group, gem_id: spectre.id });
    let view = inspect_group(&mut engine, group);
    let library = view.controls.iter().find(|field| field.id == "mainSkillMinionLibrary").unwrap();
    let choice = library.library.iter().find(|option| !option.selected && option.recommended).unwrap();
    engine.edit_calcs(&library.id, &choice.id).unwrap();
    let updated = engine.calculations().unwrap();
    assert!(updated.controls.iter().any(|field| field.library.iter().any(|entry| entry.id == choice.id && entry.selected)));
}

#[test]
fn choosing_a_skills_stat_set_changes_the_stats_as_in_pob() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let gems = engine.gem_list().expect("gem list");
    let find = |name: &str| gems.iter().find(|g| g.name == name).unwrap_or_else(|| panic!("{name} is offered")).id.clone();

    edit(&mut engine, SkillEdit::NewGroup);
    let group = engine.skills().expect("skills").groups.len() as u32 - 1;
    edit(&mut engine, SkillEdit::AddGem { group, gem_id: find("Herald of Ash") });
    assert!(engine.skills().expect("skills").groups[group as usize].takes_supports, "a group of your own takes supports");
    let herald = &engine.skills().expect("skills").groups[group as usize].skills[0];
    assert_eq!(herald.stat_sets, ["Buff", "Explosion"], "the parts the game shows when you hold Alt");
    assert_eq!((herald.gem, herald.stat_set), (Some(0), 0));
    edit(&mut engine, SkillEdit::RemoveGem { group, gem: 0 });

    edit(&mut engine, SkillEdit::AddGem { group, gem_id: find("Frostbolt") });
    edit(&mut engine, SkillEdit::SetMain { group, skill: None });
    let skill = |engine: &mut Engine| engine.skills().expect("skills").groups[group as usize].skills[0].clone();
    assert!(skill(&mut engine).stat_sets.len() > 1, "Frostbolt has more than one part");
    let damage = |engine: &mut Engine| engine.stats().expect("stats").output.get("AverageDamage").copied().unwrap_or(0.0);
    let first = damage(&mut engine);
    assert!(first > 0.0);
    inspect_group(&mut engine, group);
    engine.edit_calcs("statSet", "2").unwrap();
    let variant = engine.calculations().unwrap();
    assert!(variant.controls.iter().any(|field| field.id == "statSet" && field.value == "2"));
    assert_eq!(damage(&mut engine), first);

    edit(&mut engine, SkillEdit::StatSet { group, skill: 0, index: 1 });
    assert_eq!(skill(&mut engine).stat_set, 1);
    let second = damage(&mut engine);
    assert!(second > 0.0 && second != first, "the stats are for the other part now: {first} vs {second}");

    edit(&mut engine, SkillEdit::Undo);
    assert_eq!(skill(&mut engine).stat_set, 0);
    assert_eq!(damage(&mut engine), first, "undo goes back to the first part");

    let gem = |engine: &mut Engine| engine.skills().expect("skills").groups[group as usize].gems[0].clone();
    let frostbolt = gem(&mut engine);
    assert!(frostbolt.has_count && frostbolt.corruptible, "PoB offers Count and Corrupt for skill gems");
    assert_eq!((frostbolt.count, frostbolt.corruption), (1, Corruption::NotCorrupted));
    edit(&mut engine, SkillEdit::Group { group, enabled: None, full_dps: Some(true), label: None });
    let full_dps = |engine: &mut Engine| engine.stats().expect("stats").output.get("FullDPS").copied().unwrap_or(0.0);
    let single = full_dps(&mut engine);
    assert!(single > 0.0, "Full DPS counts the ticked skill");
    let change = |count, corruption| SkillEdit::Gem { group, gem: 0, level: None, quality: None, enabled: None, count, corruption };
    edit(&mut engine, change(Some(2), None));
    assert_eq!(gem(&mut engine).count, 2);
    assert!((full_dps(&mut engine) - 2.0 * single).abs() < 1e-6 * single, "a count of 2 doubles its share of Full DPS");
    edit(&mut engine, change(Some(1), Some(Corruption::PlusOneLevel)));
    assert_eq!(gem(&mut engine).corruption, Corruption::PlusOneLevel);
    assert!(damage(&mut engine) > first, "+1 to gem level hits harder");
}

#[test]
fn weapon_sets_and_disabled_skills_are_as_in_pob() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let gems = engine.gem_list().expect("gem list");
    let id = |name: &str| gems.iter().find(|g| g.name == name).unwrap_or_else(|| panic!("{name} is offered")).id.clone();

    edit(&mut engine, SkillEdit::NewGroup);
    let group = engine.skills().expect("skills").groups.len() as u32 - 1;
    edit(&mut engine, SkillEdit::AddGem { group, gem_id: id("Frostbolt") });
    let sets = |engine: &mut Engine| -> Vec<(bool, bool)> {
        engine.skills().expect("skills").groups[group as usize].weapon_sets.iter().map(|s| (s.enabled, s.usable)).collect()
    };
    assert_eq!(sets(&mut engine), [(true, true), (true, true)], "a new build has two weapon sets, and a spell works in both");

    edit(&mut engine, SkillEdit::WeaponSet { group, set: 1, enabled: false });
    assert_eq!(sets(&mut engine), [(true, true), (false, true)]);
    let last = engine.edit_skills(&SkillEdit::WeaponSet { group, set: 0, enabled: false }).expect("edit");
    assert!(!last.changed && last.message.is_some(), "PoB keeps a skill in at least one weapon set");
    edit(&mut engine, SkillEdit::Undo);
    assert_eq!(sets(&mut engine), [(true, true), (true, true)], "undo puts it back in set 2");

    edit(&mut engine, SkillEdit::NewGroup);
    let shield = group + 1;
    edit(&mut engine, SkillEdit::AddGem { group: shield, gem_id: id("Shield Charge") });
    edit(&mut engine, SkillEdit::SetMain { group: shield, skill: None });
    let skills = engine.skills().expect("skills");
    let reason = Some("This skill requires a Shield");
    assert_eq!(skills.groups[shield as usize].skills[0].disabled.as_deref(), reason);
    assert!(skills.groups[shield as usize].weapon_sets.iter().all(|s| !s.usable), "no set has a shield");
    assert_eq!(engine.stats().expect("stats").character.main_skill_disabled.as_deref(), reason);
    assert!(skills.groups[group as usize].skills[0].disabled.is_none(), "Frostbolt still works");
    assert!(skills.groups[group as usize].weapon_sets.iter().all(|set| set.disabled_reason.is_none()));
    assert!(skills.groups[shield as usize].weapon_sets.iter().all(|set| set.disabled_reason.as_deref().is_some_and(|text| text.contains("Shield"))));

    edit(&mut engine, SkillEdit::NewGroupWithGem { gem_id: id("Cyclone") });
    let skills = engine.skills().expect("skills");
    let cyclone = &skills.groups[(shield + 1) as usize];
    for set in &cyclone.weapon_sets {
        assert!(!set.usable);
        assert!(set.disabled_reason.as_deref().is_some_and(|text| text.contains("Dual Swords or Two Hand Sword")), "{set:?}");
    }

    edit(&mut engine, SkillEdit::NewGroupWithGem { gem_id: id("Ancestral Warrior Totem") });
    edit(&mut engine, SkillEdit::SetMain { group: shield + 2, skill: None });
    let skills = engine.skills().expect("skills");
    let totem = &skills.groups[(shield + 2) as usize];
    let requirement = Some("Ancestral Warrior Totem requires One Hand Mace or Two Hand Mace.");
    assert!(totem.enabled);
    assert_eq!(totem.skills[0].disabled.as_deref(), requirement);
    assert_eq!(engine.stats().expect("stats").character.main_skill_disabled.as_deref(), requirement);
    assert!(totem.weapon_sets.iter().all(|set| !set.usable && set.disabled_reason.as_deref() == requirement));
}

#[test]
fn gem_options_and_ranking_work_as_in_pob() {
    use atlasforge_core::{DefaultGemLevel, SupportFilter};
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let gems = engine.gem_list().expect("gem list");
    let id = |name: &str| gems.iter().find(|g| g.name == name).unwrap_or_else(|| panic!("{name} is offered")).id.clone();

    let options = engine.gem_options().expect("options");
    assert!(options.sort_by_dps && options.default_level == DefaultGemLevel::NormalMaximum && options.show_supports == SupportFilter::All);
    let mut changed = options.clone();
    changed.default_quality = 40;
    changed.default_level = DefaultGemLevel::CorruptedMaximum;
    changed.sort_field = "AverageDamage".into();
    let kept = engine.set_gem_options(&changed).expect("set options");
    assert_eq!(kept.default_quality, 23, "PoB caps the default quality at 23");
    assert_eq!(engine.gem_options().expect("options"), kept);

    edit(&mut engine, SkillEdit::NewGroup);
    let group = engine.skills().expect("skills").groups.len() as u32 - 1;
    edit(&mut engine, SkillEdit::AddGem { group, gem_id: id("Frostbolt") });
    let frostbolt = engine.skills().expect("skills").groups[group as usize].gems[0].clone();
    assert_eq!(frostbolt.quality, 23, "new gems get the default quality");
    assert_eq!(frostbolt.corruption, Corruption::PlusOneLevel, "Corrupted Maximum corrupts new gems for +1");
    edit(&mut engine, SkillEdit::SetMain { group, skill: None });

    let ranking = engine.rank_gems(group, true).expect("ranking");
    assert_eq!(ranking.field, "AverageDamage");
    assert!(ranking.base > 0.0);
    let fitting: Vec<_> = ranking.gems.iter().filter(|g| g.can_support).collect();
    assert!(fitting.len() > 20, "many supports fit Frostbolt, got {}", fitting.len());
    assert!(fitting.iter().all(|g| g.value.is_some()), "every fitting support is calculated");
    assert!(fitting.iter().any(|g| g.value.unwrap() > ranking.base), "some support raises its damage");
    assert!(ranking.gems.iter().filter(|g| !g.can_support).all(|g| g.value.is_none()), "the rest aren't");
    assert_eq!(engine.skills().expect("skills").groups[group as usize].gems.len(), 1, "ranking leaves the group as it was");
}

#[test]
fn new_skill_group_previews_and_adds_one_gem_with_one_undo() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let gem_id = engine.gem_list().expect("gem list").into_iter()
        .find(|gem| gem.name == "Herald of Ice").expect("Herald of Ice is offered").id;
    let group_count = engine.skills().expect("skills").groups.len();

    let ranking = engine.rank_gems(None, false).expect("prospective ranking");
    let herald = ranking.gems.iter().find(|gem| gem.id == gem_id).expect("ranked Herald of Ice");
    assert!(herald.value.is_some());
    let tooltip = engine.gem_tooltip(&GemRef::InNewGroup { new_group: gem_id.clone() }).expect("prospective tooltip");
    assert!(tooltip.changes.is_some());
    assert_eq!(engine.skills().expect("skills").groups.len(), group_count);

    assert!(engine.edit_skills(&SkillEdit::NewGroupWithGem { gem_id: "missing gem".into() }).is_err());
    assert_eq!(engine.skills().expect("skills").groups.len(), group_count);
    edit(&mut engine, SkillEdit::NewGroupWithGem { gem_id });
    let skills = engine.skills().expect("skills");
    assert_eq!(skills.groups.len(), group_count + 1);
    assert_eq!(skills.groups[group_count].gems.len(), 1);
    edit(&mut engine, SkillEdit::Undo);
    assert_eq!(engine.skills().expect("skills").groups.len(), group_count);
    edit(&mut engine, SkillEdit::Redo);
    assert_eq!(engine.skills().expect("skills").groups[group_count].gems.len(), 1);
}

#[test]
fn gem_tooltips_are_pobs() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let gems = engine.gem_list().expect("gem list");
    let id = |name: &str| gems.iter().find(|g| g.name == name).unwrap_or_else(|| panic!("{name} is offered")).id.clone();
    let text = |tooltip: &GemTooltip| -> Vec<String> {
        tooltip
            .lines
            .iter()
            .filter_map(|line| match line {
                TooltipLine::Text { runs, .. } => Some(runs.iter().map(|run| run.text.as_str()).collect()),
                TooltipLine::Blank { .. } | TooltipLine::Separator { .. } => None,
            })
            .collect()
    };

    edit(&mut engine, SkillEdit::NewGroup);
    let group = engine.skills().expect("skills").groups.len() as u32 - 1;
    edit(&mut engine, SkillEdit::AddGem { group, gem_id: id("Frostbolt") });
    let frostbolt = engine.gem_tooltip(&GemRef::InGroup { group, gem: 0 }).expect("tooltip");
    let lines = text(&frostbolt);
    assert_eq!(lines[0], "Frostbolt", "{lines:?}");
    assert!(lines.iter().any(|l| l.starts_with("Cast Time:")), "{lines:?}");
    assert!(lines.iter().any(|l| l.starts_with("Requires: Level")), "{lines:?}");
    assert!(frostbolt.icon.is_some() && frostbolt.background.as_ref().is_some_and(|b| b.art.starts_with("gem-backgrounds_")));
    assert!(
        frostbolt.lines.iter().any(|line| matches!(line, TooltipLine::Text { striped: true, .. })),
        "every other stat line is striped"
    );
    let colours: std::collections::HashSet<&str> = frostbolt
        .lines
        .iter()
        .flat_map(|line| match line {
            TooltipLine::Text { runs, .. } => runs.iter().map(|run| run.color.as_str()).collect(),
            TooltipLine::Blank { .. } | TooltipLine::Separator { .. } => vec![],
        })
        .collect();
    assert!(colours.contains("#74cabf") && colours.contains("#8888ff"), "PoB's GEM and MAGIC colours: {colours:?}");
    assert!(lines.iter().all(|l| !l.contains('^')), "colour codes are taken out: {lines:?}");

    assert!(frostbolt.changes.is_none(), "a gem in a group has no comparison");
    let support = engine.gem_tooltip(&GemRef::ById { id: id("Brutality I"), group: None }).expect("picker tooltip");
    let lines = text(&support);
    assert_eq!(lines[0], "Brutality I", "{lines:?}");
    assert!(support.changes.is_none());
    edit(&mut engine, SkillEdit::SetMain { group, skill: None });
    let before = engine.skills().expect("skills").groups[group as usize].gems.len();
    let compared = engine
        .gem_tooltip(&GemRef::ById { id: id("Brutality I"), group: Some(group) })
        .expect("picker tooltip with comparison");
    let changes = compared.changes.expect("a comparison");
    assert!(!changes.is_empty(), "Brutality changes Frostbolt's damage");
    assert_eq!(engine.skills().expect("skills").groups[group as usize].gems.len(), before, "comparing leaves the group as it was");
    assert!(lines.iter().any(|l| l.starts_with("Cost Multiplier:") || l.contains("Damage")), "{lines:?}");
    assert!(engine.gem_tooltip(&GemRef::InGroup { group, gem: 5 }).is_err());
}
