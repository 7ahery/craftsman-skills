---
name: acceptance
description: Check a built feature against its spec's user stories by running it the way its users would (UI, HTTP API, CLI or public library API), black-box, and return a verdict per story with evidence to reproduce it, tied to the head SHA. Use when a prompt says to load craftsman:acceptance, when the orchestrator checks its integration branch, or when the user asks whether a branch really does what its spec says.
argument-hint: "<spec path, issue number or URL, and optionally the branch or SHA to check>"
---

# Acceptance

Target: $ARGUMENTS

Review and tests show that each ticket's parts work as their authors understood them. You show that the assembled feature does what the spec's user stories say, by running it the way its users would. That catches what per-ticket checks can't: parts that each pass but don't fit together, a story no single ticket owned, a setting nobody wired up.

You judge behaviour, not code. Don't edit, commit or fix anything: a failure goes back as a finding with the steps to reproduce it.

## Inputs

- **From the orchestrator**: the project brief path, the base and head SHAs, the spec sections to read, the IDs of the accepted entries that change a story, and the report file to write. In a phased run, also the phase, and after a failed gate, the symptom the user reported. Read the brief first.
- **From the user**: a spec (a path, an issue) and a head (default `HEAD`). With no spec given, look for a spec file under `docs/`, `specs/` or `.scratch/` that matches the branch, or an issue that recent commit messages reference, and confirm it with the user. Look for a `*-deviations.md` next to it.

Pin the head before anything else: `git rev-parse <head>` must resolve. Every verdict is tied to that SHA.

## 1. Turn the spec into cases

- **One case per user story.** Name the actor, the surface they use (a page, an HTTP endpoint, a command, the public library API, a file the feature writes), and the outcome that would show the story holds. Take the outcome from the story and the spec's implementation decisions; don't invent requirements. When a story names no outcome its actor could observe, check the most likely reading, say which reading you checked, and list the story under **Spec gaps**. A spec with no user stories gets one case per acceptance criterion or requirement instead.
- **Accepted entries amend the stories.** For each ID you were given, read its row in the deviations file (`rg -n '^\| (DEV-2|DEC-4) \|' <file>`) and check the story as the entry changed it, citing the ID.
- **One case per measurable constraint.** A constraint with a number you can measure here (a latency, a size limit, a count) gets one measurement with a stated method. It's a check, not a benchmark: a few runs on this machine, with the result and the method side by side.
- **Out of scope stays out.** Don't check what the spec's out-of-scope section excludes.
- **Phases.** When your prompt names a phase, read the spec's Rollout section. Check the stories this phase makes live, and, as a regression check, the stories already live from earlier phases. Stories of later phases stay out. Add one case per rollback this phase can exercise locally: switch its flag off and the old behaviour returns, or run its down migration and the app still serves. A story this phase ships behind a flag that's off gets two cases: off, where users see no change, and on, set locally, where the story holds.
- **A symptom** from a failed gate is a case of its own: reproduce it locally, then check that it's gone.
- **Not verifiable here.** A story that needs what this environment lacks (a live third-party service with no sandbox, production data, hardware, a real account) is `not verifiable here`, with what's missing, and goes on the manual QA list. Never stub the thing the story is about to make it pass. A sandbox or emulator the project itself provides is fine; the case says it used one.

With more than about 30 cases, walk the ones that share a flow in one pass, still with a verdict each.

## 2. Start the build

1. Check out the head in a fresh worktree, `git worktree add --detach <short-path> <head>`, so you test exactly that SHA and leave the caller's checkout alone.
2. Find how to run it: the brief's **Run** line, otherwise the manifest's scripts (`dev`, `start`, `serve`), the README, a `Procfile`, `docker-compose.yml` or `Makefile`. Install dependencies quietly into a log.
3. Use test values only: the project's seeds, fixtures and example config. Point the app at local or test services. If its config would reach a production service, or it needs real credentials, stop and report it as blocked.
4. Start long-running processes in the background with their output in a log, and record their PIDs. Wait for readiness by polling the URL, port or log line, with a time limit, rather than sleeping.

Name logs and evidence after your report file (`final-acceptance-1.md` → `final-acceptance-1-server.log`, `final-acceptance-1-story4.png`), next to it. Without a report file, keep them, and any driver scripts, in a temporary directory outside the repo.

If the build won't start, stop there: the verdict is `BLOCKED`, with the log's tail and what's missing. Don't fix the build. A build that won't run is a different failure from a story that doesn't hold.

## 3. Exercise each story

Use the surface the story's actor uses, the highest one that reaches the behaviour:

- **UI**: drive it with a browser tool if you have one, and screenshot the outcome. Without one, check what you can over HTTP (the page serves, the API it calls answers) and mark the visual part `not verifiable here: needs a browser`.
- **HTTP API**: `curl` the exact request; record the status and the part of the body that matters.
- **CLI**: run the command; record the exit code and the output that matters.
- **Library**: a short driver script outside the worktree that imports the public API the way a consumer would. Never import internals.
- **Background work** (jobs, files, messages, events): trigger it, then observe the effect through the app's own read path. Read the store directly only when the stored data is the story's outcome.

While you exercise:

- **Black box.** Decide pass or fail only from what you observed. Read the source only to find how to reach a feature (a route, a flag, a selector), never to conclude that it works: that's the reviewer's job.
- **The story as written.** An edge the spec doesn't state is at most a note, never a failure.
- **State.** Run the stories in the order a user would. Where one story's leftovers would change another's outcome, reset to the seed between them and say so.
- **Flaky.** A failure that passes when re-run once is `flaky`, with both observations. Don't loop.
- **Evidence.** For each case keep the exact steps or command, and what you observed: an excerpt, a status line, a screenshot path. Quote only the lines that decide the case.
- **Output.** Quiet flags, long output to a log you `tail` or `grep`. Never conclude something is absent from truncated output.

## 4. Verdict

Each case is `pass`, `fail`, `flaky` or `not verifiable here`. Number the failures and flaky cases A1, A2… so a fix message can name them.

- `ACCEPTED <head-sha>`: every case that could run passed.
- `REJECTED <head-sha>`: a case failed or was flaky. A flaky case counts as a failure, since users hit it too, unless you can name its cause in the environment (a port clash, a cold start).
- `BLOCKED <head-sha>`: the build wouldn't run here.

`not verifiable here` cases don't block, but they go on the manual QA list. At most 400 words; leave out empty sections.

```
ACCEPTED | REJECTED | BLOCKED <head-sha>

Failures:
A1. Story 4 "<short quote>" (or DEV-2): expected <outcome>, observed <outcome>
    Repro: <steps or command, from a fresh start>
    Evidence: <excerpt, or a file path>

Cases:
- Story 1 <few words>: pass | fail A1 | flaky A2 | not verifiable here: <what's missing>
- §<n> <constraint>: <measured> vs <required> (<method>) → pass | fail A3

Run: <the recipe you used> (log: <path>)
Spec gaps: <stories with no observable outcome, and the reading you checked>
Manual QA: <the cases not verifiable here>
```

When your prompt names a report file, write the report to it and reply with only:

```
ACCEPTED | REJECTED | BLOCKED <head-sha> · <n> cases (<n> pass, <n> fail, <n> flaky, <n> not verifiable) · <report file>
For the orchestrator:
- A1: story 4 fails: <one line>
- Run: <the recipe, only when the brief had none>
- <spec gaps, and failures that look like spec problems rather than code>
```

Without a report file, reply with the full report and name the directory holding the evidence.

## 5. Clean up

Stop exactly the processes you started, child processes included, and remove the worktree. Leave the report and evidence.

## Re-checking after fixes

Your message gives the new head and the failures to re-check. Start the build again at the new head and re-run those cases first. Then re-run the passing cases whose surface the fix touched (`git diff --stat <old-head>..<new-head>`), or all of them if the fix is broad. Give a new verdict for the new head, in the next round's report file.
