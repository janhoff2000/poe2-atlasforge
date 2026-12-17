# Planning with the Wraeforge MCP

## Connect on Windows

Existing `atlasforge` connections can keep their name. New setups use `wraeforge`. Both launch `atlasforge-mcp.exe` for compatibility. Keep only one entry and check its path if you reinstall.

Install Wraeforge, then open **AI assistants** in the sidebar. Select Codex, Claude Desktop, Claude Code or Gemini CLI. The guide uses the actual installation path and supplies the command or configuration for that client. If you already registered a development build, edit its command to use the installed executable.

The assistant starts the local server over standard input and output. Wraeforge can stay closed while you plan. No startup task or listening port is needed. Connect only a client you trust with your builds. Open Wraeforge before asking to save. Review the file and character in the app, then choose **Save build** to keep your current view or **Save and open** to switch to the new copy. **Replace build** refreshes the current build in place when it matches the saved file. Cancel or press Escape to decline. Requests expire after two minutes. To disconnect, remove the server from the client.

Close connected assistants before updating Wraeforge so Windows can replace the server. Reopen them afterward. The installed path stays the same.

See the setup references for [Codex](https://developers.openai.com/codex/mcp/), [Claude Desktop](https://modelcontextprotocol.io/docs/develop/connect-local-servers), [Claude Code](https://code.claude.com/docs/en/mcp) and [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/).

## Work with drafts

Start or open a draft with `start_build`. Use the returned `draft_id` throughout. Inspection and simulation do not create or save drafts. Each successful `edit_build` returns a new draft ID.

## Find valid edits

`edit_build` describes its change variants inline. If a client abbreviates the schema, call `edit_schema` with `{}` to list change types and then with `{"change_type":"skill"}` to see the exact fields for each skill edit.

## Inspect a draft

`inspect_batch` accepts 1–16 views and returns an ordered array. Each entry contains either `data` or `error`. Use `inspect_build` with a single `view` and the returned `next_offset` for later pages.

```json
{
  "draft_id": 1,
  "views": [
    {"type":"gems","query":"Shockburst","max_character_level":31},
    {"type":"bases","slot":"Weapon 1","query":"Crossbow"},
    {"type":"ascendancy","name":"Knight"},
    {"type":"skills"}
  ]
}
```

- Gem search uses PoB's character requirement at the cutting tier for active gems and level one for supports. The minimum character level is one. Support drop tiers are separate from equip requirements.
- Base results describe normal items at zero quality. Use the returned `name` for crafting. Attack rate is attacks per second. Reload time is in seconds.
- Use ascendancy names from `classes`. Follow `linked` from the start node for alternative routes. Check `unlock` for additional constraints, `choices` for selectable variants and `exclusive_options` for mutually exclusive node IDs. Inspect a specific node for the current draft's path cost.

## Compare a payoff skill with and without setup

Call `simulate_rotation` using the zero-based group, skill, stat set and part indices from the skills view. In this example group 0 applies shock and group 1 fires Shockburst Shards. Substitute your actual indices. The assumed shock duration, pulse count and overlap are illustrative.

```json
{
  "draft_id": 1,
  "rotation": {
    "cycles": 100,
    "initial": [],
    "steps": [
      {
        "group": 0, "skill": 0, "uses": 1,
        "applies": {"ailment":"shocked","seconds":4},
        "components": [{"hits":1,"overlap":1}]
      },
      {
        "group": 1, "skill": 0, "uses": 5,
        "components": [
          {"stat_set":0,"hits":1,"overlap":1},
          {"stat_set":1,"hits":3,"overlap":0.5,"requires":"shocked"}
        ]
      }
    ]
  }
}
```

Remove the setup step for a baseline. Run again with `"initial":["shocked"]` for permanent shock. Compare `result.sustained_hit_dps` across runs. Each component reports its active uses, contribution to the whole rotation, and PoB samples for each encountered condition. A sample's `effective_hit_dps` describes that component in isolation at PoB's sustained rate. Hit counts multiply PoB's output, so only include additional hits that PoB has not already counted.

### Timing and assumptions

- The simulation overrides the draft's shocked, ignited, chilled, frozen and electrocuted enemy checkboxes. Conditions in `initial` last the whole run. A step's `applies` assumes guaranteed application or refresh after each use. The simulator checks conditions at action start, after switching, cooldown waits and reloads. Supply a `requires` gate for conditional components.
- The first component supplies timing. PoB's speed can already include cooldown recovery. For skills with a cooldown, supply `action_seconds` to model time occupied before another skill can act. Cooldowns start at action start and are tracked per group and skill. The simulator assumes one cooldown charge.
- The first magazine starts full. Changing ammunition reloads the incoming skill and discards leftover bolts. Other skills leave the magazine loaded. PoB supplies the firing rate, effective magazine size and expected reload duration. Optional `switch_seconds` adds time when entering a step from a different skill.
- The window ends after the last action. Increase cycles to reduce the effect of the free first load. The estimate covers direct hits only. It excludes ongoing damage, resource starvation, random application rolls, travel time and automatic trigger chains.
- Use 1–1000 cycles, 1–16 steps, 1–1000 uses per step and 1–8 components per step. A run supports up to 100,000 uses and 128 PoB samples.
