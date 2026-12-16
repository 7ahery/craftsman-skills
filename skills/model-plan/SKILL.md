---
name: model-plan
description: Check a set of tickets or tasks and report, per item, which model, effort and tool profile should implement and review it, why, and how to make it cheaper in tokens without losing accuracy. Use when the user asks which model to use for tickets or tasks, wants a token or cost plan before a run, or when the orchestrator plans models for its task graph.
argument-hint: "<tickets, an epic, a spec, or a task list>"
---

# Model plan

Target: $ARGUMENTS

Pick, for each ticket or task, the cheapest model that will get it right the first time, and say how to make the work cheaper. A rework round costs more than the price gap between models, so judge by **uncertainty and blast radius, not size**.

## Gather

1. Find the items: tracker IDs, an epic's children, the tickets of a spec, a task file, or a pasted list. Read them with the commands in `.orchestration/project.md` if it exists, otherwise with the tracker's CLI or the files themselves.
2. Per item, read the title, body, acceptance criteria and blockers. Read comments only when the body points at decisions made there.
3. Gauge the blast radius cheaply: `rg -l` for the modules, types or commands the item names. Don't read the code itself.
4. If `.orchestration/HANDOFF.md` exists, note which model each finished ticket used, how its review went and its `Lesson`. Take this from `HANDOFF.md` alone, not from `logs/` or `notes/`. That's measured evidence: a `sonnet` implementer that failed review twice in an area argues for `opus` on the next ticket there, and a `seam:` lesson means a split in that area already broke.

## Decide

**Push up** to `opus` only for a reason you can name, and give it with its evidence in "Why". A ticket that just feels hard, with none of these reasons, gets `sonnet`. There are two kinds.

*Refinable* reasons. Refining or settling a question could remove them:

- The acceptance criteria are vague or missing, or there are open design questions.
- A risky core is bundled with mechanical bulk.
- It spans several modules that could change independently.

*Lasting* reasons. No refinement removes them. Each covers only the code it names, so work outside that core doesn't share the exemption:

- **Risky security or auth**: name the auth, crypto or permission code it changes.
- **Atomic**: it only works if it lands whole, like an interface change across modules, a migration with its readers, or both ends of a protocol. Most of these can be staged as expand–contract (the new form beside the old, the callers moved, the old form deleted), so the claim holds only where the two forms can't coexist.
- **Coupled core**: concurrency, a state machine or an algorithm whose parts only make sense together, where any cut would need a contract the spec doesn't define.
- **Measured**: a ticket in the same area failed review twice on `sonnet`, or a split there broke at a seam. Cite the `HANDOFF.md` row.

You can't prove an atomic or coupled-core claim with `rg -l`, so the refiner tries the cut (see **Refine?**).

Being foundational, with other tickets building on it, is a reason to review an item on `opus`, not to implement it there. So is a one-way rollout step (the spec's Rollout section lists them): no rollback covers a mistake there.

**Push down** to `haiku` when it's docs-only, config or data tables, renames, applying a fix list that's already spelled out, or mechanically copying an existing pattern.

Everything else gets `sonnet`, the default.

| Model | Implementer | Reviewer |
|---|---|---|
| `haiku` | Mechanical work, as above | Docs-only items |
| `sonnet` | Well-scoped items with clear acceptance criteria and patterns to follow | Simple, low-risk items |
| `opus` | A push-up reason | Anything non-trivial, risky or foundational. A `sonnet` implementer with an `opus` reviewer is the usual pairing |

One reviewer per item. When a signal calls for specialist scrutiny (security, performance, data integrity), give it to that reviewer as a `Focus` line naming the risk.

**Effort.** Suggest `low` effort for mechanical items (anything you'd give to `haiku`, and `sonnet` items that copy an existing pattern). Otherwise leave effort at its default. Never lower it on an `opus` item: that item is `opus` because it needs the thinking.

**Tools.** Every tool a subagent can see costs tokens on every turn, so the default is the **lean** profile: the plugin's implementer and reviewer agents, with file and shell tools only. Add a tool only when the item can't be done or verified without it, and name exactly what to add:

- **UI behaviour** that only a running app can confirm: the browser MCP server.
- **Data or services** reachable only through a specific MCP server (a database, a cloud console): that one server.
- **External docs or APIs** the item depends on: prefer one explorer note shared by all the items that need it, and give the implementer web tools only when it must look things up while it works.
- **No working Bash** on the machine: PowerShell instead.

Ask "could the implementer finish without this?" If yes, keep it lean, and let the implementer report a missing tool as a blocker if you were wrong.

**Phases.** When the items carry `phase:` labels, add a Phase column and plan every phase now, so the whole cost shows at once. A gate ticket gets a row of its own, `human` with no models. A "Healthy when" the spec still has under open questions is a run-level bullet: **Settle the spec gap first**, before its gate.

**Acceptance.** When the items build a spec with user stories, also plan the acceptance check that runs the integrated build at the end of the run, or of each phase: one line under the table with its model and tools. `sonnet` by default; `haiku · low` when every story is a command or HTTP call with an exact expected output. Add the browser MCP server when any story is about what a user sees in a UI, and name those stories: without it, they go to manual QA. When the spec has nothing an actor can run, such as an internal refactor, the line says `skipped` and why.

**Refine?** Flag an item only where refining it could pay for itself, and name the signal:

- `opus` for a refinable reason.
- `opus` on an atomic or coupled-core claim: "prove the cut".
- `opus` for risky security or auth, or measured, when its acceptance criteria reach beyond the core that reason names: "mixed".
- `sonnet` only for a concrete rework risk: an acceptance criterion a reviewer couldn't check, or an open question the implementer would have to guess at. Your tip is then **Settle the spec gap first**. Don't flag a `sonnet` item just to move its bulk to `haiku`: the extra implementer and reviewer start eats most of that saving.
- Never a `haiku` item.

Don't flag an item that's `opus` only for lasting reasons that cover all of its criteria, because a refined version would still need `opus`. You only flag; `craftsman:ticket-refine` owns the scoping rubric.

## Make it cheaper

For each item, give the one or two tips that would save the most. Only suggest what this item's evidence supports:

- **Settle the spec gap first.** Name the undefined behaviour. A question answered before the run is cheaper than `opus` guessing at it, or a rework round.
- **Split** an item that mixes a risky core with mechanical bulk, so `opus` builds only the core.
- **Batch** tiny items (each smaller than the cost of starting an agent) into one implementer run.
- **Share research**: when several items need the same codebase area or external docs, run one exploration note for all of them.
- **Pre-point**: name the files, the test seams and the check command in the ticket, so the implementer doesn't have to search.
- **Serialize** items that edit the same files, so they don't run into merge conflicts and re-review.
- **Flag human gates** (manual QA, product decisions) early, so they don't stall an agent mid-run.

## Report

Lead with the table. Each "Why" names the reason that decided it, with its evidence, in about 25 words. Don't summarize the ticket there. Keep each row to about 45 words, and give at most 5 run-level bullets.

```
| Item | Impl | Review | Tools | Why | Make it cheaper | Refine? |
|---|---|---|---|---|---|---|
| #12 Config loader | sonnet | opus | lean | New public config format (one-way door), AC 3 precedence undefined | Settle the precedence rule first; name the seams | yes: spec gap |
| #14 Token signing | opus | opus | lean | Risky auth: rewrites src/auth/sign.ts; every AC inside it | — | — |
| #18 Docs: install guide | haiku · low | haiku | lean | Docs-only | Batch with #19 | — |
| #20 Sync engine | opus | opus | lean | Refinable: diff core bundled with CLI-flag bulk | Split: opus only for the diff core | yes: split |
| #22 Job scheduler | opus | opus | lean | Coupled core claimed: queue and retry timer share state | — | yes: prove the cut |
| #25 Tray popup states | sonnet | opus | +browser MCP | UI states only visible in the running app | Name the states to screenshot | — |

Mix: <n> haiku · <n> sonnet · <n> opus implementers · <n> with extra tools · <n> refine candidates
Acceptance: sonnet · +browser MCP (stories 3, 5 and 7 are UI states)
Measured: ~$1.20 per sonnet ticket (n=16) · ~$4.00 per opus ticket (n=12) · orchestrator ~31% of a run
Run-level:
- <shared research, batches, splits, ordering, spec gaps that block several items>
Escalate if: <the evidence that would move an item up a tier during the run>
```

Never invent token figures. Run `node <scripts>/cost.mjs summary` once, where `<scripts>` is `../retro/scripts` next to this skill's base directory. When it prints measured medians, add them under the Mix line as the Measured line, sample sizes included. They state what a tier costs; they never move a tier, because the rules change only through `retro`. When it prints none, or `node` is missing, give relative cost (low, medium, high) and mark any estimate with "~".

When the orchestrator runs this skill, it also records each item's models, effort and tools in the `HANDOFF.md` task graph. On a ticket's first plan it also records the implementer model as its first-plan model, and never changes that afterwards: the final report compares the two.
