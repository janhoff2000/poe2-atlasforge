use crate::Result;
use atlasforge_core::{ConfigEdit, Engine, ItemEdit, SkillEdit};
use schemars::JsonSchema;
use serde::Deserialize;
use serde_json::{json, Value};
use std::{path::PathBuf, sync::Arc};

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, tag = "type", rename_all = "snake_case")]
pub enum Change {
    ResetTree,
    GemOptions {
        options: atlasforge_core::GemOptions,
    },
    Party {
        edit: atlasforge_core::PartyEdit,
    },
    Calculation {
        field: String,
        value: String,
    },
    Class {
        class_id: u32,
        ascendancy: Option<String>,
    },
    Level {
        level: u32,
    },
    ToggleNode {
        id: u32,
        choice: Option<u32>,
    },
    Skill {
        edit: SkillEdit,
    },
    Item {
        edit: ItemEdit,
    },
    Configuration {
        edit: ConfigEdit,
    },
}

impl Change {
    fn apply(self, e: &mut Engine) -> Result<Value> {
        match self {
            Self::ResetTree => {
                e.reset_tree()?;
            }
            Self::GemOptions { options } => {
                e.set_gem_options(&options)?;
            }
            Self::Party { edit } => {
                e.party(edit)?;
            }
            Self::Calculation { field, value } => e.edit_calcs(&field, &value)?,
            Self::Class {
                class_id,
                ascendancy,
            } => {
                e.change_class(class_id, ascendancy.as_deref())?;
            }
            Self::Level { level } => e.set_level(level)?,
            Self::ToggleNode { id, choice } => {
                let result = e.toggle_node(id, choice)?;
                if !result.changed {
                    return Err(json!(result).to_string().into());
                }
            }
            Self::Skill { edit } => {
                let result = e.edit_skills(&edit)?;
                if !result.changed {
                    return Err(result
                        .message
                        .unwrap_or_else(|| "Skill unchanged".into())
                        .into());
                }
            }
            Self::Item { edit } => {
                let result = e.edit_items(&edit)?;
                if !result.changed {
                    return Err(result
                        .message
                        .unwrap_or_else(|| "Item unchanged".into())
                        .into());
                }
                return Ok(json!(result));
            }
            Self::Configuration { edit } => e.edit_configuration(&edit)?,
        }
        Ok(json!({"changed":true}))
    }
}

pub fn summary(e: &mut Engine) -> Result<Value> {
    let stats = e.stats()?;
    let skills = e.skills()?;
    let gear = e.items()?;
    let display = stats
        .display
        .iter()
        .map(|s| (&s.key, s.value))
        .collect::<std::collections::BTreeMap<_, _>>();
    let groups = skills
        .groups
        .iter()
        .enumerate()
        .map(|(index, group)| {
            let gems = group.gems.iter().map(|gem| {
            json!({"name":gem.name,"level":gem.level,"quality":gem.quality,"enabled":gem.enabled})
        }).collect::<Vec<_>>();
            json!({"group":index,"enabled":group.enabled,"label":group.display_label,"gems":gems})
        })
        .collect::<Vec<_>>();
    let slots = gear
        .slots
        .iter()
        .map(|s| (&s.name, s.item.as_ref().map(|i| (i.id, &i.name))))
        .collect::<std::collections::BTreeMap<_, _>>();
    Ok(
        json!({"character":stats.character,"stats":display,"points":e.tree_allocation()?.points,
        "main_group":skills.main_group,"groups":groups,"spirit":skills.spirit,"slots":slots}),
    )
}

pub struct Original {
    pub path: PathBuf,
    pub xml: String,
}

pub struct Draft {
    pub original: Option<Arc<Original>>,
    pub xml: String,
    pub summary: Value,
}

impl Draft {
    pub fn capture(e: &mut Engine, original: Option<Arc<Original>>) -> Result<Self> {
        Ok(Self {
            original,
            xml: e.snapshot_xml()?,
            summary: summary(e)?,
        })
    }

    pub fn branch(&self, e: &mut Engine, changes: Vec<Change>) -> Result<(Self, Vec<Value>)> {
        if !(1..=64).contains(&changes.len()) {
            return Err("Use 1 to 64 changes".into());
        }
        e.load_xml(&self.xml, "Draft")?;
        let mut results = Vec::new();
        for (index, change) in changes.into_iter().enumerate() {
            results.push(
                change.apply(e).map_err(|err| {
                    format!("Change {} failed. Batch discarded. {err}", index + 1)
                })?,
            );
        }
        let xml = e.snapshot_xml()?;
        e.load_xml(&xml, "Draft")?;
        Ok((
            Self {
                original: self.original.clone(),
                xml,
                summary: summary(e)?,
            },
            results,
        ))
    }
}
