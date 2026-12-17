mod draft;
mod inspect;
mod save;

use atlasforge_core::{build_libraries, Engine, EngineConfig, EngineHandle, SavedBuild};
use draft::{Change, Draft, Original};
use inspect::View;
use rmcp::{
    handler::server::wrapper::Parameters,
    model::{Implementation, ServerCapabilities, ServerConfig},
    tool, tool_router, ServerHandler, ServiceExt,
};
use schemars::{generate::SchemaSettings, JsonSchema};

use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::{Arc, Mutex, OnceLock};

fn inline_schema<T: JsonSchema>() -> Arc<serde_json::Map<String, Value>> {
    let schema = SchemaSettings::draft2020_12()
        .with(|settings| settings.inline_subschemas = true)
        .into_generator()
        .into_root_schema_for::<T>();
    Arc::new(schema.as_object().unwrap().clone())
}

type Result<T, E = Box<dyn std::error::Error + Send + Sync>> = std::result::Result<T, E>;
type Reply = std::result::Result<String, String>;

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Start {
    source: Source,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, tag = "type", rename_all = "snake_case")]
enum Source {
    Saved {
        build_id: usize,
    },
    Import {
        code: String,
    },
    New {
        class_id: u32,
        ascendancy: Option<String>,
        level: Option<u32>,
    },
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Inspect {
    draft_id: usize,
    view: View,
    offset: Option<usize>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct EditSchema {
    change_type: Option<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Batch {
    draft_id: usize,
    #[schemars(length(min = 1, max = 16))]
    views: Vec<View>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Simulation {
    draft_id: usize,
    rotation: atlasforge_core::Rotation,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Edit {
    draft_id: usize,
    #[schemars(length(min = 1, max = 64))]
    changes: Vec<Change>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Save {
    draft_id: usize,
    name: String,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Update {
    draft_id: usize,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct Optimize {
    draft_id: usize,
    request: atlasforge_core::SearchRequest,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct CompareItem {
    draft_id: usize,
    text: String,
    slot: Option<String>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
struct CompareDrafts {
    draft_id: usize,
    other_id: usize,
    view: ComparisonView,
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "snake_case")]
enum ComparisonView {
    Summary,
    Items,
    Skills,
    Tree,
    CopyTree {
        activate: bool,
    },
    CopyItem {
        slot: String,
        equip: bool,
    },
    CopyConfig,
    Trade {
        slot: String,
        league: String,
        status: u32,
        filters: Vec<atlasforge_core::TradeFilter>,
    },
}

#[derive(Default)]
struct Session {
    builds: Vec<SavedBuild>,
    drafts: Vec<Draft>,
}

impl Session {
    fn draft(&self, id: usize) -> Result<&Draft> {
        self.drafts
            .get(id)
            .ok_or_else(|| "Unknown draft. Start a build first.".into())
    }

    fn add(&mut self, draft: Draft) -> Value {
        let result = json!({"draft_id":self.drafts.len(),"summary":draft.summary,
            "can_update_original":draft.original.is_some()});
        self.drafts.push(draft);
        result
    }
}

#[derive(Clone)]
struct Server {
    engine: Arc<OnceLock<atlasforge_core::Result<EngineHandle>>>,
    session: Arc<Mutex<Session>>,
}

impl Server {
    async fn run(
        &self,
        job: impl FnOnce(&mut Engine, &mut Session) -> Result<Value> + Send + 'static,
    ) -> Reply {
        let engine = self.engine.clone();
        let session = self.session.clone();
        tokio::task::spawn_blocking(move || {
            engine
                .get_or_init(|| EngineHandle::spawn(EngineConfig::default()))
                .as_ref()
                .map_err(|err| err.to_string())?
                .call(move |e| {
                    let mut state = session
                        .lock()
                        .map_err(|_| atlasforge_core::Error::Stopped)?;
                    Ok(job(e, &mut state))
                })
                .map_err(|err| err.to_string())?
                .map(|v| v.to_string())
                .map_err(|err| err.to_string())
        })
        .await
        .map_err(|err| err.to_string())?
    }
}

#[tool_router]
impl Server {
    #[tool(
        description = "Optimize passive paths and main-group supports. strategy=extend (default) spends up to points, refine refunds and reinvests up to points, rebuild uses the full available passive budget (send points=0). Set locked_nodes and locked_branches to allocated ID lists, locked_supports to zero-based main-group gem positions. Class, ascendancy, equipment and active skills stay fixed. Use 1-3 PoB stat goals with signed weights (positive maximizes), supports 0-5, replace_supports, time_ms 250-3600000. max_support_tier (1-5) overrides the character-level recommendation for cuttable supports. Lineage supports are separate and excluded unless include_lineage=true. Optional support_ids further restricts gems. Omit weapon_set for shared nodes or specify other_group for joint sets 1+2 (zero-based opposite skill group). Values list main goals then opposite goals, weighted equally. exhaustive=true searches promising combinations then untested ones until timeout. Only search.exhaustive=true confirms completion within the candidate pool. Returns previews, refunds and a recalculated best draft if improved. No files written."
    )]
    async fn optimize_build(&self, Parameters(p): Parameters<Optimize>) -> Reply {
        self.run(move |e, s| {
            let base = s.draft(p.draft_id)?;
            e.load_xml(&base.xml, "Draft")?;
            let report = e.optimize(&p.request, Default::default())?;
            let winner = if report.plans.is_empty() {
                None
            } else {
                e.apply_optimization(report.search_id, 0)?;
                let values = e.optimization_values(&p.request)?;
                let mut winner = s.add(Draft::capture(e, base.original.clone())?);
                winner["goal_values"] = json!(values);
                Some(winner)
            };
            Ok(json!({"search":report,"winner":winner}))
        })
        .await
    }

    #[tool(
        description = "Compare two draft IDs in PoB (left draft_id, right other_id). Copy operations return a new left draft. Trade builds a search URL for an item on the right, starting with status 1 and empty filters."
    )]
    async fn compare_builds(&self, Parameters(p): Parameters<CompareDrafts>) -> Reply {
        self.run(move |e,s| {
            use atlasforge_core::CompareEdit;
            use ComparisonView::*;
            e.load_xml(&s.draft(p.draft_id)?.xml, "Draft")?;
            let other = s.draft(p.other_id)?;
            let view = match &p.view {
                Items | CopyItem { .. } | Trade { .. } => "Items",
                Skills => "Skills",
                Tree | CopyTree { .. } => "Tree",
                Summary | CopyConfig => "Summary",
            };
            let data = e.compare(view, CompareEdit::Import { code:other.xml.clone(), name:"Other".into() })?;
            let edit = match p.view {
                CopyTree { activate } => CompareEdit::CopyTree { activate },
                CopyItem { slot, equip } => CompareEdit::CopyItem { slot, equip },
                CopyConfig => CompareEdit::CopyConfig,
                Trade { slot,league,status,filters } => return Ok(json!(e.trade_search(true,&slot,&league,status,None,&filters)?)),
                _ => return Ok(json!({"rows":data.rows,"controls":data.controls,"right_tree":data.allocation})),
            };
            e.compare(view,edit)?;
            Ok(s.add(Draft::capture(e, s.draft(p.draft_id)?.original.clone())?))
        }).await
    }

    #[tool(
        description = "Compare copied in-game item text to equipped gear using PoB. Optional slot such as Ring 1 restricts comparison. Returns tooltip, stat changes and current gear. Leaves the draft untouched."
    )]
    async fn compare_item(&self, Parameters(p): Parameters<CompareItem>) -> Reply {
        self.run(move |e, s| {
            let draft = s.draft(p.draft_id)?;
            e.load_xml(&draft.xml, "Draft")?;
            let item = e.item_draft(&atlasforge_core::ItemDraft {
                text: Some(p.text),
                slot: p.slot,
                ..Default::default()
            })?;
            Ok(json!({"current":draft.summary,"candidate":item.name,"tooltip":item.tooltip}))
        })
        .await
    }

    #[tool(
        description = "List local Wraeforge and Path of Building saves. Use build_id to start a private draft."
    )]
    async fn list_builds(&self) -> Reply {
        self.run(|_, s| {
            let mut rows = Vec::new();
            let mut errors = Vec::new();
            for library in build_libraries()? {
                if let Some(error) = library.error {
                    errors.push(json!({"library":library.source,"error":error}));
                }
                for b in library.builds {
                    let id = s
                        .builds
                        .iter()
                        .position(|old| old.path == b.path && old.modified == b.modified)
                        .unwrap_or(s.builds.len());
                    rows.push(json!({
                        "build_id":id,"library":library.source,"folder":b.folder,
                        "name":b.name,"level":b.level,"class":b.class_name,"ascendancy":b.ascendancy
                    }));
                    if id == s.builds.len() {
                        s.builds.push(b);
                    }
                }
            }
            Ok(json!({"builds":rows,"errors":errors}))
        })
        .await
    }

    #[tool(description = "List engine class IDs and ascendancy names for new builds.")]
    async fn classes(&self) -> Reply {
        self.run(|e, _| {
            e.new_build()?;
            let classes = e
                .tree_layout()?
                .classes
                .into_iter()
                .map(|c| {
                    let ascendancies = c.ascendancies.into_iter().map(|a| a.id).collect::<Vec<_>>();
                    json!({"class_id":c.id,"name":c.name,"ascendancies":ascendancies})
                })
                .collect::<Vec<_>>();
            Ok(json!(classes))
        })
        .await
    }

    #[tool(
        description = "Open a listed save, import a user-provided PoB code, or start a new character. Omit level for automatic leveling. Returns an immutable draft and PoB summary."
    )]
    async fn start_build(&self, Parameters(start): Parameters<Start>) -> Reply {
        self.run(move |e, s| {
            let mut original = None;
            match start.source {
                Source::Saved { build_id } => {
                    let b = s.builds.get(build_id).ok_or("Call list_builds first")?;
                    let libraries = build_libraries()?;
                    let path = libraries
                        .iter()
                        .find_map(|l| l.listed_file(&b.path, b.modified))
                        .ok_or("Save changed. List builds again.")?;
                    let xml = std::fs::read_to_string(path)?;
                    e.load_xml(&xml, &b.name)?;
                    original = Some(Arc::new(Original {
                        path: path.into(),
                        xml,
                    }));
                }
                Source::Import { code } => e.load_build_code(&code)?,
                Source::New {
                    class_id,
                    ascendancy,
                    level,
                } => {
                    e.create_build("Draft", class_id, ascendancy.as_deref())?;
                    if let Some(level) = level {
                        e.set_level(level)?
                    }
                }
            }
            Ok(s.add(Draft::capture(e, original)?))
        })
        .await
    }

    #[tool(
        input_schema = inline_schema::<Inspect>(),
        description = "Inspect a draft or search PoB data. Follow next_offset for more. Configuration without query shows changed fields. Search gems by name, tag or weapon and max_character_level. Bases include zero-quality stats. Ascendancy takes a name from classes and returns nodes, links and grants. Supports ranks compatible gems. Catalog searches item text (rare=false for uniques). Node previews show path cost and effects."
    )]
    async fn inspect_build(&self, Parameters(p): Parameters<Inspect>) -> Reply {
        self.run(move |e, s| {
            e.load_xml(&s.draft(p.draft_id)?.xml, "Draft")?;
            p.view.read(e, p.offset.unwrap_or(0))
        })
        .await
    }

    #[tool(
        input_schema = inline_schema::<Batch>(),
        description = "Read 1–16 inspect_build views on one draft, in order. Each result contains data or error. For later pages use inspect_build."
    )]
    async fn inspect_batch(&self, Parameters(p): Parameters<Batch>) -> Reply {
        self.run(move |e, s| {
            if !(1..=16).contains(&p.views.len()) {
                return Err("Provide 1–16 views".into());
            }
            e.load_xml(&s.draft(p.draft_id)?.xml, "Draft")?;
            Ok(Value::Array(
                p.views
                    .into_iter()
                    .map(|view| match view.read(e, 0) {
                        Ok(data) => json!({"data":data}),
                        Err(err) => json!({"error":err.to_string()}),
                    })
                    .collect(),
            ))
        })
        .await
    }

    #[tool(
        input_schema = inline_schema::<Simulation>(),
        description = "Estimate sustained direct-hit DPS on a draft. Use skills for zero-based group, skill, stat_set and part. Supply hit counts, overlap (0–1) and conditional components. Repeat steps for reloads, ammo swaps, cooldowns and timed guaranteed ailments. Excludes DoT, resource limits and random proc simulation."
    )]
    async fn simulate_rotation(&self, Parameters(p): Parameters<Simulation>) -> Reply {
        self.run(move |e, s| {
            e.load_xml(&s.draft(p.draft_id)?.xml, "Draft")?;
            Ok(json!({"assumptions":p.rotation,"result":e.simulate_rotation(&p.rotation)?}))
        })
        .await
    }

    #[tool(
        description = "List valid edit_build change types or pass change_type to read its exact nested JSON schema when your client hides union fields."
    )]
    async fn edit_schema(&self, Parameters(p): Parameters<EditSchema>) -> Reply {
        let schema = inline_schema::<Edit>();
        let variants = schema["properties"]["changes"]["items"]["oneOf"]
            .as_array()
            .ok_or("Missing change schema")?;
        let types = variants
            .iter()
            .map(|variant| &variant["properties"]["type"]["const"]);
        match p.change_type {
            Some(name) => types
                .zip(variants)
                .find(|(kind, _)| **kind == name)
                .map(|(_, variant)| variant.to_string())
                .ok_or_else(|| "Unknown change_type. Omit it to list types.".to_owned()),
            None => Ok(json!(types.collect::<Vec<_>>()).to_string()),
        }
    }

    #[tool(
        input_schema = inline_schema::<Edit>(),
        description = "Try 1–64 edits in order on a copy. Use edit_schema for exact fields. Returns new draft_id and PoB before/after. Groups, skills and gems start at 0. Use skill add_gem for supports. Item craft accepts a base, existing item or pasted text and optional slot. Toggle allocates a path or removes dependent nodes. Branch from an older ID to undo. No files written."
    )]
    async fn edit_build(&self, Parameters(p): Parameters<Edit>) -> Reply {
        self.run(move |e, s| {
            let base = s.draft(p.draft_id)?;
            let (draft, results) = base.branch(e, p.changes)?;
            let before = base.summary.clone();
            let mut reply = s.add(draft);
            reply["before"] = before;
            reply["results"] = json!(results);
            Ok(reply)
        })
        .await
    }

    #[tool(
        description = "Ask for approval in the open Wraeforge desktop app to update the original saved build in place. Only on explicit request. Refuses stale drafts. Continue editing the same draft_id after success."
    )]
    async fn update_build(&self, Parameters(p): Parameters<Update>) -> Reply {
        self.run(move |_, s| {
            let draft = s.drafts.get_mut(p.draft_id).ok_or("Unknown draft")?;
            let file = save::update(draft, atlasforge_approval::confirm, build_libraries)?;
            Ok(json!({"updated":file,"draft_id":p.draft_id}))
        }).await
    }

    #[tool(
        description = "Request approval in the open Wraeforge desktop app to save this draft as a new Wraeforge build. Use update_build instead for approved in-place edits."
    )]
    async fn save_build(&self, Parameters(p): Parameters<Save>) -> Reply {
        self.run(move |_, s| {
            let root = build_libraries()?
                .into_iter()
                .find(|l| l.source == "Wraeforge")
                .ok_or("Wraeforge library unavailable")?
                .dir;
            let draft = s.draft(p.draft_id)?;
            let file = save::copy(&root, &p.name, draft, atlasforge_approval::confirm)?;
            let saved = Draft {
                original: Some(Arc::new(Original {
                    path: root.join(&file),
                    xml: draft.xml.clone(),
                })),
                xml: draft.xml.clone(),
                summary: draft.summary.clone(),
            };
            let mut result = s.add(saved);
            result["saved"] = json!(file);
            Ok(result)
        })
        .await
    }
}

#[rmcp::tool_handler]
impl ServerHandler for Server {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
            .with_server_info(
                Implementation::new("wraeforge", env!("CARGO_PKG_VERSION"))
                    .with_title("Wraeforge for PoE2")
                    .with_website_url("https://atlasforge.jandavidhoffmann.com/poe2-mcp-server/"),
            )
            .with_instructions(include_str!("instructions.txt"))
    }
}

#[tokio::main]
async fn main() -> Result<()> {
    let server = Server {
        engine: Default::default(),
        session: Default::default(),
    };
    server
        .serve(rmcp::transport::stdio())
        .await?
        .waiting()
        .await?;
    Ok(())
}
