# Reference builds

Each `.xml` file here is a build saved by the real Path of Building (PoE2) app.
PoB stores its own calculated results inside the file (`<PlayerStat>` entries),
and `cargo test -p atlasforge-core --release` checks that Atlasforge's embedded
engine produces the same numbers.

## Adding a build

1. In Path of Building (PoE2), open the build and save it.
2. Copy the `.xml` file from `Documents\Path of Building (PoE2)\Builds\` into this folder.
   Use a short descriptive name, e.g. `monk-invoker-tempest-flurry.xml`.
3. Run the tests.

## Personal builds

Builds in `local/` are tested too, but `local/` is git-ignored. Put your own characters
there: a saved build can contain your character and account names, and this repository
is public.

## PoB version

Save builds with the same PoB version as the `engine/pob2` submodule. It follows PoB's
`master` branch, so that is the current release, the one the PoB installer gives you.
A build saved by another version can differ because upstream changed a calculation or
the game data, not because Atlasforge is wrong. PoB's `dev` branch can differ a lot
from the release even when both show the same version number.

After a submodule update, open each reference build in the new PoB release and save it
again (Ctrl+S saves even without changes), so its saved numbers come from that version.

Cover different archetypes: attack, spell, minion, DoT, totem, energy shield, life.
