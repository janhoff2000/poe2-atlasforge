//! The Skills tab: socket groups and gems are edited as PoB's controls edit them.

use atlasforge_core::{Corruption, Engine, EngineConfig, GemInfo, GemRef, GemTooltip, SkillEdit, Skills, TooltipLine};

fn edit(engine: &mut Engine, edit: SkillEdit) {
    let result = engine.edit_skills(&edit).expect("edit");
    assert!(result.changed, "{edit:?} changed nothing: {:?}", result.message);
}

fn user_groups(skills: &Skills) -> Vec<&atlasforge_core::SocketGroup> {
    skills.groups.iter().filter(|g| g.deletable).collect()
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
        .find(|g| g.support && !g.lineage && g.tags.contains("Melee"))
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
