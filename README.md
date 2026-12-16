# Atlasforge

Atlasforge is a free, open-source **Path of Exile 2 build planner for Windows**. Plan your character from campaign to endgame, compare upgrades and take your guide into the game.

**[Download for Windows x64](https://github.com/janhoff2000/poe2-atlasforge/releases/latest)** · [Report a bug or suggest a feature](https://github.com/janhoff2000/poe2-atlasforge/issues)

![Atlasforge Home showing a level 92 Knight with Sunder, equipped gear, skill groups, allocated passives and character stats](docs/screenshots/home.jpg)

## Getting started

Download the file ending in `-setup.exe`. Atlasforge includes the [Path of Building for PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2) calculation engine.

Select **Create build** to start fresh or **Open build** to load a save, PoB code or link. Atlasforge autosaves your edits and keeps original PoB saves intact.

## One build, multiple variants

Use **Variants** to keep leveling stages, budget gear and bossing setups in one build. Duplicate a variant to try changes safely. Switching variants updates your gear, runes, skills, passive tree, configuration and stats together.

Set guide levels such as **1–20** and **21–40** to combine compatible stages in one PoE2 `.build` file. Leave the levels blank to export an alternative separately.

## What you can do

| Screen | Features |
| --- | --- |
| **Home** | Review your main skill, gear, key passives and stats at a glance. |
| **Tree** | Search passives, preview stat changes and plan weapon sets. |
| **Skills & Items** | Compare supports, edit gear and runes, or paste an item from the game. |
| **Notes** | Write formatted guides. Shift + right-click a passive, gem or equipment slot to add an in-game tip. |
| **Configuration** | Apply campaign presets, adjust quest rewards and buffs, or save your own preset. |
| **Calculators** | See how your damage and defences are calculated. |
| **Compare** | Compare builds side by side and overlay matching tree versions. |
| **Optimize** | Compare ranked plans for passives and supports. Lock gems, limit tiers and opt into Lineage gems. |
| **Party** | Import a support build to see how party effects change your stats. |
| **Export build** | Share a PoB code or link, or save a guide to the detected PoE2 planner folder. |

![Atlasforge passive tree with the Knight’s allocated paths highlighted and Sunder stats on the right](docs/screenshots/passive-tree.jpg)

Atlasforge checks for updates automatically. You can also select **Check for updates** in the sidebar.

## Optimize browser smoke test

With Bun and Node.js installed, run from the repository root:

```sh
cd app
bun install --frozen-lockfile
bun x playwright install chromium
bun run smoke:optimize
```

On Linux with system Chromium and its libraries already installed, you can skip the browser download and run `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium bun run smoke:optimize` from `app/`.

Playwright starts Vite on port 1420 or reuses the local server there outside CI. Each viewport opens one synthetic build in the real React UI with Tauri IPC mocked in the test page. The test switches Optimize from Extend to Refine and checks that Maximum refunds replaces Points to spend. It does not run the Rust optimizer. The 1280×820 and 900×600 PNGs are attached to the test results under `app/test-results/`. Copy them before the next run.

---

Atlasforge is in early development and is not affiliated with Grinding Gear Games or the Path of Building Community.

[MIT license](LICENSE) · [Third-party credits and licenses](THIRD_PARTY.md)
