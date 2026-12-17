use serde::{Deserialize, Serialize};

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct BaseDetails {
    pub name: String,
    pub category: String,
    pub requirements: Requirements,
    pub implicits: Vec<String>,
    pub physical_dps: Option<f64>,
    pub attacks_per_second: Option<f64>,
    pub reload_seconds: Option<f64>,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Requirements {
    pub level: u32,
    pub str: u32,
    pub dex: u32,
    pub int: u32,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct AscendancyNode {
    pub id: u32,
    pub name: String,
    pub kind: String,
    pub stats: Vec<String>,
    pub allocated: bool,
    pub linked: Vec<u32>,
    pub unlock: Vec<u32>,
    pub choices: Vec<crate::NodeChoice>,
    pub exclusive_options: Vec<u32>,
    pub granted_skills: Vec<GrantedSkill>,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct GrantedSkill {
    pub id: String,
    pub name: String,
    pub level: Option<u32>,
}

#[derive(Deserialize, Serialize)]
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Rotation {
    /// Repeat the steps in order for this many cycles (1 to 1000).
    pub cycles: u32,
    pub steps: Vec<RotationStep>,
    /// Permanent enemy conditions. Other supported conditions start off.
    pub initial: Option<Vec<Ailment>>,
}

#[derive(Deserialize, Serialize)]
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct RotationStep {
    pub group: u32,
    pub skill: u32,
    pub uses: u32,
    /// Additional delay on entry from a different skill, excluding ammo reload.
    pub switch_seconds: Option<f64>,
    /// For cooldown skills, supply the time occupied per use to allow other skills during recovery.
    pub action_seconds: Option<f64>,
    pub applies: Option<Application>,
    /// Components of the same use. The first component supplies timing.
    pub components: Vec<HitComponent>,
}

#[derive(Deserialize, Serialize)]
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Application {
    pub ailment: Ailment,
    /// Assumed guaranteed application after each use.
    pub seconds: f64,
}

#[derive(Clone, Copy, PartialEq, Eq, Ord, PartialOrd, Deserialize, Serialize)]
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields, rename_all = "snake_case")]
pub enum Ailment {
    Shocked,
    Ignited,
    Chilled,
    Frozen,
    Electrocuted,
}

#[derive(Deserialize, Serialize)]
#[cfg_attr(feature = "schemars", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct HitComponent {
    /// Zero-based index from skills. Defaults to the draft selection.
    pub stat_set: Option<u32>,
    pub part: Option<u32>,
    pub hits: u32,
    /// Expected fraction of hits connecting, from zero to one.
    pub overlap: f64,
    pub requires: Option<Ailment>,
}

#[derive(Serialize, Default)]
pub struct RotationResult {
    pub seconds: f64,
    pub reload_seconds: f64,
    pub switch_seconds: f64,
    pub cooldown_wait_seconds: f64,
    pub damage: f64,
    pub sustained_hit_dps: f64,
    pub steps: Vec<StepResult>,
}

#[derive(Serialize, Default)]
pub struct StepResult {
    pub name: String,
    pub uses: u32,
    pub damage: f64,
    pub components: Vec<ComponentResult>,
}

#[derive(Serialize, Default)]
pub struct ComponentResult {
    pub active_uses: u32,
    pub damage: f64,
    pub sustained_hit_dps: f64,
    pub samples: Vec<HitSample>,
}

#[derive(Serialize)]
pub struct HitSample {
    #[serde(flatten)]
    pub profile: HitProfile,
    pub effective_hit_dps: f64,
    pub active: bool,
    pub effective_damage_per_use: f64,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct HitProfile {
    pub name: String,
    pub conditions: Vec<Ailment>,
    pub damage_per_use: f64,
    pub pob_hit_dps: f64,
    pub uses_per_second: f64,
    pub cooldown_seconds: f64,
    pub reload_seconds: f64,
    pub magazine: Option<f64>,
}

use crate::{Error, Result};
use std::collections::{BTreeMap, HashMap};

fn invalid(message: &str) -> Error {
    Error::Lua(message.to_owned())
}

impl ComponentResult {
    fn lookup(
        &mut self,
        component: &HitComponent,
        conditions: &[Ailment],
        remaining: &mut usize,
        sample: impl FnOnce() -> Result<HitProfile>,
    ) -> Result<&HitSample> {
        if let Some(index) = self
            .samples
            .iter()
            .position(|s| s.profile.conditions == conditions)
        {
            return Ok(&self.samples[index]);
        }
        *remaining = remaining
            .checked_sub(1)
            .ok_or_else(|| invalid("Rotation exceeds 128 distinct PoB samples"))?;
        let profile = sample()?;
        if !profile.uses_per_second.is_finite()
            || profile.uses_per_second <= 0.
            || !profile.damage_per_use.is_finite()
        {
            return Err(invalid("PoB returned an invalid rate or damage"));
        }
        let active = component.requires.is_none_or(|a| conditions.contains(&a));
        let hits = if active {
            f64::from(component.hits) * component.overlap
        } else {
            0.
        };
        self.samples.push(HitSample {
            effective_hit_dps: profile.pob_hit_dps * hits,
            effective_damage_per_use: profile.damage_per_use * hits,
            active,
            profile,
        });
        Ok(self.samples.last().unwrap())
    }
}

#[derive(Default)]
struct Magazine {
    loaded: Option<(u32, u32)>,
    bolts: f64,
}

impl Magazine {
    fn prepare(&mut self, key: (u32, u32), profile: &HitProfile) -> Result<f64> {
        let Some(size) = profile.magazine else {
            return Ok(0.);
        };
        if size < 1. || !size.is_finite() {
            return Err(invalid("Invalid magazine size"));
        }
        if self.loaded != Some(key) {
            self.bolts = size;
            if self.loaded.replace(key).is_some() {
                return Ok(profile.reload_seconds);
            }
        } else if self.bolts < 1. {
            self.bolts += size;
            return Ok(profile.reload_seconds);
        }
        Ok(0.)
    }
}

impl Rotation {
    pub(crate) fn simulate(
        &self,
        mut sample: impl FnMut(&RotationStep, &HitComponent, &[Ailment]) -> Result<HitProfile>,
    ) -> Result<RotationResult> {
        if !(1..=1000).contains(&self.cycles) || !(1..=16).contains(&self.steps.len()) {
            return Err(invalid("Expected 1–1000 cycles of 1–16 steps"));
        }
        let mut expires = BTreeMap::new();
        for condition in self.initial.iter().flatten() {
            expires.insert(*condition, f64::INFINITY);
        }
        let mut result = RotationResult::default();
        let mut uses = 0;
        for step in &self.steps {
            if !(1..=1000).contains(&step.uses)
                || !(1..=8).contains(&step.components.len())
                || step
                    .switch_seconds
                    .is_some_and(|v| !(0.0..=600.).contains(&v))
                || step
                    .action_seconds
                    .is_some_and(|v| !(0.001..=600.).contains(&v))
                || step.applies.as_ref().is_some_and(|a| {
                    !(0.001..=600.).contains(&a.seconds) || expires.contains_key(&a.ailment)
                })
            {
                return Err(invalid("Use 1–1000 uses, 1–8 components and valid durations up to 600s. Do not apply a permanent ailment."));
            }
            uses += step.uses * self.cycles;
            let mut components = Vec::new();
            for component in &step.components {
                if !(1..=1000).contains(&component.hits) || !(0.0..=1.).contains(&component.overlap)
                {
                    return Err(invalid("Expected 1–1000 hits and overlap from 0 to 1"));
                }
                components.push(ComponentResult::default());
            }
            result.steps.push(StepResult {
                name: String::new(),
                uses: step.uses * self.cycles,
                damage: 0.,
                components,
            });
        }
        if uses > 100_000 {
            return Err(invalid("Rotation exceeds 100000 uses"));
        }
        let mut ready = HashMap::new();
        let mut previous = None;
        let mut magazine = Magazine::default();
        let mut remaining = 128;
        let mut conditions = Vec::new();
        for _ in 0..self.cycles {
            for (step, row) in self.steps.iter().zip(&mut result.steps) {
                let key = (step.group, step.skill);
                if previous.is_some_and(|last| last != key) {
                    let delay = step.switch_seconds.unwrap_or_default();
                    result.seconds += delay;
                    result.switch_seconds += delay;
                }
                previous = Some(key);
                for _ in 0..step.uses {
                    let wait = (ready.get(&key).copied().unwrap_or(0_f64) - result.seconds).max(0.);
                    result.cooldown_wait_seconds += wait;
                    result.seconds += wait;
                    let update_conditions = |conditions: &mut Vec<Ailment>, time: f64| {
                        conditions.clear();
                        conditions.extend(
                            expires
                                .iter()
                                .filter_map(|(a, end)| (*end > time).then_some(*a)),
                        );
                    };
                    update_conditions(&mut conditions, result.seconds);
                    let first = &step.components[0];
                    let timing =
                        row.components[0].lookup(first, &conditions, &mut remaining, || {
                            sample(step, first, &conditions)
                        })?;
                    let reload = magazine.prepare(key, &timing.profile)?;
                    result.seconds += reload;
                    result.reload_seconds += reload;
                    update_conditions(&mut conditions, result.seconds);
                    let timing = &row.components[0]
                        .lookup(first, &conditions, &mut remaining, || {
                            sample(step, first, &conditions)
                        })?
                        .profile;
                    if timing.magazine.is_some() {
                        magazine.bolts -= 1.;
                    }
                    if row.name.is_empty() {
                        row.name.clone_from(&timing.name);
                    }
                    let duration = step.action_seconds.unwrap_or(1. / timing.uses_per_second);
                    ready.insert(key, result.seconds + timing.cooldown_seconds);
                    for (component, part) in step.components.iter().zip(&mut row.components) {
                        let hit = part.lookup(component, &conditions, &mut remaining, || {
                            sample(step, component, &conditions)
                        })?;
                        let damage = hit.effective_damage_per_use;
                        part.active_uses += u32::from(hit.active);
                        part.damage += damage;
                        row.damage += damage;
                    }
                    result.seconds += duration;
                    if let Some(app) = &step.applies {
                        expires.insert(app.ailment, result.seconds + app.seconds);
                    }
                }
            }
        }
        for step in &mut result.steps {
            result.damage += step.damage;
            for part in &mut step.components {
                part.sustained_hit_dps = part.damage / result.seconds;
            }
        }
        result.sustained_hit_dps = result.damage / result.seconds;
        Ok(result)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn switches_reload_and_cooldowns_advance_the_ailment_clock() {
        let plan: Rotation = serde_json::from_value(json!({
            "cycles":2,
            "steps":[
                {"group":0,"skill":0,"uses":1,"action_seconds":0.5,
                 "applies":{"ailment":"shocked","seconds":2.0},
                 "components":[{"hits":1,"overlap":1.0}]},
                {"group":1,"skill":0,"uses":2,"switch_seconds":0.25,
                 "components":[{"hits":2,"overlap":0.75,"requires":"shocked"}]}
            ]
        }))
        .unwrap();
        let result = plan
            .simulate(|step, _, conditions| {
                Ok(HitProfile {
                    name: format!("group {}", step.group),
                    conditions: conditions.to_vec(),
                    damage_per_use: 10.,
                    pob_hit_dps: 10.,
                    uses_per_second: 1.,
                    cooldown_seconds: if step.group == 0 { 6. } else { 0. },
                    reload_seconds: 1.,
                    magazine: Some(2.),
                })
            })
            .unwrap();
        assert_eq!(result.reload_seconds, 3.);
        assert_eq!(result.switch_seconds, 0.5);
        assert_eq!(result.cooldown_wait_seconds, 2.25);
        assert_eq!(result.seconds, 10.75);
        assert_eq!(result.steps[1].components[0].active_uses, 2);
        assert_eq!(result.damage, 50.);
        assert_eq!(result.sustained_hit_dps, 50. / 10.75);
    }
}
