# Third-party software

## Path of Building (PoE2)

`engine/pob2` is a Git submodule of
[PathOfBuildingCommunity/PathOfBuilding-PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2),
used unmodified.

Path of Building Community — Copyright (c) 2016 David Gowor — MIT License.
Its bundled components (Lua libraries, fonts, runtime DLLs) carry their own
licenses, listed in full in [engine/pob2/LICENSE.md](engine/pob2/LICENSE.md).
Notable conditions when redistributing:

- `base64.lua` is LGPL: modified copies must ship with their source.
- Bitstream Vera and Liberation fonts: modified fonts must be renamed.

## Game data

Path of Exile 2 game data in `engine/pob2` is extracted from the game by the
Path of Building project. Path of Exile is a trademark of Grinding Gear Games.
Atlasforge is not affiliated with or endorsed by Grinding Gear Games.

## Rust and JavaScript dependencies

Each dependency's license is listed in its package metadata
(`Cargo.lock`, `app/bun.lock`).
