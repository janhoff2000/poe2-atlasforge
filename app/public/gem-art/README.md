# Gem art

Images in this folder are © Grinding Gear Games, the makers of Path of Exile 2. They are not
covered by this project's MIT licence.

`support/` holds the support gems' icons, which Path of Building does not ship. They come from
[RePoE](https://repoe-fork.github.io/poe2/), which publishes them from the game's data; this
project never reads game files itself. Lineage supports, which have no icon in the game, use the
picture of their gem.

Refresh them after a game patch, once RePoE has caught up:

```powershell
cd app; bun run fetch-gem-art
```

`src/skills/support-icons.json` maps each gem's game id to its file here.
