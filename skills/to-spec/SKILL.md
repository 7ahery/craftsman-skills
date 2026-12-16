---
name: to-spec
description: Turn the current conversation into a spec shaped for the craftsman pipeline (numbered sections, settled one-way doors, testing seams, constraints, out of scope, rollout phases) and publish it to the tracker or the repo. Synthesis, not an interview. Use when the user wants a discussed feature or plan written up as a spec.
disable-model-invocation: true
argument-hint: "<where to publish it, or omit to use the tracker>"
---

# To spec

Target: $ARGUMENTS

Turn what the conversation has already settled into a **spec**. Synthesize what you know rather than interviewing the user: what you confirm with them is the testing seams (step 3) and, when the feature ships in more than one deploy, the rollout (step 5).

Every agent downstream builds from this spec. `to-tickets` cuts it into tickets that cite its sections, the orchestrator points each implementer and reviewer at those sections, the acceptance check runs the finished build against its user stories, and anything the spec leaves open turns into an `opus` run, a refinement question or a mid-run decision. So the spec's job is to leave as little as possible to guess.

## 1. Find where it goes

If `.orchestration/project.md` exists, it records the tracker and its commands. Otherwise, if the repo documents its tracker workflow (for example `docs/agents/issue-tracker.md`), follow it. Otherwise infer the tracker from `git remote -v`, use the commands in [../orchestrator/references/trackers.md](../orchestrator/references/trackers.md), and confirm the tracker with the user.

- **A real tracker** (GitHub, GitLab, …): the spec is an issue. Run the tracker reference's **Target repo** check first.
- **Local markdown**: `.scratch/<feature-slug>/spec.md`.
- If the repo already keeps specs as files elsewhere (`docs/`, `specs/`), follow that.

## 2. Explore

If you haven't explored the codebase yet, do so far enough to know the current state of the area. Use the project's glossary vocabulary throughout, and respect the ADRs in the area you're touching.

## 3. Sketch the testing seams

Sketch the seams the feature will be tested at. Prefer existing seams to new ones, and the highest seam that reaches the behaviour. When a new seam is needed, propose it at the highest point you can. The fewer seams across the codebase the better; the ideal number is one. When a seam's shape is in question, call the Skill tool with `craftsman:codebase-design` for the vocabulary.

Give each seam a one-line note on what it catches and what it misses, and check with the user that the seams match their expectations. These go in **Testing decisions**, where every implementer's `tdd` loop takes them as given instead of choosing its own.

## 4. Settle the one-way doors

List the decisions that would be costly to undo: schema, public API, data formats, new dependencies. Each one the conversation settled goes in **Implementation decisions** with its reason. Each one it didn't goes in **Open questions** with your recommended answer: don't settle it yourself in the spec. Name every new dependency, since implementers treat the dependencies the spec names as approved and stop to ask about any other.

The same goes for any requirement the conversation left vague. "Fast" or "handles large files" is an open question until it names a number.

## 5. Plan the rollout

Work out how the feature reaches production. One deploy is enough when the old code and the new can both run against the state that deploy leaves, nothing needs an action in production, and nothing is risky enough to ship switched off. Then leave the Rollout section out and say why in one line ("Ships in one deploy: no data step, no flag").

Otherwise plan **phases**, one per deploy, in order. Each phase ships as its own PR, and the next one starts only after a person confirms the last is deployed and healthy. These force a phase boundary:

- **A schema or data change the new code reads**: the migration ships a phase before the code that needs it, unless the deploy runs migrations before the new code starts.
- **Removing an old form** (a column, field, endpoint or format) that deployed code or clients may still use: the removal waits for a later phase.
- **A backfill** that must finish before the code that relies on it.
- **A risky behaviour change**: ship it behind a flag that's off, and turn the flag on at the gate, as an action in production.

**One-way steps** (dropping a column, deleting data, a conversion that can't be reversed) get a phase of their own, after the phase that makes them safe. The gate before it needs a measured "nothing still uses it" condition (`0 reads of users.legacy_slug in logs for 7 days`, `all clients ≥ v2.3`) and a backup line: "backup taken and a restore tested", or "not needed" with the reason.

Every phase's **Healthy when** names a signal and a threshold, and how long it must hold. One the conversation didn't give a number for goes in **Open questions** with your recommended number, like any other vague requirement.

When there's more than one phase, show the user the phase table and check that it matches how they actually deploy: whether migrations run before the app starts, whether they have a flag service, how long they watch a deploy. The conversation rarely holds those facts.

## 6. Write and publish

Write the spec from the template below and publish it. Number the sections as the template does, so tickets and agent prompts can cite `§4`.

Aim for under ~400 lines. Below that, every implementer and reviewer reads the spec whole. Above it, the orchestrator maps sections to tickets, and every agent reads the cross-cutting sections (constraints, testing decisions, out of scope, rollout) on every ticket, so keep those tight.

Leave out file paths and code snippets: they go stale before the work is built. The exception is a snippet from a prototype that encodes a decision more precisely than prose can (a state machine, a reducer, a schema, a type shape). Inline its decision-rich part within the decision it supports, and say it came from a prototype.

If the repo's tracker doc names a label for specs ready to build, apply it. Report where the spec lives, how many rollout phases it has, and how many open questions. To break it into tickets, the user runs `/craftsman:to-tickets <spec>`; open questions left unanswered by then will cost a refinement question or an `opus` run each.

<spec-template>

## 1. Problem

The problem the user is facing, from the user's point of view.

## 2. Solution

The solution, from the user's point of view.

## 3. User stories

A long, numbered list covering every behaviour of the feature, one line each. Each story is checked against the running build at the end, so make what the actor gets observable: what they see, receive or can do next.

1. As a <actor>, I want <feature>, so that <benefit>

## 4. Implementation decisions

The decisions made, each with its reason:

- the modules to build or change, and the interfaces that change
- schema changes, API contracts, data formats
- the new dependencies, by name
- architectural decisions and technical clarifications from the user

## 5. Constraints

Non-functional requirements with numbers: performance, limits, security, compatibility. Leave out the section when there are none.

## 6. Testing decisions

- The seams under test, each with what it catches and what it misses
- The modules tested at each seam
- Prior art: similar tests in the codebase to copy

## 7. Out of scope

What this spec deliberately doesn't cover, so reviewers can call scope creep.

## 8. Rollout

How the feature reaches production, one deploy per phase. Leave out the section when it ships in one deploy, and say so in one line.

| Phase | What ships | Flag state | Data step | Rollback | Healthy when |
|---|---|---|---|---|---|
| 1 | The user stories or decisions this deploy carries | `<flag>`: off, or none | The migration or backfill, or none | How to undo this phase | The signal and threshold, and how long it holds |

- **Flags**: each flag's name, its default, who turns it on, and the phase that removes it.
- **Data**: each migration or backfill, whether it can be undone, and how long it's expected to run.
- **One-way steps**: each step with no rollback, its phase, the "nothing still uses it" condition before it, and its backup line.

## 9. Open questions

Each gap the conversation left, as a question with a recommended answer. Leave out the section when there are none.

## 10. Further notes

Anything else an implementer needs that has no section above.

</spec-template>
