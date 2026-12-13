# Atlasforge — Path of Exile 2 Build Planner

**PoE2 Atlasforge** is an open-source build planner and optimizer for Path of Exile 2:
a modern, fast desktop app built on the calculation engine of
[Path of Building (PoE2)](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2).

> Early development. Not affiliated with Grinding Gear Games or the Path of Building Community.

## How it works

```
app/                  Desktop app: Tauri (Rust) + React/TypeScript UI
crates/atlasforge-core  Rust: runs PoB's Lua engine headless (via mlua/LuaJIT)
engine/pob2/          Git submodule: PathOfBuilding-PoE2, unmodified
tests/reference/      Builds saved by PoB, used to check our numbers match
```

Atlasforge does not re-implement Path of Exile 2's mechanics. It embeds Path of
Building's engine unchanged, so every upstream fix and new league mechanic
arrives with a submodule update. Atlasforge adds a new interface, and later
build optimization and an MCP server for AI assistants.

## Getting started (Windows)

Install once:

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--passive --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install --id Rustlang.Rustup -e
winget install --id Oven-sh.Bun -e
```

Then:

```powershell
git clone --recurse-submodules <this repository>
cd poe2-atlasforge
cargo run -p atlasforge-core --release --example probe   # engine check: timings, memory, stats
cargo test -p atlasforge-core --release                   # reference tests
cd app
bun install
bun tauri dev                                             # run the desktop app
```

## Updating Path of Building

The submodule follows PoB's `master` branch (set in `.gitmodules`), so this moves to the
latest release. It is a shallow clone, and a shallow clone only fetches the branch GitHub
marks as default, which for PoB is `dev`. The first command lets it fetch `master` too;
it is needed once per clone:

```powershell
git -C engine/pob2 remote set-branches origin master
git submodule update --remote engine/pob2
cargo test -p atlasforge-core --release
```

## License

MIT, see [LICENSE](LICENSE). Path of Building and its bundled components keep their
own licenses, see [THIRD_PARTY.md](THIRD_PARTY.md).
