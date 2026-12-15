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
    request(
        "initialize",
        json!({"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}),
    );
    request("notifications/initialized", json!({}));
    let tools = request("tools/list", json!({}));
    assert!(tools["tools"]
        .as_array()
        .unwrap()
        .iter()
        .any(|t| t["name"] == "save_build"));
    let mut call = |name: &str, args: Value, fail: bool| {
        let r = request("tools/call", json!({"name":name,"arguments":args}));
        assert_eq!(r["isError"] == true, fail, "{r}");
        if fail {
            return Value::Null;
        }
        serde_json::from_str::<Value>(r["content"][0]["text"].as_str().unwrap()).unwrap()
    };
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
