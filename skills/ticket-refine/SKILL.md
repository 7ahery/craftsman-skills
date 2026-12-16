---
name: ticket-refine
description: Check tickets, filed or still drafts, against a one-run scoping rubric and propose how to tighten or split the ones that don't fit, so a cheaper model can build each one right the first time. Proposes only; the caller writes to the tracker. Use when the user wants tickets refined, rescoped or split, when a skill that creates tickets wants its drafts checked, or when the orchestrator runs a refinement pass.
argument-hint: "<tickets, drafts, an epic, or a task list>"
---

# Ticket refine

Target: $ARGUMENTS

A ticket that's vague or too big gets an expensive model, a rework round, or both. Refining it first is cheaper, but only when the ticket really needs it. Splitting a ticket that isn't ready costs accuracy too. Each child guesses at its share of what's unclear, and the seams between children are where the work breaks. Return "no change" for every ticket where a change wouldn't pay for itself (see [Payoff](#payoff)).

You propose, you never apply. Don't edit tickets, comment on them or create new ones. The caller writes what's accepted.

## Gather

1. Find the items: tracker IDs, an epic's children, the tickets of a spec, or drafts handed to you in the prompt. Read filed tickets with the commands in `.orchestration/project.md` if it exists, otherwise with the tracker's CLI or the files themselves.
2. Per item, read the title, body, acceptance criteria and blockers, and the spec sections it covers. Read comments only when the body points at decisions made there.
3. Use what the caller gives you:
   - the signal each item was flagged for
   - lessons from finished tickets
   - accepted deviations and decisions (`DEV-n`, `DEC-n`)
   - the files earlier tickets touched

   That's measured evidence and beats guessing. Don't go looking for more in `.orchestration/logs/` or `notes/`.
4. Find the files and test seams with `rg -l` and `rg -n` for the modules, types and commands the item names. Read code only as far as you need to name a seam or test a cut; don't review it.

## Rubric

A ticket fits one run when all of these hold:

- **One outcome.** You can say what it ships in one sentence.
- **Testable criteria.** Each acceptance criterion can be checked by a test or one stated manual step. "Fast", "robust" or "clean" isn't a criterion until it names a number or a behaviour.
- **No open design questions**, or they're written down as questions for the user.
- **Pointed.** The files to change and the test seams are named, so the implementer doesn't have to search.
- **Not mixed.** A risky core (a one-way door, tricky concurrency, auth) isn't bundled with mechanical bulk.
- **One area.** Its blast radius stays inside one part of the codebase.

Consider a split when there are more than ~7 acceptance criteria, more than ~3 unrelated modules, or an "and" in the title joining two deliverables. These are prompts to look, not rules: one big file can be a trivial rename.

## Payoff

A failed rubric check is a reason to look, not a reason to change. Every change you propose must say what it buys:

- **Tier drop**: the implementer moves down a tier (`opus` → `sonnet`, `sonnet` → `haiku`). For a split, most of the parent's work drops.
- **Rework risk removed**: a concrete one. For example, an acceptance criterion no reviewer could check, an open question the implementer would otherwise guess at, or a gap a sibling's review already tripped on.

If it buys neither, the verdict is "no change". The usual case is a ticket that fails only **Pointed**: your `rg` costs about what the implementer's would. When you refine a ticket for another reason, do add the files and seams you found.

Running children in parallel isn't a payoff either. It saves time, not tokens, and each child pays for another implementer and reviewer.

## Keep whole

Some tickets need `opus`, and no refinement changes that. model-plan's lasting reasons are:

- risky security or auth
- atomic
- coupled core
- measured

Each covers only the code it names. Whatever sits outside that core is still split off, when the split passes the Payoff test.

Atomic and coupled-core claims arrive flagged "prove the cut". Try the cheapest cut that would drop most of the work a tier. For an atomic claim that's usually **expand–contract**: add the new form beside the old, then move the callers over and delete the old form. The checks stay green at every step because the old form lives until the last caller moves, and moving callers is mechanical bulk. Either propose that cut, or return **keep whole · `<tier>`** with the evidence:

- **Atomic**: the intermediate state the cut leaves that won't build or pass tests, and what stops the old and new forms living side by side, so expand–contract can't avoid it. "It's all connected" isn't evidence.
- **Coupled core**: the contract the children would need at the cut, and that the spec doesn't define it: no spec section, no `DEC-n`, no existing interface there. If one of those exists, cut there.

A ticket flagged "mixed" is risky security, auth or measured, with criteria outside that core. It gets the same treatment: cut the outside work off, or say why it can't go.

## Refine or split

**Refine** a ticket that has one outcome but fails another check. Add what's missing and nothing else:

- Criteria made testable, each citing its source (spec section, `DEC-n`, a lesson). Never invent a requirement.
- Files and test seams, from your `rg` and the caller's lessons.
- An out-of-scope line where a neighbouring ticket owns the work, so the implementer doesn't drift into it.

Write the refinement as a section to append to the ticket body. Don't rewrite the original text: it's the record of what was asked. When a criterion changes, list it as "AC <n> clarified: …".

**Split** a ticket that has more than one outcome, or mixes a risky core with bulk:

- **Split only on settled criteria.** Those are the ticket's own criteria, or the ones after this pass's neutral clarifications. A split that depends on your recommended answer to a question is **conditional**. Say so, and list the answers it assumes (see [Impact](#impact)).
- **Cut in two by default:** the core that keeps its tier, and the bulk that drops one.
- **An expand–contract cut** is two children as well: the expand, then the migrate with the contract folded in. Batch the migrate by blast radius (per package, per directory) only when one batch wouldn't fit one run; the contract then becomes its own child, blocked by every batch.
- **A third child only for a separate outcome**, such as two deliverables joined by an "and". A child that would only drop to a tier another child already has merges into that child.
- **More than three children means it's an epic, not a ticket.** Propose that instead, as **needs decision**.
- **Every child must pass the rubric on its own** and be reviewable on its own. Children are never split again, so cut where they won't need it.
- **The children together cover exactly the parent's criteria.** Map each parent criterion to a child.
- **Order the children** with blocked-by edges between them. They inherit the parent's blockers.
- **Stay in the phase.** In a phased spec, the children inherit the parent's `phase:` label and its gate, and no cut moves work across a phase boundary. A gate ticket is never refined: a person closes it.
- **Never split below the cost of starting an agent.** Children that small get batched into one, and two tiny siblings may be proposed as a merge instead.
- **Don't split in an area with a `seam:` lesson.** A split there already broke.
- **Name the dependents that need only some children.** By default every dependent waits for all of them.

## Impact

Mark each proposed change with its impact, because the caller applies some changes alone and asks the user about others:

- **neutral**:
  - criteria tightened with facts already in the spec or in accepted entries
  - files and seams named
  - out-of-scope lines
  - mechanical splits on settled criteria, where the children cover exactly the parent's criteria
- **needs decision**: anything that changes scope, settles an open design question, contradicts the spec, or drops a criterion. Conditional splits and epic proposals belong here too. Phrase each as one question with your recommended answer. A conditional split goes with the questions it depends on, as "if you accept these, split into…".

When you can't tell, it's **needs decision**.

## Report

Lead with one row per item. Then give the content only for the items that change. If the caller gives you a `Write to:` prefix, write each section to append to `<prefix><item>.md`, and each child's body to `<prefix><item>-<child>.md`. List those paths instead of the content. They're the only files you write.

```
| Item | Verdict | Impact | Payoff | Signal |
|---|---|---|---|---|
| #12 Config loader | no change | — | — | Fits |
| #14 Sync protocol v2 | keep whole · opus | — | — | Atomic: the device firmware reads one format only (§2.4), so v1 and v2 can't coexist and there's no expand step |
| #20 Sync engine | split → 2 | neutral | CLI-flag bulk → sonnet | Diff core + CLI flags in one ticket |
| #24 Export | refine | needs decision | rework: AC 2 untestable | AC 2 "fast" undefined |
| #31 Import | split → 2 (conditional) | needs decision | streaming → sonnet | Two outcomes, AC 3 unsettled |

### #20 → split
- new-1 "Sync diff core": AC 1, 2, 4. Blocked by: #11. Files: src/sync/diff.ts; seam: DiffSource.
- new-2 "Sync CLI flags": AC 3, 5. Blocked by: new-1. Files: src/cli/sync.ts.
- Dependents: #26 needs only new-1.

### #24 → refine
Append:
<the section to add, with sources>
Question: AC 2 "fast": p95 under 200 ms per §4.2, or no target? Recommended: 200 ms per §4.2.

### #31 → split (conditional)
Question: AC 3 "handles large files": stream above 50 MB per §6.1, or no limit? Recommended: stream above 50 MB.
If you accept: new-1 "Import parser": AC 1, 2 · new-2 "Streaming import": AC 3, 4. Otherwise no split.
```

Keep each child or refinement to what an implementer needs. Leave out the reasoning a reader doesn't need to act on it.
