//! The passive tree layout the UI draws: everything it references must exist, or the tree
//! canvas would draw links to nowhere or miss artwork.

use std::collections::HashSet;

use atlasforge_core::{default_engine_dir, Engine, EngineConfig};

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
        for state in ["Normal", "Active"] {
            assert_eq!(connector.quads[state].len(), 8);
            assert!(
                layout.images.contains_key(&format!("{}{state}", connector.art)),
                "no {state} texture for {}",
                connector.art
            );
        }
        let quad = &connector.quads["Normal"];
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
fn previewing_a_node_gives_its_path_and_stat_changes() {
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
    assert!(
        !preview.node_changes.is_empty() || !preview.path_changes.is_empty(),
        "{} and its path change the build's stats",
        keystone.name
    );
    for change in preview.node_changes.iter().chain(&preview.path_changes) {
        assert!(change.change.starts_with(['+', '-']), "{} is formatted as a change: {}", change.label, change.change);
    }
}
