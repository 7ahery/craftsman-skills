# Cost ledger

[`cost.mjs`](../skills/retro/scripts/cost.mjs) measures what orchestrator runs cost. It needs Node and has no dependencies. It reads Claude Code's own transcripts and keeps one ledger for all your projects at `~/.claude/craftsman/costs.jsonl`.

The orchestrator records each run when it finishes, and `/craftsman:retro run` records runs that stopped early, so you rarely need to call it yourself.

| You want to | Run from this repo |
|---|---|
| Record a run | `node skills/retro/scripts/cost.mjs record <repo>` |
| Add a run from before the plugin measured cost | `node skills/retro/scripts/cost.mjs record <repo> --backfill` |
| See the median cost per ticket by model tier | `node skills/retro/scripts/cost.mjs summary` |
| Check `model-plan`'s rules against real costs | `node skills/retro/scripts/cost.mjs analyze` |

- **What it records:** tokens by type and model for each agent and fix round, wall time, and each ticket's outcome. Recording a run twice changes nothing.
- **What it never stores:** titles, prompts or code.
- **Prices:** dollars are list prices from the `PRICES` table in the script, applied when it reports. Update the table and every recorded run is re-priced.
- **Small samples:** `analyze` says "too few to say" for any group under 8 tickets.
- **Another location:** set `CRAFTSMAN_COST_LEDGER` to use a different ledger file.
