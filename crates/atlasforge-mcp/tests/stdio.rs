use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Write},
    process::{Command, Stdio},
};

#[test]
fn plan_and_compare_without_touching_saves() {
    let mut child = Command::new(env!("CARGO_BIN_EXE_atlasforge-mcp"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut input = child.stdin.take().unwrap();
    let mut lines = BufReader::new(child.stdout.take().unwrap()).lines();
    let mut id = 0;
    let mut request = |method: &str, params: Value| {
        id += 1;
        let mut msg = json!({"jsonrpc":"2.0","method":method,"params":params});
        if method.starts_with("notifications/") {
            writeln!(input, "{msg}").unwrap();
            return Value::Null;
        }
        msg["id"] = json!(id);
        writeln!(input, "{msg}").unwrap();
        let line = lines.next().unwrap().unwrap();
        let response: Value = serde_json::from_str(&line).unwrap_or_else(|_| panic!("{line}"));
        assert_eq!(response["id"], id, "{response}");
        assert!(response["error"].is_null(), "{response}");
        response["result"].clone()
    };
    let init = request(
        "initialize",
        json!({"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}),
    );
    assert_eq!(init["serverInfo"]["name"], "wraeforge");
    assert_eq!(init["serverInfo"]["title"], "Wraeforge for PoE2");
    request("notifications/initialized", json!({}));
    let tools = request("tools/list", json!({}));
    assert!(tools["tools"]
        .as_array()
        .unwrap()
        .iter()
        .any(|t| t["name"] == "save_build"));
    let edit = tools["tools"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["name"] == "edit_build")
        .unwrap();
    let changes = &edit["inputSchema"]["properties"]["changes"];
    assert!(!changes.to_string().contains("$ref"));
    let variants = changes["items"]["oneOf"].as_array().unwrap();
    assert_eq!(variants.len(), 10);
    assert!(variants
        .iter()
        .any(|v| v["properties"]["edit"]["oneOf"]
            .as_array()
            .is_some_and(|options| options
                .iter()
                .any(|o| o["properties"]["kind"]["const"] == "add_gem"))));
    let mut call = |name: &str, args: Value, fail: bool| {
        let r = request("tools/call", json!({"name":name,"arguments":args}));
        assert_eq!(r["isError"] == true, fail, "{r}");
        if fail {
            return Value::Null;
        }
        serde_json::from_str::<Value>(r["content"][0]["text"].as_str().unwrap()).unwrap()
    };
    let kinds = call("edit_schema", json!({}), false);
    assert!(kinds.as_array().unwrap().contains(&json!("skill")));
    let skill_schema = call("edit_schema", json!({"change_type":"skill"}), false);
    assert!(skill_schema.to_string().contains("new_group_with_gem"));
    let classes = call("classes", json!({}), false);
    let warrior = classes
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["name"] == "Warrior")
        .unwrap();
    let base = call(
        "start_build",
        json!({"source":{"type":"new","class_id":warrior["class_id"],"level":75}}),
        false,
    );
    assert_eq!(base["summary"]["character"]["level"], 75);
    let id = base["draft_id"].clone();
    assert_eq!(base["can_update_original"], false);
    call("update_build", json!({"draft_id":id}), true);
    let batch = call(
        "inspect_batch",
        json!({"draft_id":id,"views":[
            {"type":"gems","query":"Shockburst","max_character_level":30},
            {"type":"gems","query":"Shockburst","max_character_level":31},
            {"type":"ascendancy","name":"Missing"},
            {"type":"ascendancy","name":"Infernalist"},
            {"type":"bases","query":"Alloy Crossbow","slot":"Weapon 1"},
            {"type":"ascendancy","name":"Abyssal Lich"}
        ]}),
        false,
    );
    assert_eq!(batch[0]["data"]["results"], json!([]));
    let shock = &batch[1]["data"]["results"][0];
    assert_eq!(shock["required_level"], 31);
    assert!(batch[2]["error"].is_string());
    let nodes = batch[3]["data"].as_array().unwrap();
    assert!(nodes.iter().any(|node| node["granted_skills"]
        .as_array()
        .unwrap()
        .iter()
        .any(|s| s["name"] == "Demon Form")));
    assert!(batch[5]["data"]
        .as_array()
        .unwrap()
        .iter()
        .any(|node| node["name"] == "Steward of Kulemak"));
    let weapon = &batch[4]["data"]["results"][0];
    for key in ["physical_dps", "attacks_per_second", "reload_seconds"] {
        assert!(weapon[key].as_f64().unwrap() > 0.);
    }
    assert!(weapon["requirements"]["level"].as_u64().unwrap() > 0);
    assert!(!weapon["implicits"].as_array().unwrap().is_empty());
    let crossbow = call(
        "edit_build",
        json!({"draft_id":id,"changes":[
            {"type":"item","edit":{"kind":"craft","draft":{"base":weapon["name"],"slot":"Weapon 1","copy":false,"affixes":[],"rolls":[]}}},
            {"type":"skill","edit":{"kind":"new_group_with_gem","gem_id":shock["id"]}}
        ]}),
        false,
    );
    let crossbow_id = &crossbow["draft_id"];
    let skills = call(
        "inspect_build",
        json!({"draft_id":crossbow_id,"view":{"type":"skills"}}),
        false,
    );
    let group = skills["groups"]
        .as_array()
        .unwrap()
        .iter()
        .position(|g| g["skills"][0]["name"] == "Shockburst Shards")
        .unwrap();
    let mut rotation = json!({"cycles":20,"steps":[{"group":group,"skill":0,"uses":1,"components":[
        {"stat_set":0,"hits":1,"overlap":1.0},
        {"stat_set":1,"hits":3,"overlap":0.5,"requires":"shocked"}
    ]}]});
    let off = call(
        "simulate_rotation",
        json!({"draft_id":crossbow_id,"rotation":rotation}),
        false,
    );
    assert_eq!(off["result"]["steps"][0]["components"][1]["active_uses"], 0);
    rotation["initial"] = json!(["shocked"]);
    let on = call(
        "simulate_rotation",
        json!({"draft_id":crossbow_id,"rotation":rotation}),
        false,
    );
    assert!(on["result"]["reload_seconds"].as_f64().unwrap() > 0.);
    let parts = &on["result"]["steps"][0]["components"];
    assert_eq!(parts[1]["active_uses"], 20);
    assert_ne!(
        parts[0]["samples"][0]["damage_per_use"],
        parts[1]["samples"][0]["damage_per_use"]
    );
    let pulse = parts[1]["samples"][0]["damage_per_use"].as_f64().unwrap();
    assert!((parts[1]["damage"].as_f64().unwrap() - 30. * pulse).abs() < 1e-6);
    assert!(
        parts[0]["samples"][0]["damage_per_use"].as_f64().unwrap()
            > off["result"]["steps"][0]["components"][0]["samples"][0]["damage_per_use"]
                .as_f64()
                .unwrap()
    );
    let setup = skills["groups"]
        .as_array()
        .unwrap()
        .iter()
        .position(|g| g["skills"][0]["name"] == "Crossbow Shot")
        .unwrap();
    let timed = call(
        "simulate_rotation",
        json!({"draft_id":crossbow_id,"rotation":{"cycles":2,"steps":[
            {"group":setup,"skill":0,"uses":1,"applies":{"ailment":"shocked","seconds":5.0},"components":[{"hits":1,"overlap":1.0}]},
            rotation["steps"][0]
        ]}}),
        false,
    );
    assert_eq!(
        timed["result"]["steps"][1]["components"][1]["active_uses"],
        2
    );
    assert!(timed["result"]["reload_seconds"].as_f64().unwrap() > 0.);
    rotation["steps"][0]["components"][1]["overlap"] = json!(1.1);
    call(
        "simulate_rotation",
        json!({"draft_id":crossbow_id,"rotation":rotation}),
        true,
    );
    let gems = call(
        "inspect_build",
        json!({"draft_id":id,"view":{"type":"gems","query":"Fireball","support":false}}),
        false,
    );
    let gem = gems["results"]
        .as_array()
        .unwrap()
        .iter()
        .find(|g| g["name"] == "Fireball")
        .unwrap();
    call(
        "edit_build",
        json!({"draft_id":id,"changes":[{"type":"level","level":80},{"type":"level","level":101}]}),
        true,
    );
    let edited = call(
        "edit_build",
        json!({"draft_id":id,"changes":[{"type":"skill","edit":{"kind":"new_group_with_gem","gem_id":gem["id"]}}]}),
        false,
    );
    assert_eq!(edited["summary"]["character"]["level"], 75);
    let budgeted = call(
        "edit_build",
        json!({"draft_id":edited["draft_id"],"changes":[{"type":"configuration",
            "edit":{"action":"pointBudget","budget":{"passives":50,"per_weapon_set":8}}}]}),
        false,
    );
    assert_eq!(budgeted["summary"]["points"]["level_limit"], 50);
    assert_eq!(budgeted["summary"]["points"]["set_limit"], 8);
    assert_eq!(
        edited["summary"]["groups"][0]["gems"][0]["name"],
        "Fireball"
    );
    let supports = call(
        "inspect_build",
        json!({"draft_id":edited["draft_id"],"view":{"type":"supports","group":0}}),
        false,
    );
    let support = &supports["supports"]["results"][0];
    let optimized = call(
        "optimize_build",
        json!({
            "draft_id":budgeted["draft_id"],
            "request":{"goals":[{"stat":"CombinedDPS","weight":1}],"points":0,"supports":1,
            "replace_supports":false,"include_lineage":true,"time_ms":1000,"support_ids":[support["id"]]}
        }),
        false,
    );
    assert_eq!(optimized["search"]["tested"], 1);
    assert_eq!(optimized["search"]["exhaustive"], true);
    assert_eq!(
        optimized["winner"]["summary"]["groups"][0]["gems"][1]["name"],
        support["name"]
    );
    let rebuilt = call(
        "optimize_build",
        json!({"draft_id":optimized["winner"]["draft_id"],"request":{
            "strategy":"rebuild","points":0,"supports":1,"replace_supports":true,
            "locked_supports":[1],"support_ids":[support["id"]],"time_ms":3000,
            "goals":[{"stat":"Life","weight":1}]}}),
        false,
    );
    assert_eq!(rebuilt["search"]["point_limit"], 50);
    assert_eq!(
        rebuilt["winner"]["summary"]["groups"][0]["gems"][1]["name"],
        support["name"]
    );
    let ring = "Item Class: Rings\nRarity: Rare\nGolem Loop\nRuby Ring\n--------\nItem Level: 40\n--------\n+40 to maximum Life";
    let comparison = call(
        "compare_item",
        json!({"draft_id":id,"text":ring,"slot":"Ring 1"}),
        false,
    );
    assert_eq!(
        comparison["tooltip"]["comparisons"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
    let geared = call(
        "edit_build",
        json!({"draft_id":edited["draft_id"],"changes":[
            {"type":"skill","edit":{"kind":"add_gem","group":0,"gem_id":support["id"]}},
            {"type":"item","edit":{"kind":"craft","draft":{"text":ring,"slot":"Ring 1","copy":false,"affixes":[],"rolls":[]}}}
        ]}),
        false,
    );
    assert_eq!(
        geared["summary"]["groups"][0]["gems"][1]["name"],
        support["name"]
    );
    assert!(!geared["summary"]["slots"]["Ring 1"].is_null());
    let comparison = call(
        "compare_builds",
        json!({"draft_id":id,"other_id":geared["draft_id"],"view":"summary"}),
        false,
    );
    assert!(!comparison["rows"].as_array().unwrap().is_empty());
    let unique = call(
        "inspect_build",
        json!({"draft_id":id,"view":{"type":"catalog","slot":"Helmet","rare":false,"query":""}}),
        false,
    );
    let helmet = &unique["results"][0]["item"]["name"];
    let equipped = call(
        "edit_build",
        json!({"draft_id":id,"changes":[{"type":"item","edit":{"kind":"import_item","rare":false,"slot":"Helmet","name":helmet}}]}),
        false,
    );
    assert_eq!(equipped["summary"]["slots"]["Helmet"][1], *helmet);
    let original = call(
        "inspect_build",
        json!({"draft_id":id,"view":{"type":"skills"}}),
        false,
    );
    assert_eq!(original["groups"], json!([]));
    drop(input);
    assert!(child.wait().unwrap().success());
}
