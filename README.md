# Atlasforge — Path of Exile 2 Build Planner

**PoE2 Atlasforge** is an open-source build planner and optimizer for Path of Exile 2:
a modern, fast desktop app built on the calculation engine of
[Path of Building (PoE2)](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2).

> Early development. Not affiliated with Grinding Gear Games or the Path of Building Community.

## How it works

```
app/                  Desktop app: Tauri (Rust) + React/TypeScript UI
crates/atlasforge-core  Rust: runs PoB's Lua engine headless (via mlua/LuaJIT)
crates/atlasforge-mcp   Local stdio server for AI assistants
engine/pob2/          Git submodule: PathOfBuilding-PoE2, unmodified
tests/reference/      Builds saved by PoB, used to check our numbers match
```

Atlasforge does not re-implement Path of Exile 2's mechanics. It embeds Path of
Building's engine unchanged, so every upstream fix and new league mechanic
arrives with a submodule update. The desktop app and MCP server use the same Rust engine.

## Building a Windows installer

From the repository root with the PoB submodule initialized, Rust, Bun and the
Windows Tauri build prerequisites installed, run in PowerShell

```powershell
Set-Location app
bun install --frozen-lockfile
bun tauri build
```

Share the `*-setup.exe` in `target/release/bundle/nsis` under the repository root.
The installer includes the PoB engine, data and artwork. The first build may
download the NSIS tools. Setup may need internet access to install WebView2.

For a portable copy on Windows with WebView2 installed, run this from the
repository root after a fresh Tauri build

```powershell
tar.exe -a -cf target/release/bundle/Atlasforge-portable.zip -C target/release atlasforge-app.exe LICENSE pob2
```

Extract the entire ZIP before starting `atlasforge-app.exe`. Keep the `pob2`
directory beside the executable. Development builds still use the checkout
or `ATLASFORGE_ENGINE_DIR`.

## Updating Atlasforge on Windows

Install version 0.1.1 or later with the full setup once. Version 0.1.0 and
portable copies need a manual upgrade. The installed app checks GitHub Releases
when it starts and every six hours until an update is available. You can also
select **Check for updates** in the sidebar. **Download** stages the update
while you work. **Later** collapses the notice. **Restart & update** waits for
queued edits to finish, runs setup and relaunches the app.

The app downloads a signed installer without PoB and a signed file index.
It reuses matching local files and requests only the compressed ranges for
changed or missing files from `engine.pack`. Each release uses a complete
engine directory, so deleted files disappear and users can skip versions.
The installed version stays active until setup finishes. The updater verifies
the release version, both signatures, the installer hash and each engine file.
If a proxy blocks range requests, use the full setup.

### Publishing a release

Releases are signed locally by default. The optional GitHub workflow targets
the public repository configured in `app/src-tauri/tauri.conf.json`.
To opt into cloud signing, set the Actions variable `ATLASFORGE_CI_SIGNING`
to `enabled` and store the private key matching the embedded
public key in the Actions secret `TAURI_SIGNING_PRIVATE_KEY`. If encrypted,
also set `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Keep a secure backup outside
the repository. Losing the key breaks the update path for installed copies.
Tauri update signatures are separate from Windows publisher certificates.

1. Set the same new version in `Cargo.toml`, `app/package.json` and
   `app/src-tauri/tauri.conf.json`. Run `bun scripts/verify.ts` and include
   the refreshed `Cargo.lock` when committing. Use a new version even for
   engine-only changes. Never replace a published version's files.
2. With local signing, run the commands below and attach the files in
   `target/releases/<version>` to a draft release tagged `v<version>` at the
   matching commit. With cloud signing, push that tag. The Windows workflow checks
   the build, generates both installers, signs the update files, verifies
   them and creates a draft GitHub release.
3. Check the draft, test the full setup, then publish as the latest stable
   release. Keep all assets attached. Direct new users to
   `Atlasforge-<version>-setup.exe`. The smaller `update.exe` requires files
   staged by the running app.

To generate and validate the same files locally, run from the repository root.
The signer uses `~/.tauri/atlasforge.key` or `TAURI_SIGNING_PRIVATE_KEY_PATH`.

```powershell
bun scripts/package-release.ts
bun scripts/sign-release.ts
$version = (Get-Content app/package.json -Raw | ConvertFrom-Json).version
$env:ATLASFORGE_TEST_RELEASE = (Resolve-Path "target/releases/$version").Path
cargo test --release -p atlasforge-app updates::tests::release_round_trip
```

## Saving builds

Creating a character or importing a code immediately saves an XML file in
`Documents\Atlasforge\Builds`. Edits to Atlasforge builds autosave there. Repeated names
get a number, such as `Warrior (2)`. The blank startup character gets a file on its first edit.
Editing a Path of Building save creates an Atlasforge copy on the first change.
Use **Open Build** to reopen a file or move it to the Recycle Bin.

## Optimizing a build

Open **Optimize** from the sidebar, Tree or Skills. Pick the main skill in **Stats for**
and set up the fight in Configuration. Choose up to three numeric PoB outputs. For
example, balance Combined DPS, effective hit pool and area radius when the skill
has an area. Radius measures coverage. PoB's damage figure depends on the configured
fight and hit count.

The optimizer ranks changes by summing each weight times the change divided by the
larger of 1 and the absolute starting value. Minimize reverses the sign. The search
tries ordinary connected passive paths from the current allocation, including their
travel cost, plus compatible main-group supports. It can combine separate branches
and counts shared nodes once. Attribute travel follows PoB's current default.
Choose a passive strategy under **Search scope**.

| Strategy | Point budget | What changes |
| --- | --- | --- |
| Extend | Maximum additional points | Keeps all current allocations. |
| Refine | Maximum nodes to refund | PoB scores eligible branches by the relative change per refunded node. The search tries replacements for the weakest branches within the budget. |
| Rebuild | Full available budget at the current level | Replans the selected allocation in a single search, including existing points that can be refunded. |

Use **Configuration → Passive point budget → Manual** to enter your total passive
points and the maximum per weapon set, including spent points. The same editor is
available under **Optimize → Configure points**. Weapon set points count toward
the total. If you have 50 total and have spent 46, Extend can spend up to 4 more
shared points. Lowering a limit leaves the tree intact. Choose **PoB estimate**
to clear the override. Atlasforge saves the totals with the character in an
Atlasforge-specific XML section. Other editors may discard it when resaving.

Under Refine or Rebuild, open **Choose passives**. Opening the picker leaves
your selection unchanged. **Single node** protects one allocated node. For a
subtree, choose **Branch** and click the first allocated node after the fork.
Green shows the root and every allocated node PoB identifies as dependent on it.
Nodes with a second route may stay unlocked. Confirm the highlighted selection
with **Lock** or cancel to keep your previous selection. Paths to protected
nodes stay connected. Locks last while Optimize is open. Class,
ascendancy, equipment and active skills always stay fixed. Sockets, special choices
and jewel jumps stay protected. Enable **Replace removable supports** to choose
individual supports to keep. The support count excludes protected gems.

Previews compare against the original build. Green marks additions and red marks
refunds. Review the list for changes to a node's weapon set. Only plans improving
the weighted score are offered. Large searches try full-budget combinations early
and may leave points unused. Refine chooses a refund set heuristically, so it
cannot certify the best possible rerouting across all refund choices.

Choose shared points, specialize the main skill's weapon set or choose **Both sets**.
For both sets, choose a second enabled skill on the opposite set. The same goals are
scored separately for each skill, giving their relative changes equal weight. The
search compares shared paths with branches specific to sets 1 and 2. A plan with
two shared nodes and three new nodes per set can cost just five points. Existing
allocations stay in place. Support edits affect the entire main skill group.

Small searches can enumerate every combination in the eligible pool. Larger ones
use beam search, keeping high-scoring paths and alternatives from different branches.
The time budget limits candidate evaluation. Setup and the last calculation can add
time. Choose a budget from one second to one hour. **Try every eligible combination**
starts with guided search for up to 35% of the budget, capped at 10 seconds. It then
checks the remaining combinations until completion, cancellation or timeout.
Both phases share results, so PoB scores each combination at most once per search.
The pool uses PoB paths and compatible default-level support gems.
It excludes conflicts with kept supports, incompatible gem families and excess
Lineage copies. The search checks Spirit and support requirements in PoB.
Results show the number tested and whether the search was exhaustive. Completion
applies only to this pool and the selected goals at the current level. Preview
the proposed nodes on the tree and check socket availability, requirements and level
before applying. PoB recalculates on apply, including changes to automatic level.

The MCP tool `optimize_build` accepts the same goals and budgets. It returns a
separate winning draft when it finds an improvement. Its `support_ids` option can
limit the search to specific gems. Set `strategy` to `extend` (default), `refine`
or `rebuild`. Supply `points` as the addition or refund limit, or 0 for Rebuild
where the engine determines the budget. Pass `locked_nodes` and `locked_branches`
as allocated passive ID arrays and `locked_supports` as zero-based positions in
the main group's full gem list. Include locks on each call. The plan's `refunded`
and `nodes` list the changes. Pass `other_group` as a zero-based group index
for joint passives and omit `weapon_set`. Baseline and result values contain all
main skill goals followed by the goals for the second skill. Set `exhaustive` to
true for enumeration and check `search.exhaustive` for completion. Allow for client
timeouts when setting `time_ms` (250 to 3600000).

## Using an AI assistant

From the repository root, build the server and register it once with Codex.

```powershell
cargo build --release -p atlasforge-mcp
New-Item -ItemType Directory -Force .\target\mcp | Out-Null
Copy-Item .\target\release\atlasforge-mcp.exe .\target\mcp\atlasforge-mcp.exe
codex mcp add atlasforge -- (Resolve-Path .\target\mcp\atlasforge-mcp.exe).Path
codex mcp get atlasforge
```

The separate copy keeps Windows from locking Cargo's executable during builds.
After rebuilding, close clients using the server and repeat the copy to update it.
For another MCP client, choose stdio and supply the absolute path to the executable.
Keep the PoB checkout in place or set `ATLASFORGE_ENGINE_DIR` to its absolute path.
Start a new chat with the server enabled. Try asking it to

- “Open my Warrior, find out why I die so quickly and compare two defensive upgrades at the same level.”
- “Make an unarmed Warrior. Check which skills work, plan the tree, choose supports and gear, then ask me to save it.”
- “Compare this ring against both equipped rings. Tell me what I would lose.” Paste the in-game item text with the question.

The client can read both build libraries and send tool results to its model provider.
The server runs locally and needs no model API key. It works on snapshots, so reopen
a save in the assistant to pick up later desktop edits. Each edit produces a draft
that lasts for the connection. Ask to **update the original** to apply a batch of
changes in place. The Windows prompt identifies the exact Atlasforge or Path of
Building file. If it changed since the assistant opened it, the update stops.
Reopen the build in the desktop app after approval to load the edits.
For new builds or an explicit **save a copy** request, approving the prompt creates
an `AI - …` file. Refresh the desktop build list to open it.

PoB calculates the comparisons. The model chooses what to try and may miss constraints.
Review the main skill, item requirements, points, Spirit and configuration before using a build.
Run `codex mcp remove atlasforge` to disconnect it.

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
