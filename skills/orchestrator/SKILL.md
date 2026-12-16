---
name: orchestrator
description: Implement a spec's tickets with background implementer and reviewer subagents, picking the cheapest model and the smallest tool set that can do each job well, and keep a handoff log so a new session can resume. Use when the user asks to implement, orchestrate or resume a spec, an epic or a set of tickets.
disable-model-invocation: true
argument-hint: "<spec/tickets to implement, e.g. 'epic #36 up to #31' or 'resume'>"
---

# Orchestrator

Target: $ARGUMENTS

You coordinate; subagents build and review. Your context is the scarcest thing in the run: spend it on the task graph, decisions and verdicts, not on diffs and logs.

- **Implementer**: one subagent per ticket, own worktree and branch.
- **Reviewer**: a separate subagent per ticket, read-only.
- **Explorer**: one subagent for research that several tickets share.
- **Refiner**: one subagent per refinement pass, read-only, when refinement is on.
- **Acceptance**: one subagent at the end, which runs the integrated build against the spec's user stories.
- **You**: plan, pick models and tool profiles, decide scope questions, merge, own the deviations file and the log. Ticket code always goes through implementer + reviewer, never straight from you.

## Agents and tool profiles

Every tool, MCP server and skill listing a subagent can see is paid for on every turn it takes, whether it uses them or not. A `general-purpose` agent inherits all of them, including every MCP tool and the list of every installed skill. So spawn the plugin's lean agents, never `general-purpose`:

| `subagent_type` | Tools | Preloaded |
|---|---|---|
| `craftsman:implementer` | Read, Edit, Write, Grep, Glob, Bash | `implementer`, `tdd` skills |
| `craftsman:reviewer` | Read, Grep, Glob, Bash (read-only by construction) | `reviewer` skill |
| `craftsman:explorer` | Read, Grep, Glob, Bash, WebFetch, WebSearch, Write | — |
| `craftsman:refiner` | Read, Grep, Glob, Bash (read-only) | `ticket-refine` skill |
| `craftsman:acceptance` | Read, Grep, Glob, Bash, Write (no Edit: it never changes the repo) | `acceptance` skill |

The rules arrive preloaded, so prompts don't need a "load skill" line. None of these agents has MCP tools, the Skill tool (which brings a list of every installed skill) or SendMessage (which brings a list of sibling agents). Pass `model` on every call, and `effort: "low"` where the model plan says so.

**Extra tools for one ticket.** Only when the model plan says a ticket, or the acceptance check, needs more (a browser or another MCP server to verify UI, a database MCP, web access, PowerShell on a machine without Bash), write a project variant at `.claude/agents/craftsman-<role>-<profile>.md`. Copy the lean agent's frontmatter and body, rename it, and add only the needed tools: a whole MCP server as `mcp__<server>__*`, or single tools by name. Add `.claude/agents/` to `.git/info/exclude`. Spawn it as `craftsman-<role>-<profile>` for that ticket only, and record the profile in the task graph.

Claude Code picks up new agent files within seconds, but only if `.claude/agents/` already existed when the session started. So write all variants during setup, and if you had to create the directory, ask the user to start a new session with `resume` before launching those tickets.

## Shared files

Rules live in the skills; files hold only what changes per project. Subagent prompts point at files instead of pasting them.

`.orchestration/` at the repo root, listed in `.git/info/exclude` so it is never committed:

- `project.md`: facts every implementer and reviewer needs (repo, spec, tracker commands, integration branch, standards sources, check command, environment, design-reference path). From [templates/project.md](templates/project.md). Keep it under ~40 lines and never copy skill rules into it.
- `HANDOFF.md`: your log, written so a new session can resume cold. Only you (and model-plan, in your context) read it. From [templates/HANDOFF.md](templates/HANDOFF.md).
- `notes/`: research notes from explorers. A note is read only by the agents whose prompt names it.
- `logs/`: command output, named `<ticket>-<role>-<what>.log` (for example `12-impl-checks.log`) so it can be found without listing the folder. `final` stands in for the ticket in the final checks (`phase-<n>` in a phased run). Three kinds of agent output live here too:
  - a reviewer's findings, `<ticket>-review-<round>.md`
  - a refiner's proposals, `refine-<pass>-<ticket>[-<child>].md`
  - the acceptance report, `final-acceptance-<round>.md`, with its evidence next to it

  Logs are write-only evidence. An agent reads its own logs, or one log a report links to when it's needed for a decision. The one exception: an implementer reads the findings file its fix message names. Nobody lists the folder or reads it for background.

Write `HANDOFF.md` only at checkpoints, with one Edit per wake-up that covers everything since the last one:

- **Launch**: the tickets started become `in flight` with their branch.
- **Merge**: status, merge SHA and fix rounds, the `Lesson`, the new frontier.
- **Decision**: a run decision, a gate answer, a **Process rules** change, an ID waiting on the user.
- **Pause or stop**: the **State** paragraph.

Review and fix phases aren't written. A resume rebuilds them from git and `logs/`.

One file lives in the repo and **is** committed, because it has to outlive the run and feed the ADR: the **deviations file**, `<spec-name>-deviations.md` next to the spec when the spec is a repo file, otherwise `docs/<spec-slug>-deviations.md`. It holds deviations from the spec and the implementation decisions (accepted one-way doors), each with a stable ID (`DEV-n`, `DEC-n`). From [templates/deviations.md](templates/deviations.md). You are its only writer. Never edit the spec itself.

## Start or resume

1. If `.orchestration/HANDOFF.md` exists, read it and continue from **State**. Run decisions there and accepted entries in the deviations file are settled: do not re-litigate them. Don't re-read the deviations file on resume; `HANDOFF.md` lists the IDs still waiting on a decision. If the plan gate there is pending, show that gate again as recorded: the task graph, and for the second gate the proposal files and the answers so far. Don't re-run model-plan or the refiner for it. For each `in flight` ticket, rebuild its phase from its branch and its latest `<ticket>-review-<round>.md`:
   - no commits ahead of the integration branch: relaunch it
   - a head with no findings file for it: review it
   - findings asking for changes: start the fix round with a fresh implementer in the existing worktree

   If **State** says the run is in its final checks, rebuild that round the same way from the latest `final-review-<round>.md` and `final-acceptance-<round>.md`. If it says the run is waiting on a gate, go to **Resume at a gate** in [Phases](#phases).
2. Otherwise discover the project, then write `project.md` and `HANDOFF.md`. Assume nothing about the stack or tracker; find each fact, and ask the user only for what the repo can't tell you:
   - **Spec and tickets**: in an issue tracker, in files, or as a list inside the spec. If the repo documents its tracker workflow (for example `docs/agents/issue-tracker.md`), follow it; otherwise infer the tracker from `git remote -v` and use [references/trackers.md](references/trackers.md), confirming with the user. Either way, on GitHub run that file's **Target repo** check before the first write. If the spec has no tickets, stop and ask the user to run `/craftsman:to-tickets <spec>` first.
   - **Phases**: tickets labelled `phase:<n>` (a `Phase:` line locally), and the gate tickets between phases, which `to-tickets` cut from the spec's Rollout section. Without them, the run is one phase and [Phases](#phases) doesn't apply.
   - **Conventions**: standards files, branch and commit-message style (from `git log`), and the lint, type and test commands from the project's manifests and CI config.
   - **Environment**: OS, shell, and toolchain quirks, verified with a quick version check rather than assumed. Check that Bash works, since the lean agents depend on it.
   - **Design reference**: the absolute path of `codebase-design/SKILL.md`, which sits next to this skill's own base directory (`../codebase-design/SKILL.md`). Implementers have no Skill tool, so they read it by path when an interface's shape is in question.

   - **Spec**: read it whole, once. Your scope calls, deviation decisions and model plan depend on it. Then decide how subagents read it. A spec under ~400 lines: they read it whole, and `project.md` says so. A longer one: map each ticket to the sections it covers, and list the **cross-cutting sections** in `project.md` (constraints, non-functional requirements, testing decisions, out of scope, rollout, glossary) so every implementer and reviewer reads those as well.

   Build the **task graph** from the tickets' blocking relationships, find the **frontier** (tickets whose blockers are all merged), and create the integration branch (phase 1's, in a phased run). Create the deviations file on it from the template if it doesn't exist yet, and commit it. If the tracker closes work through PRs, or the user asks for one, open a draft PR after the first merge (a branch with no commits ahead of its base can't open one), marked as closing the spec and its tickets, or only the phase's tickets in a phased run.
3. **Plan models and tools** for the target tickets (see [Model choice](#model-choice)), with refinement off. Write the plan to the task graph and set the plan gate in **State** to `gate 1 pending`.
4. **First gate: the plan.** Before launching anything, send the user the plan as one message, then ask with `AskUserQuestion`. Without that tool, end the message with the two choices in plain text and wait.
   - **The table**: `Ticket | Impl | Review | Tools | Why | Refine?` from model-plan's report, with effort inline (`haiku · low`). Leave out "Make it cheaper" and "Escalate if"; you act on those in **Prepare**. Below it go the Mix line, the Acceptance line, and only the run-level bullets that need the user, such as a spec gap to settle or a human gate.
   - **The question** always has both options:
     - **Confirm and proceed**: refinement stays off.
     - **Turn on refinement**, described as `Refines the <n> flagged tickets ready now; the other <m> are refined just before they launch, applied directly.` When no frontier ticket is flagged, say that none is ready to refine now.

     List first and mark "(Recommended)" **Turn on refinement** when a frontier ticket is flagged under `Refine?`, otherwise **Confirm and proceed**.
   - **"Other"** is an override. Apply a per-ticket one to the task graph, record a general one ("no haiku") under **Process rules**, and ask again with the updated table.

   Record the choice under **Process rules**. On **Confirm and proceed**, or on **Turn on refinement** with no frontier candidate, set the plan gate to `confirmed` and go to **Prepare**. Otherwise go to the second gate.
5. **Second gate: refinements.** Only when the user turned refinement on and the frontier has candidates. Nothing launches until it's confirmed.
   1. Run the first pass over the frontier's candidates (see [Refinement](#refinement)), but write nothing to the tracker: the proposals stay in `logs/refine-1-*`. Set the plan gate to `gate 2 pending: logs/refine-1-*`.
   2. Ask the pass's **needs decision** items with `AskUserQuestion`, up to 4 per call, each as one question with the refiner's recommendation listed first and marked "(Recommended)". Add each answer to the plan gate as it comes (`answered: #24 AC 2 = 200 ms`), so a resume doesn't ask again.
   3. Resolve the conditional splits by the answers (see [Refinement](#refinement)). Re-plan the refined tickets from their body plus their proposal file, and the children from their body files.
   4. Send the changed rows only: the first gate's columns plus a **Change** column (`split → new-1, new-2`, `AC 3 made checkable`). Each child gets its own row, and a refined ticket's model change shows as `opus → sonnet`. End with `<n> tickets unchanged`. Then ask:
      - **Confirm and proceed**, listed first and marked "(Recommended)": apply the accepted proposals and answers to the tracker, and record them (see [Refinement](#refinement)).
      - **Launch original plan**, described as `Drops these refinements, turns refinement off, and launches the plan from the first gate.` Set each candidate's `Refine` to `discarded` and refinement to off under **Process rules**.

      "Other" is a partial answer ("keep #20 whole", "#31 on opus"). Apply it to the proposals or the task graph and ask again with the updated rows.

   Either way, set the plan gate to `confirmed`. Tickets planned later in the run don't come back to either gate.
6. **Prepare.** Write any agent variants the plan calls for, and act on its run-level suggestions before launching anything. In particular, when several tickets need the same research (a codebase area, external docs), run one explorer that saves a note to `notes/`, and name the relevant note paths in each implementer's prompt. Don't let several implementers research the same thing.

## Ticket loop

Run every frontier ticket in parallel, in the background.

1. **Implement.** Spawn the ticket's implementer agent with `isolation: "worktree"` and the planned model and effort. Prompt:
   ```
   Project: <repo>/.orchestration/project.md
   Ticket: <id> <title>. Branch: <branch per project.md convention>.
   Spec: <the sections this ticket covers, e.g. §3.2, §5.1; omit when project.md says to read the spec whole>
   Decisions: <IDs of the accepted entries it touches, e.g. DEC-4, DEV-2>
   Notes: <at most 3 lines, only what no file holds>
   ```
   You pick the entries that apply; subagents never read `HANDOFF.md`. Name them by ID only: the implementer reads their rows in the deviations file itself. Use `Notes` for what no file holds:
   - a run decision that touches the ticket
   - a sibling's lesson
   - a pattern to copy
   - a research-note path
   - a gotcha

   Give a reviewer the same IDs, so it doesn't flag a settled choice.
2. **Triage the report.** Settle one-way doors, blockers and out-of-scope findings (see [Decisions](#decisions)). A blocker that says "missing tool" means the plan missed a need: add a variant (see [Agents and tool profiles](#agents-and-tool-profiles)) rather than switching to `general-purpose`. Tell the user only what [Talking to the user](#talking-to-the-user) calls for.
3. **Review.** Spawn the ticket's reviewer agent with the planned model. `<base>` is the merge-base of the integration branch and the head. Prompt:
   ```
   Project: <repo>/.orchestration/project.md
   Ticket: <id>. Base: <sha>. Head: <sha>. Implementer model: <model>.
   Spec: <the same sections as the implementer>
   Decisions: <the implementer's IDs, plus any it proposed that you just accepted>
   Focus: <at most 3 lines: risky areas, the implementer's judgment calls worth checking>
   Findings: <repo>/.orchestration/logs/<ticket>-review-1.md
   ```
4. **Fix rounds.** On `CHANGES REQUESTED`, settle any rulings the reviewer asks for first. Then SendMessage the **same** implementer the findings file and your rulings only, for example `Fix logs/17-review-1.md except F2 (out of scope → #45). Reply with the new head.` Then SendMessage the **same** reviewer to verify `<old-head>..<new-head>` into the next round's file (`<ticket>-review-2.md`). Reusing both agents avoids re-reading the ticket. After 2 rounds without approval, or on a disagreement, decide yourself or ask the user. Don't loop.
5. **Merge.** Approval covers exactly one SHA; any later commit needs re-verification. Merge that SHA: `git merge --no-ff <sha> -m "Merge ticket <id>: <title>"`. On a conflict, `git merge --abort` and send the implementer back to merge the integration tip. Name the conflicting files and how to settle them, not the story behind them. The reviewer then verifies the merge commit. Resolve the ticket the way the tracker closes work. Message in-flight implementers only if the merge touches their area.
6. **Advance.** Write the merge checkpoint to `HANDOFF.md`, including the merged ticket's `Lesson`. That's one line from the implementer's and reviewer's reports on what the next ticket in this area should know: where the code lives, a test seam, what turned out harder than planned.

   Some fix rounds on a split's child are caused by the cut itself: siblings disagreeing on a contract, a conflict between children, or a criterion that fell between them. Start that child's `Lesson` with `seam:`. A seam lesson stops further splits in its area for the rest of the run, because model-plan and the refiner read it as measured evidence.

   If it was the last child of a split, resolve the parent too. Recompute the frontier. With refinement on, run a pass over the newly ready candidates. Launch the other ready tickets right away, and the refined ones once they're re-planned.

Do merges, log updates and tracker chores yourself. Spawning an agent for them costs more than doing them.

## Talking to the user

Every line you write stays in your context for the rest of the run, and output tokens cost the most. Write to the user only for:

- **Something that waits on them**: a decision or an approval.
- **A merge**, in one line: `#17 merged 56f659c · 1 fix round`.
- **A change to the plan**, in at most 2 lines: a blocker, a re-tier, a scope ruling.

Stay silent on launches, review starts, fix rounds, re-verifications and retries, and write nothing before a tool call. The one exception is a gate's table, which goes out as a message right before its question. Put everything from one wake-up in one message. Don't recap what's still in flight. When the user asks for status, answer from `HANDOFF.md`'s **State** in a few lines, and if the app asks for one after a long silence, answer in one line.

The two gates, the refinement questions and the final report are as long as their content needs.

## Model choice

Load `craftsman:model-plan` once the task graph exists and run it over the target tickets. It owns the rubric: the cheapest model, effort and tool profile that get it right the first time, judged by uncertainty and blast radius rather than size. Record each ticket's implementer and reviewer model and tool profile in the `HANDOFF.md` task graph, with the reason for any `opus` or extra tools, and its Acceptance line under **Process rules**.

Re-plan a ticket only when the evidence changes: it failed review twice, a sibling ticket showed its area is harder than planned, an agent reported a missing tool, or a refinement changed it. A split's child that failed review twice moves up a tier; it's never split again. Re-plan newly added tickets, split children included, when they join the target. A re-plan after the start needs no gate: tell the user the new models in at most 2 lines.

## Refinement

Only while **Process rules** say refinement is on. The scoping rubric and the proposal format live in `craftsman:ticket-refine`. Your job is to pick the candidates, apply the changes and ask the user.

- **Candidates**: only the tickets model-plan flags under `Refine?`. Some tickets are never candidates:
  - a ticket in flight
  - a split's child
  - a ticket in an area with a `seam:` lesson

  A sibling that failed review twice, or turned out bigger than planned, isn't a reason to refine by itself. Re-plan the area's waiting tickets, give their implementers the sibling's lesson as a `Notes` line, and refine only what the re-plan flags. Each ticket is refined at most once. A "keep whole" verdict counts as its refinement, and so does a proposal the user turned down at the second gate, even if refinement is switched back on later. The one exception is a conditional split that you dropped because the user answered differently: re-check that ticket once in the next pass.
- **When**: once at the start, in the second gate (see [Start or resume](#start-or-resume)), over the frontier's candidates, then just in time, in **Advance**, over the candidates that just became ready. Their blockers' lessons are known by then. Ready tickets that aren't candidates don't wait for a mid-run pass.
- **Run a pass**: one `craftsman:refiner` for all the pass's candidates, on `sonnet`. Use `opus` only when a candidate has open design questions, since a weak recommendation there can settle a one-way door. "Prove the cut" candidates stay on `sonnet`, because the test is concrete. Prompt:
  ```
  Project: <repo>/.orchestration/project.md
  Tickets: <ids>, flagged for <model-plan's signal per ticket>
  Lessons: <the Lesson lines of each ticket's blockers and same-area tickets, each with its merge's file list from `git diff --name-only <sha>^1 <sha>`>
  Decisions: <IDs of the accepted entries that touch these tickets>
  Write to: <repo>/.orchestration/logs/refine-<pass>-
  ```
- **Apply the neutral changes yourself**, using the refiner's files as they are, with the tracker's write commands in [references/trackers.md](references/trackers.md). Don't retype them. At the start, apply them only once the user confirms the second gate.
  - Refine: append the refiner's section file to the ticket body.
  - Split: create the children from their body files, with their blocked-by edges. They inherit the parent's blockers and become its sub-issues. Add a `Split into:` line to the parent; it stays open as the umbrella and never launches. Dependents keep waiting on the parent, which resolves when its last child merges. The exception is a dependent the refiner names as needing only some children: point it at those children instead.
- **Ask about the rest**: put every **needs decision** item of the pass in one message, each as a question with the refiner's recommendation. Mark the affected tickets `awaiting decision` in the task graph and keep running everything else. Apply the answers the same way. A conditional split goes with the questions it depends on. Apply it only if the user accepts every answer it assumes; otherwise drop it and queue the ticket for the re-check. At the start, the second gate asks these questions before anything launches, so no ticket waits as `awaiting decision`.
- **Re-plan** every refined ticket and every child with model-plan before it launches.
- **Record**:
  - every candidate's verdict in the task graph's `Refine` column, for the final report
  - neutral refinements as run decisions (`2026-10-25 #20: split into #31–#32, mechanical`)
  - a scope change the user approves as a `DEV-n` row (see [Decisions](#decisions))

## Decisions

- **Deviations** an implementer reports, or a scope change the user approves during refinement: add a `DEV-n` row to the deviations file as `proposed` right away, with the affected requirement, reason and impact. Accept or reject it before merging (ask the user when it's a product choice), then update that row's status and, after the merge, its merge SHA. A refinement scope change the user already approved goes straight in as `accepted`; at the start, only once the second gate is confirmed.
- **One-way doors** an implementer proposes (schema, public API, data formats, new dependencies, anything costly to undo): settle them before merging the same way, as `DEC-n` rows under Implementation decisions.
- **Writing the deviations file**: append or edit single rows; the file stays small, so never rewrite it whole. Commit each change on the integration branch (`docs: record DEV-3`). While an entry is `proposed`, list its ID under **Waiting on a decision** in `HANDOFF.md`, and remove it once it's settled.
- **Out-of-scope bugs**: choose a new ticket, folding it into an existing ticket, or a fix now. Log the choice.
- **Human gates** (manual verification, a decision only the user can make): ask before merging.
- **User overrides** ("only the next ticket", "opus only where needed"): record them under **Process rules** so they survive handoff.
- **Run decisions** (ordering, scope calls, process choices that don't change the product): `HANDOFF.md` only.

## Phases

Only when the tickets carry `phase:` labels. Each phase is one deploy: it ships as its own PR, and the next phase builds on it only once it's live.

- **Branch**: each phase gets its own integration branch, `<integration>-phase-<n>`, cut from the base branch when the phase starts. The frontier never crosses a gate, because every ticket of the next phase is blocked by it.
- **End of a phase**: when its last ticket merges, run [Finish](#finish) for the phase: final checks, its PR, the cost record. Then stop. Set **State** to `waiting on gate #<id>: phase <n> deployed and healthy`, and send one message with the PR, and the gate's checklist and rollback line as the gate ticket has them. Merging and deploying are the user's.
- **Resume at a gate**: check that the phase's PR is merged, with the tracker's merge-state command. If it isn't, say so and stop. Otherwise put the gate's checklist to the user with `AskUserQuestion`, quoting each item, with two answers: **All done and healthy**, or **Something is unhealthy**. On all done, close the gate ticket with their answer as its comment, fetch, cut the next phase's branch from the updated base, recompute the frontier and carry on. Re-plan the next phase's tickets only when the earlier phases changed the evidence (see [Model choice](#model-choice)).
- **A failed gate**: quote the gate's rollback line. Rolling back is the user's call, since they act on production. Turn their description of the symptom into a fix ticket with the same `phase:` label, blocking the gate, and run it through the [ticket loop](#ticket-loop) on `<integration>-phase-<n>-fix-<k>`, cut from the base. Its final checks pass the symptom to acceptance as a case. Once its PR merges and deploys, check the gate again. Record a `gate:` lesson in the task graph (what broke, and the signal that caught it), and a `DEV-n` row if the fix changes the spec.

## Finish

In a phased run, this runs at the end of every phase, on that phase's branch.

1. When every target ticket is merged (every ticket of the phase, in a phased run), **pause and ask the user** before the final checks.
2. **Final checks.** Run both in parallel on the integration head, and set **State** to `final checks, round 1`.
   - **Review**: a `craftsman:reviewer` agent reviews the whole integration branch against its base, with the spec plus the accepted entries in the deviations file as the Spec source, into `logs/final-review-1.md`.
   - **Acceptance**: the agent the Acceptance line names (`craftsman:acceptance`, or its variant) runs the integrated build against the spec's user stories. Skip it when that line says so. Prompt:
     ```
     Project: <repo>/.orchestration/project.md
     Base: <sha>. Head: <integration sha>.
     Spec: <the user stories and constraints sections; omit when project.md says to read the spec whole>
     Decisions: <IDs of the accepted entries that change a story>
     Phase: <n> of <m>; omit when the run isn't phased
     Symptom: <the user's words, after a failed gate; omit otherwise>
     Report: <repo>/.orchestration/logs/final-acceptance-1.md
     ```

   Settle what either asks you to rule on first. A failure that traces to the spec rather than the code (a story that clashes with an accepted entry, or names no outcome) is a deviation or a question for the user, not a fix. A `BLOCKED` acceptance goes to the user: they supply what's missing, or its stories join the manual QA list. When the report gives a run recipe, write it to `project.md`'s **Run** line.

   Then one implementer fixes the review findings and the acceptance failures together, as in a ticket's fix rounds: `Fix logs/final-review-1.md, and A1–A2 in logs/final-acceptance-1.md. Reply with the new head.` The same reviewer verifies the fix diff and the same acceptance agent re-checks the failures, into the next round's files. Merge the head that both pass. After 2 rounds without both, decide yourself or ask the user.
3. If a draft PR exists, call the Skill tool with `craftsman:pr` and write its body from what the run already holds: the tickets and their lessons, `git diff --stat <base>...<integration>`, the final review's verdict and checks, the acceptance report, and the accepted entries in the deviations file. Keep its closing references, set it with the tracker's PR-body command, then mark it ready for review. Otherwise resolve each remaining ticket the way the tracker closes work.
4. Send one consolidated final report: tickets with merge SHAs and review outcomes, the deviations file's path with a one-line count of entries by status (don't copy the entries), the acceptance verdict with the stories left for manual QA, and risks. With refinement on, add one line computed from the task graph. It covers three things:
   - **Savings**: tickets refined and split, and how implementer tiers moved from first plan to final.
   - **Accuracy**: fix rounds on split children, and seam breaks.
   - **Gate precision**: how many candidates came back "no change".

   For example: `6 refined, 2 split into 4 · opus 4→1 · sonnet 3→7 · split children 1 fix round in 4 · 0 seam breaks · 3 of 9 candidates no change`.

   **Cost**: run `node <scripts>/cost.mjs record <repo>`, where `<scripts>` is `../retro/scripts` next to this skill's base directory. It measures the run from Claude Code's transcripts, adds it to the cost ledger shared by every project, and prints a per-ticket summary. Put each ticket's total in the task graph's **Cost** column, and its first line and run-level line in the report. Give no token or dollar figure it didn't print. If `node` is missing or the script fails, write `Cost: not measured` with the reason. After any phase but the last, end the report with the gate (see [Phases](#phases)) and stop. After the last phase, or a run without phases: if any ticket took a fix round or moved up a tier, acceptance failed a story, or a gate failed, end the report by suggesting `/craftsman:retro run`, which reads the evidence this run left in `.orchestration/`. Then remove the ticket worktrees and any `.claude/agents/craftsman-*` variants you wrote.

## Keeping your context small

- Act on subagent reports. Open a diff or one linked log only when you need it to decide something. Never read `logs/` or `notes/` for background.
- Point, don't paste. Text that's already in a file reaches an agent as the file's path or the entry's ID, never as your copy:
  - decisions by ID
  - review findings by their file
  - refiner proposals by `--body-file`

  Instructions carry the files and the decision, not the story behind them.
- When resuming, the State section of `HANDOFF.md` is enough. Don't re-read finished tickets' logs, notes or diffs.
- Use `git log --oneline -20` and `git diff --stat`, not full diffs.
- If resuming an agent with SendMessage fails (for example "worktree could not be verified" after a rate limit), start a fresh agent of the same type without isolation and tell it to continue in the existing worktree path and branch.
- On Windows, keep temporary worktree paths short to avoid MAX_PATH failures.
