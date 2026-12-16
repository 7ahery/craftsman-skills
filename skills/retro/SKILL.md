---
name: retro
description: Look back at a coding session or a craftsman orchestration run and suggest changes to the agent's environment rather than the code (automated checks, coding standards, navigation pointers, steering files, tool economy, information access, spec gaps), plus any craftsman rule that misfired, checked against measured token cost. Use after a build, especially one that went sideways.
disable-model-invocation: true
argument-hint: "<'run' for the last orchestration run, a session to look at, or omit for this session>"
---

# Retro

Target: $ARGUMENTS

You suggest improvements to the coding agent's **environment**, so the next build starts from a better one. You propose; the user picks what to apply.

## 1. Read the evidence

Read the primary sources for what the user named. With no target, look at the current session; when `.orchestration/HANDOFF.md` exists and the user says "run", look at the last orchestration run.

**A session**: this session's transcript, or one the user names. Claude Code keeps transcripts as `.jsonl` files under `~/.claude/projects/<encoded working directory>/`. Search them with `rg` for the moments that cost something (failed commands, retries, long searches, corrections from the user) rather than reading them whole.

**An orchestration run** left its evidence in `.orchestration/` and the deviations file. The run is over, so the rule that nobody browses `logs/` no longer applies, but read narrowly, in this order:

1. What it cost. Run `node <this skill's base directory>/scripts/cost.mjs record <repo>`, then `… analyze`. `record` adds the run to the cost ledger in `~/.claude/craftsman/costs.jsonl`, which a run that stopped before Finish isn't in yet; recording a run twice changes nothing. `analyze` checks model-plan's rules against every run in the ledger, from every project. Without `node`, skip this step and say so.
2. `HANDOFF.md`'s task graph: fix rounds per ticket, first-plan against final models, refine verdicts, `Lesson` lines (`gate:` and `seam:` ones especially), and the run decisions. A `gate:` lesson is a failure in production that every check let through: look for the missing test at a higher seam (Automated checks), a "Healthy when" too loose to catch it, or a phase cut that put dependent changes in one deploy (Spec gaps).
3. The reviewers' findings: `rg -n '^F[0-9]+\.' .orchestration/logs/*-review-*.md`. A finding that recurs across tickets is the strongest signal a run produces. Open a whole findings file only for a finding you need the context of.
4. The acceptance reports (`final-acceptance-*.md`, or `phase-*-acceptance-*.md` in a phased run): failures (`A1.`), spec gaps and the manual QA list. A story that failed acceptance after every ticket passed review points at a missing test at a higher seam (Automated checks) or a story the spec left unobservable (Spec gaps).
5. The deviations file: deviations and one-way doors the spec left open.
6. The check logs (`*-checks.log`), for slow or noisy commands. `tail` them; don't read them whole.

## 2. Find the candidates

Look for candidates in these categories. Each names when to use it.

- **Navigation**: how easily did the agent find the right files? Are there hidden dependencies between files? Would a **navigation pointer** help? _Use when_ the agent took a long time to find something.
- **Automated checks**: could a lint rule, a type, a test or a filesystem check have caught a mistake the agent made? Read the repo's own check command first (its manifest's `lint`/`check` scripts, its CI workflow), so a check that exists but sits unwired or silently broken is the finding, not a reinvention. A repo with no **guardrail** (no pre-commit hook and no CI job running its lint, type and test commands) is a finding in its own right. _Use when_ the agent made a mistake a check could have caught, or the repo has no guardrail at all.
- **Coding standards**: should the reviewer enforce a new rule, or should a rule be removed or clarified? Classify the violation first. A **mechanical** one (a fixed syntactic pattern, a banned API, an import shape, a file-location rule) gets a deterministic check: a custom rule in the repo's linter, a pre-commit hook or a CI job, whichever is cheapest given the repo's language and existing guardrail. Prefer building the check to writing the rule. Keep the standards file for genuine **judgement calls** (cross-file consistency, matching the surrounding style), which no check can replace. _Use when_ the reviewer missed a mistake, or the same Standards finding recurs across tickets.
- **Steering files**: should instructions in `AGENTS.md` or `CLAUDE.md` move into coding standards or automated checks? _Use when_ a steering file is large, in the repo or the user's global scope.
- **Tool economy**: did the agent make expensive tool calls that could be streamlined? Is any custom tooling (a CLI, an MCP server) particularly token-hungry? _Use when_ the agent made an expensive call, or a check command floods its log.
- **No-ops**: instructions in steering files that don't change the agent's behaviour. _Use when_ the steering files are large and unwieldy.
- **Information access**: could the agent have had access to something it lacked (teed dev-server logs, read-only access to a third-party service)? _Use when_ a crucial piece of information wasn't available.
- **Spec gaps**: which deviations, one-way-door stops and fix rounds trace back to something the spec left open? Name what the spec should have pinned (a number, a seam, a contract, an out-of-scope line), so the next spec written with `to-spec` pins it. _Use when_ the run recorded deviations or stopped for decisions.
- **Craftsman rules**: did a craftsman rule misfire? For example, model-plan tiered a ticket too low and it failed review twice, a refinement split broke at a seam, or a refinement pass came back "no change" on most of its candidates. Name the rule and the evidence. Where `analyze` has a check for the rule, cite its figure and sample size: a measured cost beats an argument about cost. "Too few to say" is not evidence either way, so don't propose a rule change from it. These are changes to the craftsman plugin, not to this repo, so say so. _Use when_ the task graph shows re-tiers, `seam:` lessons or low gate precision, or an `analyze` check contradicts a model-plan rule.

Every candidate cites its evidence (a ticket, a finding ID, a log line, a transcript moment) and names the concrete change.

## 3. Present

Present the candidates to the user in order of severity, one short paragraph each. Apply nothing until the user picks.

## Reference

### Implementation and review

All work goes through two stages. The implementer carries the most **context pressure**: it explores, writes the code and debugs failures. The reviewer carries the least: it receives a diff and needs no exploration. So the reviewer imposes the coding standards, not the implementer, and a new standard belongs where the reviewer reads it.

### Where a change goes

- `CLAUDE.md` / `AGENTS.md` are pushed into the context of every agent working in the repo, on every turn. Use them sparingly, mostly for **navigation pointers** to other files.
- The coding standards file is read during review, not implementation. Add navigation pointers to docs folders once it passes about 1,000 lines.
- Docs are reference files reached through a pointer. Look for an existing doc before writing a new one.
- Skills suit reference whose description should sit in the agent's context, and user-invoked commands.

### Writing the change

- Point rather than paste: a pointer costs one line in context, the material it names loads only when needed. The pointer's wording decides when the agent reaches the material, so sharpen the wording before inlining the material.
- Keep each meaning in one place, so changing the behaviour is a one-place edit.
- Leave lookups to the environment (manifest scripts, config files, `--help` output). Write down only what the agent can't find by looking: the unwritten convention, the reason behind a choice, the gotcha.
- State the behaviour you want. A prohibition draws attention to the thing it forbids; keep one only as a hard guardrail, paired with what to do instead.
