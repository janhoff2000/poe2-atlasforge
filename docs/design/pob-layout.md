# The layout PoB users already know

Notes from Path of Building Community (PoE2) 0.25.0, taken 2026-12-13.
Screenshots are in `pob-screens/` (local only, not in git).

Atlasforge keeps this skeleton so PoB users find everything where they expect it,
and fixes how it looks and reads.

## Skeleton (the same on every tab)

```
+---------------------------------------------------------------------------------+
| Back  Save  Save as  Build name | Points 48/123  Asc 2/8 | Level 39 +- Class Ascendancy Loadout |
+------------------+--------------------------------------------------------------+
| Tabs (3 rows)    |                                                              |
| Main skill  v    |                                                              |
| Skill part  v    |                    Tab content                               |
| Mode        v    |                                                              |
|------------------|                                                              |
| Stat list        |                                                              |
| (always visible, |                                                              |
|  coloured labels,|                                                              |
|  grouped)        |                                                              |
|------------------|                                                              |
| Warnings         |                                                              |
| Update  Options  |  (Tree tab only: bottom toolbar: spec, compare, reset,       |
| About   Version  |   version, search, node power)                               |
+------------------+--------------------------------------------------------------+
```

- **Top bar:** build file actions, the build name, passive point counters (normal,
  weapon-set and ascendancy points, red when overspent), then the character: level
  stepper, class, ascendancy, and the loadout/set picker.
- **Left column (about 235 px, fixed):** tab buttons, the main skill picker (skill, part,
  mode), then the stat list. The stat list never leaves the screen; it is the heart of
  PoB. Labels carry the game colours (Str red, Dex green, Int blue, life red, mana blue,
  each element its own colour), values are white, negative or bad values red. Stats come
  in groups: attributes, EHP and max hits, spirit, life, mana, evasion, armour,
  resistances, movement.
- **Tabs:** Tree, Skills, Items, Calcs (main work); Import/Export, Notes, Configuration
  (setup); Party, Compare (extras).

## Tabs

| Tab | What is in it |
| --- | --- |
| Tree | The passive tree fills the whole content area. Class portraits ring the tree. Bottom toolbar: tree spec, compare, reset, version, search, show node power. |
| Skills | Skill sets, a list of socket groups (active one marked), gem editor for the selected group, gem options (sort by DPS, default level and quality). |
| Items | Equipment slots as a column of dropdowns (weapons, armour, jewellery, charms, flasks), item sets, a searchable database of uniques and rare templates, and an item editor: modifiers with roll sliders, the in-game style tooltip, and below it "equipping this item will give you": every stat change in green or red. |
| Calcs | A dense dashboard of bordered boxes in three columns. Left: skill details, damage taken, EHP, max hit, DoTs. Middle: attributes, life, mana, spirit, energy shield, ward. Right: resists, armour, evasion, avoidance (block, dodge, deflection), flasks, charms, rage. Each box border has its stat's colour. Every number can be broken down. |
| Configuration | Long forms of checkboxes and number fields in boxes: general, in combat (charges, buffs), for effective DPS (enemy conditions), skill options, enemy stats, custom modifiers, quest rewards. Searchable. |
| Import/Export | Import a character from the PoE account, share a build code, export to the in-game build planner. |
| Compare | Pick or import a second build and compare against it. |

## What to keep

- The skeleton above: top character bar, fixed left stat column, one content area per tab.
- The tab names and their order. Users talk about "the Calcs tab", "the Items tab".
- PoB's stat colours and groups (we already get both from the engine).
- Green and red stat changes when hovering an item or node. This is how people decide.
- The tree as a full-bleed canvas.

## What to fix

- Tabs as a 3-row grid of equal buttons: no hierarchy between main work and setup.
- Everything is the same tiny size and weight; nothing says what matters most.
- Dropdowns for everything, even level (a stepper) and main skill.
- Lots of dead space (Skills, Compare) next to cramped boxes (Calcs, Configuration).
- Underlined values, hard borders around every box, bitmap-looking text.
- Labels right-aligned to a ragged edge; numbers not in tabular columns.
