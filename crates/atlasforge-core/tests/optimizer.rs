use atlasforge_core::{
    ConfigEdit, Engine, EngineConfig, Goal, PointBudget, SearchRequest, SearchStrategy, SkillEdit,
};
use std::sync::{atomic::AtomicBool, Arc};

#[test]
fn optimization_previews_and_applies() {
    let mut e = Engine::new(&EngineConfig::default()).unwrap();
    e.new_build().unwrap();
    e.set_level(1).unwrap();
    let start = e.tree_allocation().unwrap().points.unwrap();
    assert_eq!(start.level_limit, 0);
    assert_eq!(start.set_limit, 0);
    for (level, tier) in [(1, 1), (15, 1), (16, 2), (32, 2), (33, 3), (44, 3), (45, 4), (54, 4), (55, 5)] {
        e.set_level(level).unwrap();
        assert_eq!(e.skills().unwrap().recommended_support_tier, tier);
    }
    e.set_level(90).unwrap();
    assert_eq!(e.tree_allocation().unwrap().points.unwrap().level_limit, 89);
    let preset = e.configuration().unwrap().presets.pop().unwrap();
    e.edit_configuration(&ConfigEdit::ApplyCampaign { values: preset.values, level: None }).unwrap();
    let endgame = e.tree_allocation().unwrap().points.unwrap();
    assert_eq!(endgame.level_limit as i32, endgame.passives.max - 10);
    assert_eq!(endgame.set_limit as i32, endgame.weapon_sets[0].max);
    let gem = e
        .gem_list()
        .unwrap()
        .into_iter()
        .find(|g| g.name == "Fireball" && !g.legacy)
        .unwrap();
    e.edit_skills(&SkillEdit::NewGroupWithGem { gem_id: gem.id })
        .unwrap();
    e.edit_skills(&SkillEdit::SetMain {
        group: 0,
        skill: None,
    })
    .unwrap();
    let initial = e.snapshot_xml().unwrap();
    let mut request = SearchRequest {
        strategy: None,
        locked_nodes: None,
        locked_branches: None,
        locked_supports: None,
        weapon_set: None,
        other_group: None,
        goals: vec![
            Goal {
                stat: "CombinedDPS".into(),
                weight: 1.0,
            },
            Goal {
                stat: "Life".into(),
                weight: 1.0,
            },
        ],
        points: 4,
        supports: 2,
        replace_supports: false,
        include_lineage: None,
        max_support_tier: None,
        time_ms: 3000,
        exhaustive: None,
        support_ids: None,
    };
    let catalog = e.gem_list().unwrap();
    let mut cuttable = request.clone();
    cuttable.points = 0;
    cuttable.supports = 1;
    e.set_level(50).unwrap();
    let candidates = |engine: &mut Engine, search: &SearchRequest| {
        engine.optimize(search, Default::default()).unwrap().candidates
    };
    let automatic = candidates(&mut e, &cuttable);
    cuttable.max_support_tier = Some(4);
    assert_eq!(automatic, candidates(&mut e, &cuttable));
    cuttable.max_support_tier = Some(3);
    assert!(candidates(&mut e, &cuttable) < automatic);
    cuttable.max_support_tier = Some(5);
    assert!(candidates(&mut e, &cuttable) > automatic);
    cuttable.support_ids = Some(catalog.iter().filter(|g| g.support && !g.lineage && g.tier.is_none())
        .map(|g| g.id.clone()).collect());
    assert_eq!(candidates(&mut e, &cuttable), 0);
    cuttable.max_support_tier = Some(6);
    assert!(e.optimize(&cuttable, Default::default()).is_err());
    e.set_level(90).unwrap();
    let mut lineage = request.clone();
    lineage.max_support_tier = Some(1);
    lineage.points = 0;
    lineage.supports = 1;
    lineage.support_ids = Some(catalog.into_iter()
        .filter(|gem| gem.lineage).map(|gem| gem.id).collect());
    assert_eq!(e.optimize(&lineage, Default::default()).unwrap().candidates, 0);
    lineage.include_lineage = Some(true);
    assert!(e.optimize(&lineage, Default::default()).unwrap().candidates > 0);
    let cancelled = e
        .optimize(&request, Arc::new(AtomicBool::new(true)))
        .unwrap();
    assert!(cancelled.cancelled);
    e.edit_configuration(&ConfigEdit::PointBudget {
        budget: PointBudget {
            passives: 6,
            per_weapon_set: 2,
        },
    })
    .unwrap();
    let manual = e.snapshot_xml().unwrap();
    e.load_xml(&manual, "Manual points").unwrap();
    let counts = e.tree_allocation().unwrap().points.unwrap();
    assert_eq!((counts.level_limit, counts.set_limit), (6, 2));
    let mut limited = request.clone();
    limited.supports = 0;
    limited.points = 100;
    limited.weapon_set = Some(1);
    let specialized = e.optimize(&limited, Default::default()).unwrap();
    assert_eq!(specialized.point_limit, 2);
    e.apply_optimization(specialized.search_id, 0).unwrap();
    let counts = e.tree_allocation().unwrap().points.unwrap();
    assert_eq!(counts.available, 6 - specialized.plans[0].point_cost);
    limited.weapon_set = None;
    assert_eq!(
        e.optimize(&limited, Default::default())
            .unwrap()
            .point_limit,
        counts.available
    );
    limited.strategy = Some(SearchStrategy::Rebuild);
    limited.other_group = Some(0);
    let joint = e.optimize(&limited, Default::default()).unwrap();
    assert_eq!(joint.point_limit, 6);
    e.apply_optimization(joint.search_id, 0).unwrap();
    let counts = e.tree_allocation().unwrap().points.unwrap();
    assert!(counts.passives.used <= 6 && counts.weapon_sets.iter().all(|set| set.used <= 2));
    limited.strategy = Some(SearchStrategy::Refine);
    let refined = e.optimize(&limited, Default::default()).unwrap();
    assert!(refined.point_limit <= 6);
    e.edit_configuration(&ConfigEdit::PointBudget {
        budget: PointBudget {
            passives: 0,
            per_weapon_set: 0,
        },
    })
    .unwrap();
    assert!(e.optimize(&request, Default::default()).is_err());
    e.edit_configuration(&ConfigEdit::AutomaticPoints).unwrap();
    assert_eq!(
        e.tree_allocation().unwrap().points.unwrap().level_limit,
        endgame.level_limit
    );
    assert!(!e.snapshot_xml().unwrap().contains("AtlasforgePointBudget"));
    e.load_xml(&initial, "Fireball").unwrap();
    let initial = e.snapshot_xml().unwrap();
    assert!(e
        .tree_allocation()
        .unwrap()
        .points
        .unwrap()
        .manual_budget
        .is_none());
    let result = e.optimize(&request, Default::default()).unwrap();
    eprintln!(
        "Fireball: {} candidates in {} ms",
        result.tested, result.elapsed_ms
    );
    assert!(
        e.snapshot_xml().unwrap() == initial,
        "search changed the build"
    );
    let best = &result.plans[0];
    assert!(best.nodes.len() <= 4 && best.gems.len() <= 2);
    e.apply_optimization(result.search_id, 0).unwrap();
    let after = e.stats().unwrap();
    for (i, key) in ["CombinedDPS", "Life"].iter().enumerate() {
        assert!(
            (after.output[*key] - best.values[i]).abs() < 0.01,
            "{key} {} vs {}",
            after.output[*key],
            best.values[i]
        );
    }
    request.points = 0;
    request.replace_supports = true;
    request.support_ids = Some(best.gems.iter().map(|g| g.id.clone()).collect());
    let small = e.optimize(&request, Default::default()).unwrap();
    assert!(small.exhaustive);
    let mut rebuild = request.clone();
    rebuild.strategy = Some(SearchStrategy::Rebuild);
    rebuild.locked_nodes = Some(vec![best.nodes[0].id]);
    rebuild.locked_supports = Some(vec![1]);
    let before = e.snapshot_xml().unwrap();
    let rebuilt = e.optimize(&rebuild, Default::default()).unwrap();
    assert!(e.snapshot_xml().unwrap() == before);
    assert!(rebuilt.point_limit > 40);
    assert!(rebuilt.point_limit < endgame.level_limit);
    for plan in &rebuilt.plans {
        assert!(plan.removed.iter().all(|g| g.index != 1));
        assert!(plan.gems.is_empty(), "all eligible supports are equipped");
    }
    let proposal = &rebuilt.plans[0];
    assert!(proposal.point_cost > 40 && proposal.point_cost <= rebuilt.point_limit);
    assert!(proposal.refunded.iter().all(|n| n.id != best.nodes[0].id));
    e.apply_optimization(rebuilt.search_id, 0).unwrap();
    assert_eq!(
        e.skills().unwrap().groups[0].gems[1].name,
        best.gems[0].name
    );
    assert!(e
        .tree_allocation()
        .unwrap()
        .nodes
        .iter()
        .any(|n| n.id == best.nodes[0].id));
    let rebuilt_stats = e.stats().unwrap();
    for (i, goal) in rebuild.goals.iter().enumerate() {
        assert!(
            (rebuilt_stats.output[&goal.stat] - proposal.values[i]).abs() < 0.01,
            "{} {} vs {}",
            goal.stat,
            rebuilt_stats.output[&goal.stat],
            proposal.values[i]
        );
    }
    rebuild.strategy = Some(SearchStrategy::Refine);
    rebuild.points = 5;
    rebuild.supports = 0;
    rebuild.locked_branches = rebuild.locked_nodes.take();
    rebuild.locked_supports = None;
    let before = e.snapshot_xml().unwrap();
    let refined = e.optimize(&rebuild, Default::default()).unwrap();
    assert!(e.snapshot_xml().unwrap() == before);
    for plan in &refined.plans {
        assert!(plan.refunded.len() <= 5 && plan.refunded.iter().all(|n| n.id != best.nodes[0].id));
    }
    rebuild.locked_nodes = Some(vec![u32::MAX]);
    assert!(e.optimize(&rebuild, Default::default()).is_err());
    assert!(e.snapshot_xml().unwrap() == before);
    e.load_xml(&initial, "Weapon sets").unwrap();
    request.points = 4;
    request.supports = 0;
    request.replace_supports = false;
    request.weapon_set = Some(2);
    assert!(e.optimize(&request, Default::default()).is_err());
    request.weapon_set = Some(1);
    let first = e.optimize(&request, Default::default()).unwrap();
    assert_eq!(first.active_weapon_set, 1);
    e.set_level(91).unwrap();
    assert!(e.apply_optimization(first.search_id, 0).is_err());
    assert_eq!(e.stats().unwrap().character.level, Some(91));
    e.set_level(90).unwrap();
    let first = e.optimize(&request, Default::default()).unwrap();
    e.apply_optimization(first.search_id, 0).unwrap();
    let first_points = e.tree_allocation().unwrap().points.unwrap();
    assert_eq!(
        first_points.weapon_sets[0].used,
        first.plans[0].nodes.len() as i32
    );
    assert_eq!(first_points.weapon_sets[1].used, 0);
    assert!((e.stats().unwrap().output["CombinedDPS"] - first.plans[0].values[0]).abs() < 0.01);
    e.edit_items(&atlasforge_core::ItemEdit::WeaponSet { set: 2 })
        .unwrap();
    request.weapon_set = Some(2);
    let second = e.optimize(&request, Default::default()).unwrap();
    assert_eq!(second.active_weapon_set, 2);
    assert!((second.baseline[0] - result.baseline[0]).abs() < 0.01);
    assert!(second.plans[0]
        .nodes
        .iter()
        .all(|n| !first.plans[0].nodes.iter().any(|a| a.id == n.id)));
    e.apply_optimization(second.search_id, 0).unwrap();
    let both = e.tree_allocation().unwrap().points.unwrap();
    assert_eq!(both.weapon_sets[0].used, first_points.weapon_sets[0].used);
    assert_eq!(both.weapon_sets[1].used, second.plans[0].nodes.len() as i32);
    assert_eq!(
        both.passives.used,
        both.weapon_sets[0].used.max(both.weapon_sets[1].used)
    );
    request.weapon_set = None;
    e.load_xml(&initial, "Joint").unwrap();
    let spark = e
        .gem_list()
        .unwrap()
        .into_iter()
        .find(|g| g.name == "Spark" && !g.legacy)
        .unwrap();
    e.edit_skills(&SkillEdit::NewGroupWithGem { gem_id: spark.id })
        .unwrap();
    e.edit_skills(&SkillEdit::SetMain {
        group: 0,
        skill: None,
    })
    .unwrap();
    request.other_group = Some(1);
    let snapshot = e.snapshot_xml().unwrap();
    let joint = e.optimize(&request, Default::default()).unwrap();
    assert!(snapshot == e.snapshot_xml().unwrap());
    assert_eq!(joint.other_weapon_set, Some(2));
    let plan = &joint.plans[0];
    assert!(plan.point_cost <= request.points);
    e.apply_optimization(joint.search_id, 0).unwrap();
    let actual = e.optimization_values(&request).unwrap();
    assert_eq!(actual.len(), plan.values.len());
    for (value, expected) in actual.iter().zip(&plan.values) {
        assert!((value.unwrap() - expected).abs() < 0.01);
    }
    let counts = e.tree_allocation().unwrap().points.unwrap();
    assert_eq!(counts.passives.used, plan.point_cost as i32);
    for (i, set) in counts.weapon_sets.iter().enumerate() {
        assert_eq!(
            set.used as usize,
            plan.nodes
                .iter()
                .filter(|n| n.weapon_set == i as u32 + 1)
                .count()
        );
    }
    for i in 0..2 {
        if i == 1 {
            e.edit_items(&atlasforge_core::ItemEdit::WeaponSet { set: 2 })
                .unwrap();
            e.edit_skills(&SkillEdit::SetMain {
                group: 1,
                skill: None,
            })
            .unwrap();
        }
        let stats = e.stats().unwrap();
        for (j, goal) in request.goals.iter().enumerate() {
            assert!(
                (stats.output[&goal.stat] - plan.values[2 * i + j]).abs() < 0.01,
                "{:?} {:?}",
                stats.output[&goal.stat],
                plan
            );
        }
    }
    request.other_group = None;
    let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tests/reference/local");
    if dir.exists() {
        for saved in atlasforge_core::list_saved_builds(&dir).unwrap() {
            e.load_file(&saved.path).unwrap();
            let before = e.snapshot_xml().unwrap();
            request.goals = vec![
                Goal {
                    stat: "TotalEHP".into(),
                    weight: 1.0,
                },
                Goal {
                    stat: "Life".into(),
                    weight: 1.0,
                },
            ];
            request.support_ids = None;
            request.points = 5;
            request.supports = 0;
            request.strategy = Some(SearchStrategy::Rebuild);
            let search = e.optimize(&request, Default::default()).unwrap();
            eprintln!(
                "Saved character: {} candidates in {} ms",
                search.tested, search.elapsed_ms
            );
            assert!(before == e.snapshot_xml().unwrap());
            if !search.plans.is_empty() {
                e.apply_optimization(search.search_id, 0).unwrap();
                let output = e.stats().unwrap().output;
                assert!(output["TotalEHP"].is_finite());
            }
        }
    }
}

#[test]
fn exhaustive_search_prunes_conflicts_and_respects_budgets() {
    let lua = mlua::Lua::new();
    let search: mlua::Function = lua.load(include_str!("../lua/search.lua")).eval().unwrap();
    lua.globals().set("search", search).unwrap();
    lua.load(
        r#"
        local request = {points=0,supports=2,time_ms=1000,goals={{weight=1}},exhaustive=true}
        local gems = {}
        for i=1,20 do gems[i]={id=i,conflicts={[i]=true}} end
        gems[2].conflicts[1], gems[1].conflicts[2] = true, true
        local seen, order = {}, {}
        local function score(c)
            assert(not seen[c.key])
            order[#order+1] = c.key
            seen[c.key] = true
            local a, b = c.gems[1], c.gems[2]
            assert(not b or not b.conflicts[a.id])
            if not b then return {a.id} end
            return {a.id==1 and b.id==3 and 100 or 1}
        end
        local function never() return false end
        local function now() return 0 end
        local report, best = search(request,{0},gems,score,never,now)
        assert(report.exhaustive and report.tested == 209 and best[1].values[1] == 100)
        assert(order[21] == "g19|g20")
        seen, order = {}, {}
        report = search(request,{0},gems,score,never,function()return #order * 1000 end)
        assert(not report.exhaustive and report.tested == 1)
        seen, order = {}, {}
        report = search(request,{0},gems,score,never,function()return #order * 10 end)
        assert(not report.exhaustive and report.tested == 100 and seen["g19|g20"] and seen["g1|g3"])
        report = search(request,{0},gems,score,function()return true end,now)
        assert(report.cancelled and not report.exhaustive and report.tested == 0)
        local root = {id=1,allocMode=0}
        local paths = {{path={root},mode=0}}
        for mode=1,2 do
            paths[#paths+1]={mode=mode, path={{id=1,allocMode=mode},{id=mode+1,allocMode=mode}},
                shared={root},prefix=1}
        end
        request.points, request.supports = 2, 0
        request.joint = {{used=0,max=1},{used=0,max=1},highest=0,depth=4}
        report, best = search(request,{0},paths,function(c)return {#c.nodes} end,never,now)
        assert(report.exhaustive and best[1].cost == 2 and #best[1].nodes == 3)
        assert(best[1].nodes[1].allocMode == 0)
        request.points, request.supports, request.joint = 2, 1, nil
        local mixed = {{path={root}},{path={root,{id=2}}},gems[1],gems[3]}
        seen = {}
        report, best = search(request,{0},mixed,function(c)
            assert(not seen[c.key])
            seen[c.key] = true
            return {#c.nodes+#c.gems}
        end,never,function() return seen["n1:0"] and 340 or 0 end)
        assert(report.exhaustive and report.tested == 8 and best[1].values[1] == 3)
    "#,
    )
    .exec()
    .unwrap();
}

#[test]
fn combines_opposite_branches_and_counts_shared_travel_once() {
    let lua = mlua::Lua::new();
    let search: mlua::Function = lua.load(include_str!("../lua/search.lua")).eval().unwrap();
    lua.globals().set("search", search).unwrap();
    lua.load(r#"
        local root, left, right, far = {id=1}, {id=2}, {id=3}, {id=4}
        local actions = {{path={root,left}}, {path={root,right}}, {path={far}}}
        local function score(c)
            local v = 0
            for _, n in ipairs(c.nodes) do
                if n ~= root then v = v + 1 end
            end
            return {v}
        end
        local request = {points=4,supports=0,time_ms=1000,goals={{weight=1}}}
        local report, best = search(request,{0},actions,score,function()return false end,function()return 0 end)
        assert(report.exhaustive and report.tested == 7)
        assert(best[1].values[1] == 3 and #best[1].nodes == 4)
        for i=5,36 do actions[#actions+1]={path={root,{id=i}}} end
        request.points=3
        local function synergy(c)
            local value, opposite = 0, false
            for _, n in ipairs(c.nodes) do
                if n == far then opposite = true elseif n ~= root then value = 5 end
            end
            return {opposite and value * 10 or value}
        end
        report, best = search(request,{0},actions,synergy,function()return false end,function()return 0 end)
        assert(not report.exhaustive and best[1].values[1] == 50)
    "#).exec().unwrap();
}
