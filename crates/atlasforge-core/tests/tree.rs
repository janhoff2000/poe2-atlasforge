//! The passive tree layout the UI draws: everything it references must exist, or the tree
//! canvas would draw links to nowhere or miss artwork.

use std::collections::HashSet;

use atlasforge_core::{default_engine_dir, Attribute, Engine, EngineConfig, LineState, TooltipLine};

#[test]
fn create_build_uses_the_selected_class_and_optional_ascendancy() {
    let mut engine = Engine::new(&EngineConfig::default()).unwrap();
    engine.new_build().unwrap();
    let layout = engine.tree_layout().unwrap();
    for class in &layout.classes {
        let choices = class.ascendancies.iter().map(|art| Some(art.id.as_str())).chain([None]);
        for choice in choices {
            engine.create_build("First steps", class.id, choice).unwrap();
            let character = engine.stats().unwrap().character;
            assert_eq!(character.level, Some(1));
            assert_eq!(character.class_name.as_ref(), Some(&class.name));
            assert_eq!(character.ascendancy.as_deref(), choice);
            let allocation = engine.tree_allocation().unwrap();
            assert_eq!(allocation.class_id, class.id);
            assert_eq!(allocation.ascendancy.as_deref(), choice);
        }
    }
    let current = engine.tree_allocation().unwrap();
    assert!(engine.create_build("Invalid", layout.classes[0].id, Some("Unknown")).is_err());
    assert_eq!(engine.tree_allocation().unwrap().class_id, current.class_id);
}

#[test]
fn ascendancies_are_bound_to_the_build_class() {
    let mut engine = Engine::new(&EngineConfig::default()).unwrap();
    engine.new_build().unwrap();
    let layout = engine.tree_layout().unwrap();
    let huntress = layout.classes.iter().find(|c| c.name == "Huntress").unwrap();
    engine.create_build("Huntress", huntress.id, None).unwrap();
    let node = |name: &str| {
        layout.nodes.iter().find(|n| n.ascendancy.as_deref() == Some(name) && n.kind == "Normal").unwrap().id
    };
    let foreign = node("Master at Arms");
    engine.node_preview(foreign).unwrap();
    let refused = engine.toggle_node(foreign, None).unwrap();
    assert!(!refused.changed);
    assert!(refused.message.unwrap().contains("Huntress"));
    assert!(engine.change_class(huntress.id, Some("Master at Arms")).is_err());
    let unchanged = engine.tree_allocation().unwrap();
    assert_eq!(unchanged.class_id, huntress.id);
    assert_eq!(unchanged.ascendancy, None);
    assert!(!unchanged.can_undo);

    let amazon = node("Amazon");
    assert!(engine.toggle_node(amazon, None).unwrap().changed);
    assert_eq!(engine.stats().unwrap().character.ascendancy.as_deref(), Some("Amazon"));
    assert!(!engine.toggle_node(foreign, None).unwrap().changed);
    assert!(!engine.toggle_node(node("Ritualist"), None).unwrap().changed);
    assert!(!engine.change_class(huntress.id, Some("Amazon")).unwrap());
    assert!(engine.change_class(huntress.id, Some("Ritualist")).unwrap());
    let switched = engine.tree_allocation().unwrap();
    assert_eq!(switched.class_id, huntress.id);
    assert_eq!(switched.ascendancy.as_deref(), Some("Ritualist"));
    assert!(!switched.nodes.iter().any(|n| n.id == amazon));
    assert!(engine.undo_tree().unwrap());
    assert!(engine.tree_allocation().unwrap().nodes.iter().any(|n| n.id == amazon));
    assert!(engine.change_class(huntress.id, None).unwrap());
    assert_eq!(engine.tree_allocation().unwrap().ascendancy, None);
    assert!(engine.undo_tree().unwrap());
    let duelist = layout.classes.iter().find(|c| c.name == "Duelist").unwrap();
    assert!(engine.change_class(duelist.id, Some("Master at Arms")).unwrap());
    let changed = engine.tree_allocation().unwrap();
    assert_eq!(changed.class_id, duelist.id);
    assert_eq!(changed.ascendancy.as_deref(), Some("Master at Arms"));
    assert!(!changed.nodes.iter().any(|n| n.id == amazon));
    assert!(engine.undo_tree().unwrap());
    let restored = engine.tree_allocation().unwrap();
    assert_eq!(restored.class_id, huntress.id);
    assert_eq!(restored.ascendancy.as_deref(), Some("Amazon"));
    assert!(restored.nodes.iter().any(|n| n.id == amazon));
}

#[test]
fn layout_is_complete_and_allocation_fits_it() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");

    let layout = engine.tree_layout().expect("tree layout");
    let ids: HashSet<u32> = layout.nodes.iter().map(|n| n.id).collect();
    assert!(layout.nodes.len() > 1000, "only {} nodes", layout.nodes.len());
    assert_eq!(ids.len(), layout.nodes.len(), "node ids are unique");

    let tree_data = default_engine_dir().join("src/TreeData").join(&layout.version);
    for (name, sprite) in &layout.sprites {
        assert!(tree_data.join(&sprite.file).is_file(), "sheet of sprite {name} is missing");
        assert!(sprite.u1 > sprite.u0 && sprite.v1 > sprite.v0, "sprite {name} has no area");
    }
    for file in layout.images.values() {
        assert!(tree_data.join(file).is_file(), "image {file} is missing");
    }

    for node in &layout.nodes {
        let frames = node.frames.iter().flat_map(|f| [&f.unalloc, &f.path, &f.alloc]);
        for sprite in node.icon.iter().chain(node.effect.iter()).chain(frames) {
            assert!(layout.sprites.contains_key(sprite), "node {} uses unknown sprite {sprite}", node.id);
        }
    }
    for connector in &layout.connectors {
        assert!(
            ids.contains(&connector.a) && ids.contains(&connector.b),
            "connector {}-{} points outside the tree",
            connector.a,
            connector.b
        );
        assert_eq!(connector.uv.len(), 8);
        for state in [LineState::Normal, LineState::Active] {
            assert_eq!(connector.quads[&state].len(), 8);
            assert!(
                layout.images.contains_key(&format!("{}{state:?}", connector.art)),
                "no {state:?} texture for {}",
                connector.art
            );
        }
        let quad = &connector.quads[&LineState::Normal];
        let width = (quad[0] - quad[2]).hypot(quad[1] - quad[3]);
        assert!(width > 2.0, "connector {}-{} is laid out from placeholder image sizes", connector.a, connector.b);
    }

    let allocation = engine.tree_allocation().expect("allocation");
    assert_eq!(allocation.version, layout.version);
    assert!(layout.classes.iter().any(|c| c.id == allocation.class_id), "the build's class has artwork");
    assert!(!allocation.nodes.is_empty(), "a new build has its class start allocated");
    for node in &allocation.nodes {
        assert!(ids.contains(&node.id), "allocated node {} is not in the layout", node.id);
    }
}

#[test]
fn previewing_a_node_gives_its_path_and_pobs_tooltip() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let layout = engine.tree_layout().expect("tree layout");
    let ids: HashSet<u32> = layout.nodes.iter().map(|n| n.id).collect();
    let allocation = engine.tree_allocation().expect("allocation");

    let start = allocation.nodes[0].id;
    let removal = engine.node_preview(start).expect("preview of the class start");
    assert_eq!(removal.action, "remove");
    assert_eq!(removal.points, 0);

    let keystone = layout
        .nodes
        .iter()
        .find(|n| n.kind == "Keystone" && n.ascendancy.is_none())
        .expect("the tree has keystones");
    let preview = engine.node_preview(keystone.id).expect("preview of a keystone");
    assert_eq!(preview.action, "add");
    assert!(preview.points > 1, "a keystone is more than one point from the start");
    assert!(preview.highlight.contains(&keystone.id), "the path ends at the hovered node");
    assert!(preview.highlight.iter().all(|id| ids.contains(id)), "the path stays on the tree");

    let text = |line: &TooltipLine| match line {
        TooltipLine::Text { runs, .. } => runs.iter().map(|run| run.text.as_str()).collect::<String>(),
        TooltipLine::Blank { .. } | TooltipLine::Separator { .. } => String::new(),
    };
    let tooltip = &preview.tooltip;
    assert_eq!(tooltip.header, "KEYSTONE");
    assert_eq!(text(&tooltip.title), keystone.name);
    let lines: Vec<String> = tooltip.lines.iter().map(text).collect();
    assert!(lines.iter().any(|line| line.starts_with("Allocating this node")), "stat changes in {lines:?}");
    assert!(lines.iter().any(|line| line.ends_with("points to node")), "path length in {lines:?}");
    assert!(lines.iter().all(|line| !line.starts_with("Tip:")), "PoB's tips are left out: {lines:?}");
    assert!(!matches!(tooltip.lines.last(), Some(TooltipLine::Separator { .. })), "no separator at the end");
}

#[test]
fn clicking_nodes_allocates_and_removes_them_as_pob_does() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let layout = engine.tree_layout().expect("tree layout");
    let allocated = |engine: &mut Engine| -> HashSet<u32> {
        engine.tree_allocation().expect("allocation").nodes.iter().map(|n| n.id).collect()
    };

    let preview_of = |engine: &mut Engine, id: u32| engine.node_preview(id).expect("preview");
    let target = layout
        .nodes
        .iter()
        .filter(|n| n.kind == "Notable" && n.ascendancy.is_none())
        .find(|n| {
            let preview = preview_of(&mut engine, n.id);
            preview.action == "add" && preview.points > 2 && engine.node_choices(n.id).expect("choices").is_empty()
        })
        .expect("a notable a few points from the start");
    let path: HashSet<u32> = preview_of(&mut engine, target.id).highlight.into_iter().collect();
    let points = |engine: &mut Engine| engine.tree_allocation().expect("allocation").points.expect("points counter");
    let start = points(&mut engine);
    assert_eq!(start.passives.used, 0, "a new build has spent no points");
    assert!(start.passives.max >= 99, "levels alone give 99 points, got {}", start.passives.max);
    assert_eq!(start.ascendancy.max, 8);
    assert_eq!(start.required_level, Some(1));
    assert_eq!(start.progress.as_deref(), Some("Act 1"));
    let cost = preview_of(&mut engine, target.id).points as i32;

    let toggle = engine.toggle_node(target.id, None).expect("allocate");
    assert!(toggle.changed, "{} is allocated: {:?}", target.name, toggle.message);
    let after = allocated(&mut engine);
    assert!(after.contains(&target.id));
    assert_eq!(points(&mut engine).passives.used, cost, "the counter counts the path");
    let clicked = format!("{:?}", engine.stats().expect("stats"));
    engine.recalculate().expect("recalculate");
    assert_eq!(clicked, format!("{:?}", engine.stats().expect("stats")), "stats are settled at the new level");
    assert!(path.iter().all(|id| after.contains(id)), "its path is allocated with it");

    let toggle = engine.toggle_node(target.id, None).expect("remove");
    assert!(toggle.changed);
    assert!(!allocated(&mut engine).contains(&target.id));

    let attribute = layout
        .nodes
        .iter()
        .find(|n| {
            !engine.node_choices(n.id).expect("choices").is_empty()
                && n.ascendancy.is_none()
                && preview_of(&mut engine, n.id).action == "add"
        })
        .expect("an attribute node");
    let asked = engine.toggle_node(attribute.id, None).expect("click attribute node");
    assert!(!asked.changed);
    let names: Vec<&str> = asked.choices.iter().map(|c| c.name.as_str()).collect();
    assert!(names.contains(&"Strength"), "{} offers {names:?}", attribute.name);
    let picked = engine.toggle_node_with_attribute(attribute.id, Attribute::Strength).expect("allocate as Strength");
    assert!(picked.changed);
    let entry = engine
        .tree_allocation()
        .expect("allocation")
        .nodes
        .into_iter()
        .find(|n| n.id == attribute.id)
        .expect("attribute node allocated");
    let chosen = entry.chosen.expect("attribute node remembers its choice");
    assert!(chosen.stats.iter().any(|line| line.contains("Strength")), "chosen stats: {:?}", chosen.stats);

    engine.toggle_node(attribute.id, None).expect("remove attribute node");
    assert!(!allocated(&mut engine).contains(&attribute.id));
}

#[test]
fn searching_finds_the_nodes_pob_highlights() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let layout = engine.tree_layout().expect("tree layout");
    let ids: HashSet<u32> = layout.nodes.iter().map(|n| n.id).collect();

    assert!(engine.search_nodes("").expect("empty search").is_empty());
    assert!(engine.search_nodes("   ").expect("blank search").is_empty());

    let stun = engine.search_nodes("stun").expect("search stun");
    assert!(stun.len() > 20, "many nodes mention stun, found {}", stun.len());
    assert!(stun.iter().all(|id| ids.contains(id)), "matches are tree nodes");
    let mentions = |id: &u32, word: &str| {
        let node = layout.nodes.iter().find(|n| n.id == *id).expect("node in layout");
        node.name.to_lowercase().contains(word) || node.stats.iter().any(|line| line.to_lowercase().contains(word))
    };
    assert!(stun.iter().filter(|id| mentions(id, "stun")).count() * 2 > stun.len(), "most matches say stun");

    let both = engine.search_nodes("stun threshold").expect("two words");
    assert!(!both.is_empty() && both.len() < stun.len(), "every word must match");
    assert!(both.iter().all(|id| stun.contains(id)));

    let phrase = engine.search_nodes("\"stun threshold\"").expect("quoted phrase");
    assert!(phrase.len() <= both.len(), "a phrase matches only in that order");

    let keystones = engine.search_nodes("keystone").expect("node type");
    assert!(keystones.iter().all(|id| layout.nodes.iter().any(|n| n.id == *id)));
    assert!(!keystones.is_empty());
}

#[test]
fn resetting_and_undoing_the_tree_work_as_in_pob() {
    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");
    engine.new_build().expect("new build");
    let layout = engine.tree_layout().expect("tree layout");
    let start = engine.tree_allocation().expect("allocation");
    assert!(!start.can_undo && !start.can_redo, "a new build has no history");
    assert!(!engine.reset_tree().expect("reset"), "an empty tree has nothing to reset");
    assert!(!engine.undo_tree().expect("undo"), "nothing to undo yet");

    let target = layout
        .nodes
        .iter()
        .filter(|n| n.kind == "Notable" && n.ascendancy.is_none())
        .find(|n| {
            let preview = engine.node_preview(n.id).expect("preview");
            preview.action == "add" && preview.points > 2 && engine.node_choices(n.id).expect("choices").is_empty()
        })
        .expect("a reachable notable");
    assert!(engine.toggle_node(target.id, None).expect("allocate").changed);
    let allocated = engine.tree_allocation().expect("allocation");
    let allocated_stats = format!("{:?}", engine.stats().expect("stats"));
    assert!(allocated.can_undo && !allocated.can_redo);
    let ids = |a: &atlasforge_core::TreeAllocation| {
        let mut ids: Vec<u32> = a.nodes.iter().map(|n| n.id).collect();
        ids.sort();
        ids
    };

    assert!(engine.reset_tree().expect("reset"));
    let reset = engine.tree_allocation().expect("allocation");
    assert_eq!(ids(&reset), ids(&start), "reset leaves only the class start");
    assert_eq!(reset.points.as_ref().expect("points").passives.used, 0);
    assert!(reset.can_undo);

    assert!(engine.undo_tree().expect("undo reset"));
    let restored = engine.tree_allocation().expect("allocation");
    assert_eq!(ids(&restored), ids(&allocated), "undo brings the tree back");
    assert_eq!(format!("{:?}", engine.stats().expect("stats")), allocated_stats, "and its stats");
    assert!(restored.can_redo);

    assert!(engine.undo_tree().expect("undo allocate"));
    assert_eq!(ids(&engine.tree_allocation().expect("allocation")), ids(&start));
    assert!(!engine.undo_tree().expect("nothing left"), "history starts at the loaded tree");

    assert!(engine.redo_tree().expect("redo allocate"));
    assert!(engine.redo_tree().expect("redo reset"));
    assert_eq!(ids(&engine.tree_allocation().expect("allocation")), ids(&start));
    assert!(!engine.redo_tree().expect("nothing left to redo"));

    assert!(engine.undo_tree().expect("undo reset again"));
    assert!(engine.toggle_node(target.id, None).expect("remove").changed);
    assert!(!engine.tree_allocation().expect("allocation").can_redo, "a new change clears redo, as in PoB");
}
