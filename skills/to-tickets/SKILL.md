---
name: to-tickets
description: Break a plan, spec, or the current conversation into tracer-bullet tickets, each declaring its blocking edges, check them against the one-run rubric, and publish them to the tracker (one file per ticket locally, or one issue per ticket with native blocking links). Use when the user wants a spec or plan turned into tickets, or the orchestrator found a spec with none.
disable-model-invocation: true
argument-hint: "<spec path, issue number or URL; omit to use the conversation>"
---

# To tickets

Target: $ARGUMENTS

Break a plan, spec or conversation into **tickets**: tracer-bullet vertical slices, each declaring the tickets that **block** it. The orchestrator builds them as a task graph, one implementer and one reviewer per ticket, so each ticket has to fit one run and pass review on its own.

## 1. Find the tracker

If `.orchestration/project.md` exists, it records the tracker and its commands. Otherwise, if the repo documents its tracker workflow (for example `docs/agents/issue-tracker.md`), follow it. Otherwise infer the tracker from `git remote -v`, use the commands in [../orchestrator/references/trackers.md](../orchestrator/references/trackers.md), and confirm the tracker with the user.

## 2. Gather context

Work from what's already in the conversation. If the user passed a reference (a spec path, an issue number or URL), read its full body and comments.

If you haven't explored the codebase yet, do so far enough to know the current state of the area. Use the project's glossary vocabulary in titles and descriptions, and respect ADRs in the area you're touching. Look for prefactoring that would make the work easier: "Make the change easy, then make the easy change."

## 3. Draft vertical slices

Break the work into **tracer bullet** tickets:

- Each slice cuts a narrow but complete path through every layer it needs (schema, API, UI, tests): vertical, not a horizontal slice of one layer.
- A finished slice is demoable or verifiable on its own, and leaves the checks green: each ticket is reviewed and merged by itself.
- Each slice fits one implementer run.
- Prefactoring comes first.

Give each ticket its **blocking edges**: the other tickets that must be merged before it can start. A ticket with no blockers can start right away. Add an edge only where a ticket genuinely needs the other's code; every extra edge shrinks the frontier the orchestrator can run in parallel.

**Wide refactors are the exception to vertical slicing.** A wide refactor is one mechanical change (rename a column, retype a shared symbol) whose blast radius fans across the codebase, so a single edit breaks every call site at once and no vertical slice can land green. Sequence it as **expand–contract**:

1. **Expand**: add the new form beside the old, so nothing breaks.
2. **Migrate**: move the call sites over. One ticket when it fits one run; otherwise batches sized by blast radius (per package, per directory), each its own ticket blocked by the expand. The checks stay green batch to batch because the old form still exists. Don't cut batches smaller than the cost of starting an agent.
3. **Contract**: delete the old form once no caller remains. Fold it into the migrate ticket when there's only one; otherwise it's its own ticket, blocked by every batch.

When the old and new forms can't live side by side (both ends of a format that only one version can read, say), there is no expand step, and no batch could pass review alone. Make the change one ticket and say in its body what can't coexist, so model-plan plans it as atomic.

Expand–contract stays inside one phase when both forms can live in one deploy. When the old form has to be gone from production first (a column other deployed code still reads, an endpoint clients still call), the contract goes in a later phase as a one-way step.

**Rollout phases.** When the spec's Rollout section has more than one phase, each ticket belongs to exactly one phase: the one whose "What ships" covers it.

- Between each phase and the next, add a **gate ticket**, "Phase <n> deployed and healthy", from the gate template in [Publish](#6-publish). A person closes it, not an agent. Its checklist holds that phase's actions in production from the Rollout section (merge and deploy, backfills to run, flags to turn on) and its "Healthy when", followed by its rollback. A gate before a phase with a one-way step also carries that step's "nothing still uses it" condition and backup line.
- The gate is blocked by every ticket of its phase, and every ticket of the next phase is blocked by the gate. No other edge crosses a gate.

A spec with no Rollout section, or with one phase, gets no gates and no phase labels.

## 4. Check the drafts

Call the Skill tool with `craftsman:ticket-refine` on the drafts. Apply its **neutral** proposals to the drafts, except the file paths it names (see [Publish](#6-publish)): name modules by their domain names instead. Carry each **needs decision** item into the quiz as a question with its recommended answer. "No change" verdicts need nothing.

## 5. Quiz the user

Present the breakdown as a numbered list. For each ticket show:

- **Title**: a short descriptive name
- **Phase**: its rollout phase, in a phased spec
- **Blocked by**: the tickets that must merge first, if any
- **What it delivers**: the end-to-end behaviour it makes work

List the gate tickets between the phases, with their checklists. Then ask the refiner's needs-decision questions, each with its recommended answer, and whether the breakdown is right: the granularity, whether each edge genuinely gates its ticket, which phase each ticket ships in, and anything to merge or split. Iterate until the user approves the breakdown.

## 6. Publish

Publish the approved tickets with the tracker's commands. The tickets are the same everywhere; only the shape of the blocking edges changes:

- **Local files**: one file per ticket at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order (blockers first), from the local template below. Never one combined file.
- **A real tracker** (GitHub, GitLab, …): first confirm the target repo (the tracker reference's **Target repo** step). Then create one issue per ticket in dependency order, so each edge can name a real issue. Use the tracker's native blocking link where it has one; otherwise fill the `Blocked by` section. If the source was an existing issue, make each ticket its sub-issue. If the repo's tracker doc names a label for tickets ready to build, apply it.

In a phased spec, label each ticket `phase:<n>`, creating any missing phase label first with the tracker reference's command, all in one colour. A gate ticket takes the label of the phase it closes. Locally, a `Phase: <n>` line does the same job.

Don't close or edit the parent issue.

Leave out file paths and code snippets: they go stale before the ticket is built, and refinement names files just before launch. The exception is a snippet from a prototype that encodes a decision more precisely than prose (a state machine, a reducer, a schema, a type shape). Inline its decision-rich part and say it came from a prototype.

Fill `Spec` with the spec sections each ticket covers, so the orchestrator can point each implementer at only those. Leave it out when there's no spec.

<local-ticket-template>

# <NN>: <Ticket title>

Status: open
Blocked by: <NN, NN>, or none
Phase: <n> (only in a phased spec)
Spec: <§3.2, §5.1>

## What to build

The end-to-end behaviour this ticket makes work, from the user's point of view, not a layer-by-layer implementation list.

## Acceptance criteria

- [ ] Criterion 1
- [ ] Criterion 2

</local-ticket-template>

<issue-template>

## Parent

The parent issue, when the source was an existing issue. Otherwise leave this section out.

## What to build

The end-to-end behaviour this ticket makes work, from the user's point of view, not a layer-by-layer implementation list.

## Spec

The spec sections this ticket covers.

## Acceptance criteria

- [ ] Criterion 1
- [ ] Criterion 2

## Blocked by

Each blocking ticket, or "None: can start right away". Leave this section out when the blockers are native links.

</issue-template>

A gate ticket uses its own template, titled "Phase <n> deployed and healthy", with its blockers recorded the same way as a ticket's:

<gate-template>

## Gate

A person closes this after phase <n>'s PR merges and deploys. Every ticket of phase <n+1> waits for it. Spec: §8, phase <n>.

- [ ] Phase <n> PR merged and deployed
- [ ] <each action in production for this phase: run backfill `<name>` (can be undone: yes, ~20 min), turn on `<flag>` for <whom>>
- [ ] <before a one-way step: nothing still uses it: <condition>; backup: <line>>
- [ ] Healthy when: <signal and threshold, and how long it holds>

Rollback: <the phase's rollback>

</gate-template>

Report the published tickets in order with their edges, the phases and their gates, and the frontier: the tickets with no blockers. To build them, the user runs `/craftsman:orchestrator <spec or parent issue>`.
