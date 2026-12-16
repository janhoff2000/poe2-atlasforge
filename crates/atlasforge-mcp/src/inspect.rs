use crate::Result;
use atlasforge_core::{Engine, GemRef, ItemRef};
use schemars::JsonSchema;
use serde::Deserialize;
use serde_json::{json, Value};

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, tag = "type", rename_all = "snake_case")]
pub enum View {
    BuildCode {
        support: bool,
    },
    GemOptions,
    Party,
    Calculations {
        section: Option<String>,
    },
    Bases {
        slot: Option<String>,
        query: String,
    },
    Craft {
        draft: atlasforge_core::ItemDraft,
        query: Option<String>,
    },
    Runes {
        draft: atlasforge_core::ItemDraft,
        index: u32,
        sort: String,
    },
    Stats,
    Skills,
    Equipment,
    Item {
        id: u32,
        slot: Option<String>,
    },
    Configuration {
        query: Option<String>,
    },
    Ascendancy {
        name: String,
    },
    Allocated,
    Passives {
        query: String,
    },
    Node {
        id: u32,
    },
    Gems {
        query: String,
        support: Option<bool>,
        max_character_level: Option<u32>,
    },
    Gem {
        gem: GemRef,
    },
    Supports {
        group: u32,
    },
    Catalog {
        slot: String,
        rare: bool,
        query: String,
        sort: Option<String>,
    },
}

fn page(rows: impl Iterator<Item = Value>, offset: usize) -> Value {
    let mut rows = rows.skip(offset).take(21).collect::<Vec<_>>();
    let next = (rows.len() > 20).then(|| offset + 20);
    rows.truncate(20);
    json!({"results":rows,"next_offset":next})
}

impl View {
    pub fn read(self, e: &mut Engine, offset: usize) -> Result<Value> {
        Ok(match self {
            Self::BuildCode { support } => json!({"code":e.export_code(support)?}),
            Self::GemOptions => json!(e.gem_options()?),
            Self::Party => json!(e.party(atlasforge_core::PartyEdit::Read)?),
            Self::Calculations { section } => {
                let calcs = e.calculations()?;
                match section {
                    Some(id) => json!(calcs
                        .sections
                        .iter()
                        .find(|s| s.id == id)
                        .ok_or("Unknown section")?),
                    None => {
                        json!({"sections":calcs.sections.iter().map(|s| &s.id).collect::<Vec<_>>(),
                        "controls":calcs.controls.iter().map(|c|json!({"id":c.id,"label":c.label,"value":c.value,"options":c.options})).collect::<Vec<_>>()})
                    }
                }
            }
            Self::Bases { slot, query } => {
                let q = query.to_lowercase();
                let names = e.item_bases(slot.as_deref())?;
                let mut matches = names
                    .iter()
                    .filter(|b| b.to_lowercase().contains(&q))
                    .skip(offset);
                let results = matches
                    .by_ref()
                    .take(20)
                    .map(|name| e.base_details(name))
                    .collect::<atlasforge_core::Result<Vec<_>>>()?;
                let next_offset = matches.next().map(|_| offset + results.len());
                json!({ "results": results, "next_offset": next_offset })
            }
            Self::Craft { draft, query } => {
                let mut preview = e.item_draft(&draft)?;
                let q = query.unwrap_or_default().to_lowercase();
                let choices = preview
                    .affixes
                    .iter_mut()
                    .flat_map(|slot| {
                        let kind = slot.kind.clone();
                        let index = slot.index;
                        std::mem::take(&mut slot.choices)
                            .into_iter()
                            .map(move |choice| json!({"kind":kind,"index":index,"choice":choice}))
                    })
                    .chain(
                        std::mem::take(&mut preview.rune_choices)
                            .into_iter()
                            .map(|r| json!({"rune":r})),
                    );
                let matches = page(
                    choices.filter(|c| c.to_string().to_lowercase().contains(&q)),
                    offset,
                );
                json!({"preview":preview,"choices":matches})
            }
            Self::Runes { draft, index, sort } => json!(e.rank_runes(&draft, index, &sort)?),
            Self::Stats => json!(e.stats()?),
            Self::Skills => json!(e.skills()?),
            Self::Equipment => json!(e.items()?),
            Self::Item { id, slot } => json!(e.item_tooltip(&ItemRef { id, slot })?),
            Self::Configuration { query } => {
                let config = e.configuration()?;
                let fields = config.fields.iter().filter(|f| match &query {
                    None => f.changed,
                    Some(q) => format!("{} {} {}", f.section, f.label, f.id)
                        .to_lowercase()
                        .contains(&q.to_lowercase()),
                });
                json!({"fields":page(fields.map(|f|json!(f)),offset),"modifiers":config.modifiers,"active":config.active,"sets":config.sets})
            }
            Self::Ascendancy { name } => json!(e.ascendancy(&name)?),
            Self::Allocated | Self::Passives { .. } => {
                let tree = e.tree_layout()?;
                let allocation = e.tree_allocation()?;
                let ids = match self {
                    Self::Passives { query } => e.search_nodes(&query)?,
                    _ => allocation.nodes.iter().map(|n| n.id).collect(),
                };
                let rows = ids.iter().filter_map(|id| {
                    let n = tree.nodes.iter().find(|n| n.id == *id)?;
                    let allocated = allocation.nodes.iter().find(|a| a.id == *id);
                    Some(json!({"id":id,"name":n.name,"kind":n.kind,"stats":n.stats,"ascendancy":n.ascendancy,"allocated":allocated}))
                });
                page(rows, offset)
            }
            Self::Node { id } => {
                json!({"preview":e.node_preview(id)?,"choices":e.node_choices(id)?})
            }
            Self::Gems {
                query,
                support,
                max_character_level,
            } => {
                let q = query.to_lowercase();
                if max_character_level.is_some_and(|level| !(1..=100).contains(&level)) {
                    return Err("Character level must be 1–100".into());
                }
                let legacy = e.gem_options()?.show_legacy;
                let gems = e.gem_list()?.into_iter().filter(|g| {
                    let matches = |s: &str| s.to_lowercase().contains(&q);
                    (legacy || !g.legacy)
                        && max_character_level.is_none_or(|level| g.required_level <= level)
                        && support.is_none_or(|s| g.support == s)
                        && (matches(&g.name)
                            || matches(&g.tags)
                            || g.gem_type.as_deref().is_some_and(matches)
                            || g.weapons.iter().any(|w| matches(w)))
                });
                page(gems.map(|g| json!({
                    "id":g.id,"name":g.name,"tags":g.tags,"weapons":g.weapons,"support":g.support,
                    "tier":g.tier,"required_level":g.required_level,"max_level":g.max_level
                })), offset)
            }
            Self::Gem { gem } => json!(e.gem_tooltip(&gem)?),
            Self::Supports { group } => {
                let mut ranking = e.rank_gems(group, true)?;
                ranking.gems.sort_by(|a, b| {
                    b.value
                        .unwrap_or(ranking.base)
                        .total_cmp(&a.value.unwrap_or(ranking.base))
                        .then(a.id.cmp(&b.id))
                });
                let gems = e.gem_list()?;
                let rows = ranking
                    .gems
                    .iter()
                    .filter(|g| g.can_support)
                    .filter_map(|g| {
                        let info = gems.iter().find(|info| info.id == g.id)?;
                        if info.legacy || (!info.lineage && info.tier.is_none()) {
                            return None;
                        }
                        Some(json!({"id":g.id,"value":g.value,"name":info.name,
                        "tier":info.tier,"lineage":info.lineage}))
                    });
                json!({"base":ranking.base,"field":ranking.field,"supports":page(rows,offset)})
            }
            Self::Catalog {
                slot,
                rare,
                query,
                sort,
            } => {
                let q = query.to_lowercase();
                page(
                    e.item_catalog(&slot, rare, sort.as_deref().unwrap_or("Name"))?
                        .into_iter()
                        .filter(|i| i.raw.to_lowercase().contains(&q))
                        .map(|i| json!(i)),
                    offset,
                )
            }
        })
    }
}
