# Project brief: <name>

Read by every implementer and reviewer. Facts only; the rules live in the skills. Write "none" where the project has nothing, so subagents don't go looking.

- Repo: `<path>` (`<remote or "local only">`)
- Spec: <where it lives>, read with `<command or path>`. <Either "Short: read it whole." or "Long: list headings with `rg -n '^#{1,6} '` (pipe the gh/glab command into it for an issue), then read the sections your prompt names plus these cross-cutting ones every time: §…, §…">. Never paste it anywhere.
- Deviations and implementation decisions: `<path>` (committed; only the orchestrator writes it). Accepted entries amend the spec. Your prompt names the IDs that touch your ticket. Read their rows with `rg -n '^\| (DEC-4|DEV-2) \|' <path>`, and look up any others the same way or by keyword. Don't read the whole file.
- Tickets: <tracker or file> (<`owner/repo`, confirmed as the write target>), read with `<command or path, incl. comments>`. Subagents never push, merge, comment on or close tickets.
- Integration branch: `<branch>`. Ticket branches: `<repo convention, default ticket/<id>-<slug>>`.
- Commit messages: <repo convention, default Conventional Commits>
- Standards sources: <files that exist, e.g. AGENTS.md and scoped ones, CONTRIBUTING.md, a glossary, ADRs>. CLAUDE.md files are already in every subagent's context: don't re-read them.
- Design reference (read only when an interface's shape is in question): `<absolute path to codebase-design/SKILL.md>`
- Checks (lint + types + tests as one command into one log): `<command> > <log> 2>&1; echo "exit $?"`, or "none: <what exists instead>"
- Run (for the acceptance check): `<start command>`, ready when `<URL, port or log line>`, seeded with `<command>`; or "not yet known" until the acceptance agent reports the recipe it used
- Pre-approved dependencies: <those the spec names, or "none">
- Research notes: `<repo>/.orchestration/notes`. Read only the notes your prompt names.
- Logs: write to `<repo>/.orchestration/logs/<ticket>-<role>-<what>.log`. Read only your own logs, plus a review findings file your prompt names. Never list the folder or read other agents' logs.

## Environment

Only what isn't obvious from the repo and would otherwise cost a subagent a failed command.

- <OS and shell>
- <how to run the project's toolchain, e.g. a language only reachable through a version manager>
- <tool versions that matter>
