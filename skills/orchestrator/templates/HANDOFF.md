# <Project>: orchestrator handoff

Started <YYYY-MM-DD>. Updated <date>. Local only (`.orchestration/` is in `.git/info/exclude`). Written at checkpoints only: launch, merge, decision, pause.

## Goal and scope

<Target tickets, where to stop, the integration branch, the skill in use (`craftsman:orchestrator`).>

## State

- Integration branch `<branch>` @ `<sha>`.
- In flight: <ticket → model, branch. Each ticket's phase comes from git and its latest `<ticket>-review-<round>.md`, not from here>
- Ready frontier: <tickets>
- Plan gate: <gate 1 pending | gate 2 pending: logs/refine-1-*, answered: <ticket question = answer, …> | confirmed <date>>
- Phase: <n of m, on `<integration>-phase-<n>` | waiting on gate #<id>: phase <n> deployed and healthy | — (one phase)>
- Final checks: <not started | round <n>: logs/final-review-<n>.md, logs/final-acceptance-<n>.md | passed at <sha>>
- Paused? <why, and what the user asked for next>

## Task graph

Status is one of: ready, in flight, awaiting decision, split → <children>, merged. First-plan impl is set once and never changed. Refine is the refiner's verdict for a candidate (no change, refined, split, keep whole, or discarded when the user launched the original plan at the second gate), `—` for the others. Merge is the SHA and the fix rounds it took. A Lesson starting with `seam:` means a split broke at the cut, and stops further splits in that area. One starting with `gate:` means a phase failed its gate in production. Phase is the ticket's rollout phase, `—` when the run has one; a gate ticket's row says `human`. Cost is the measured total at list prices, filled at Finish. The cost script reads this table by its column headers, so keep them.

| Ticket | Title | Phase | Blocked by | Impl / review model, effort, tools (why, if opus or extra tools) | First-plan impl | Refine | Status | Merge (SHA · fix rounds) | Cost | Lesson |
|---|---|---|---|---|---|---|---|---|---|---|

## Process rules

Default: `craftsman:orchestrator`.

- Refinement: <on | off>
- Acceptance: <model · tools, or skipped: why>

User overrides for this run:

- <e.g. "only the next ticket, then stop", "opus only where needed">

## Decisions

Deviations and implementation decisions: `<path to the deviations file>` (committed, the only record of them; don't copy entries here).

Waiting on a decision: <IDs still `proposed`, e.g. DEV-3, DEC-5, or "none">

Run decisions (ordering, scope calls, process; settled, do not re-litigate):

- <date> <ticket>: <decision>, because <reason>.

## Known risks and follow-ups

## Cleanup pending
