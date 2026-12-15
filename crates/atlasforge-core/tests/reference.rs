//! Reference tests against the real Path of Building app.
//!
//! When PoB saves a build, it stores its own calculated numbers in the file as
//! `<PlayerStat stat="..." value="..."/>`. Every `.xml` build in
//! `tests/reference/` (repository root) is loaded into our embedded engine and
//! must produce the same numbers. See tests/reference/README.md.

use std::collections::HashMap;
use std::path::PathBuf;

use atlasforge_core::{Engine, EngineConfig};

/// Relative difference we accept (rounding in the saved file).
const TOLERANCE: f64 = 1e-4;

fn close(a: f64, b: f64) -> bool {
    (a - b).abs() <= TOLERANCE * a.abs().max(b.abs()).max(1.0)
}

fn saved_player_stats(xml: &str) -> Vec<(String, f64)> {
    let doc = roxmltree::Document::parse(xml).expect("build file is valid XML");
    doc.descendants()
        .filter(|n| n.has_tag_name("PlayerStat"))
        .filter_map(|n| Some((n.attribute("stat")?.to_owned(), n.attribute("value")?.parse().ok()?)))
        .collect()
}

/// Every `.xml` build in `dir` as (name, contents). A missing folder has none.
fn builds_in(dir: &std::path::Path, prefix: &str) -> Vec<(String, String)> {
    std::fs::read_dir(dir)
        .map(|entries| {
            entries
                .filter_map(|e| e.ok().map(|e| e.path()))
                .filter(|p| p.extension().is_some_and(|ext| ext == "xml"))
                .map(|p| {
                    let name = format!("{prefix}{}", p.file_stem().unwrap().to_string_lossy());
                    (name, std::fs::read_to_string(&p).unwrap())
                })
                .collect()
        })
        .unwrap_or_default()
}

#[test]
fn matches_path_of_building() {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../tests/reference");
    // `local/` is git-ignored: personal builds that should be tested but not published.
    let mut builds = builds_in(&dir, "");
    builds.extend(builds_in(&dir.join("local"), "local/"));
    builds.sort();

    let mut engine = Engine::new(&EngineConfig::default()).expect("engine starts");

    // Smoke test: an empty character calculates and has life.
    engine.new_build().unwrap();
    let stats = engine.stats().unwrap();
    let life = stats.output.get("Life").copied().unwrap_or(0.0);
    assert!(stats.display.iter().any(|stat| stat.details.is_empty()));
    assert!(life > 0.0, "a new level-1 build should have life, got {life}");

    let empty = engine.calculations().unwrap();
    assert!(empty.sections.iter().any(|section| section.id == "Life"));
    let mode = empty.controls.iter().find(|field| field.id == "mode").unwrap();
    assert_eq!(mode.options, ["Unbuffed", "Buffed", "In Combat", "Effective DPS"]);
    for i in 1..=4 {
        engine.edit_calcs("mode", &i.to_string()).unwrap();
        let data = engine.calculations().unwrap();
        assert_eq!(data.controls.iter().find(|field| field.id == "mode").unwrap().value, i.to_string());
    }
    assert!(engine.edit_calcs("mode", "5").is_err());

    let campaign = engine.configuration().unwrap();
    let epilogue = campaign.presets.into_iter().find(|p| p.name == "Epilogue complete").unwrap();
    engine.edit_configuration(&atlasforge_core::ConfigEdit::ApplyCampaign {
        values: epilogue.values, level: epilogue.level,
    }).unwrap();
    let stats = engine.stats().unwrap();
    assert!(stats.output["Life"] > life);
    let sidebar_life = stats.display.iter().find(|stat| stat.key == "Life").unwrap();
    assert!(sidebar_life.details.iter().flat_map(|detail| &detail.lines).any(|line| {
        line.iter().any(|run| run.color == "#ffffff" && run.text.contains(char::is_numeric))
            && line.iter().any(|run| run.color == "#b3b3b3")
    }));

    if builds.is_empty() {
        eprintln!("no reference builds in {} yet: only the smoke test ran", dir.display());
        return;
    }

    let mut failures = Vec::new();
    for (name, xml) in &builds {
        let expected = saved_player_stats(xml);
        engine.load_xml(xml, name).unwrap_or_else(|e| panic!("{name}: {e}"));
        let stats = engine.stats().unwrap();
        let data = engine.calculations().unwrap();
        let groups = data.controls.iter().find(|field| field.id == "mainSocketGroup").unwrap();
        if groups.options.len() > 1 {
            for i in 1..=groups.options.len() {
                engine.edit_calcs("mainSocketGroup", &i.to_string()).unwrap();
                let view = engine.calculations().unwrap();
                assert_eq!(view.controls.iter().find(|field| field.id == groups.id).unwrap().value, i.to_string());
                assert!(view.sections.iter().flat_map(|s| &s.parts).flat_map(|p| &p.rows)
                    .flat_map(|r| &r.cells).any(|c| !c.details.is_empty()));
            }
            assert_eq!(engine.stats().unwrap().output, stats.output, "Calcs changed {name}");
        }
        let items = engine.items().unwrap();
        for slot in &items.slots {
            if let Some(item) = &slot.item {
                let draft = atlasforge_core::ItemDraft { item: Some(item.id), ..Default::default() };
                let preview = engine.item_draft(&draft).unwrap_or_else(|e| panic!("{name} / {}: {e}", slot.label));
                assert_eq!(preview.rarity, item.rarity);
            }
        }
        assert_eq!(engine.stats().unwrap().output, stats.output, "preview changed {name}");
        let options = engine.export_options().unwrap();
        let plan = atlasforge_core::PlannerExport {
            guide: false, variant: None,
            link: String::new(), uniques: true, stages: vec![],
            name: name.clone(), author: "Test".into(), description: String::new(),
            generated: options.generated, tree: options.tree, skill: options.skill, item: options.item,
            path: engine.planner_path(name, options.tree).unwrap(), all: false,
        };
        let files = engine.planner_files(&plan).unwrap();
        assert_eq!(files.len(), 1);
        let data: serde_json::Value = serde_json::from_str(&files[0].contents).unwrap();
        assert_eq!(data["name"], *name);
        let code = engine.export_code(false).unwrap();
        engine.load_build_code(&code).unwrap();
        assert_eq!(engine.stats().unwrap().output, stats.output, "export changed {name}");
        let actual: HashMap<&str, f64> = stats
            .output
            .iter()
            .map(|(k, v)| (k.as_str(), *v))
            .chain(stats.display.iter().map(|s| (s.key.as_str(), s.value)))
            .collect();

        let mut compared = 0;
        for (stat, want) in &expected {
            let Some(&got) = actual.get(stat.as_str()) else { continue };
            compared += 1;
            if !close(got, *want) {
                failures.push(format!("{name}: {stat} is {got}, PoB saved {want}"));
            }
        }
        assert!(compared > 0, "{name}: no saved PlayerStat values could be compared");
        eprintln!("{name}: {compared}/{} saved stats compared", expected.len());
    }
    assert!(failures.is_empty(), "differences from Path of Building:\n{}", failures.join("\n"));
}
