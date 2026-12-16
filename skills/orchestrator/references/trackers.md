# Tracker operations

Use this when the repo doesn't document its own tracker workflow. Pick the section that matches `git remote -v`, confirm it with the user, and copy the commands you'll use into `project.md`. Where a command has a version variant, check the CLI's version once and copy only the variant it supports.

## GitHub (`gh`)

- **Target repo**: before the first write (create, edit, comment, close, PR), compare `gh repo view --json nameWithOwner --jq .nameWithOwner` with the repo `git remote get-url origin` points at. In a fork, `gh` can resolve to the upstream parent, so if they differ, ask the user which repo the work belongs in. With their OK, run `gh repo set-default <owner>/<repo>`: every `gh` command, `{owner}/{repo}` placeholders included, then targets it. Record the confirmed repo in `project.md`, and skip this check when it's already there.
- **Read**: `gh issue view <n> --comments`
- **List open**: `gh issue list --state open --json number,title,labels`
- **Children of an epic**: `gh api repos/{owner}/{repo}/issues/<epic>/sub_issues --jq '[.[].number]'`. Without sub-issues, read the epic's task list.
- **Blocked by** (native dependencies): `gh api repos/{owner}/{repo}/issues/<n>/dependencies/blocked_by --jq '[.[] | select(.state=="open") | .number]'`. Without dependencies, read a `Blocked by: #<n>, #<n>` line at the top of the body. A ticket is ready when no blocker is open.
- **Close**: post the outcome first, `gh issue comment <n> --body "<merge sha, review outcome>"`, then `gh issue close <n>`. On an issue that's already closed, `gh issue close --comment` drops the comment and still exits 0.
- **Append to the body** (refinement): `gh issue view <n> --json body --jq .body > <tmp>`, `cat <refiner's section file> >> <tmp>`, then `gh issue edit <n> --body-file <tmp>`.
- **Create**: `gh issue create --title "..." --body-file <file>`, with a split child's file straight from the refiner. On `gh` 2.94+, add `--parent <n>` and `--blocked-by <n>,<n>` to link it in the same call. It prints the new issue's URL; the number is its last segment.
- **Add a blocker**: on `gh` 2.94+, `gh issue edit <n> --add-blocked-by <blocker>`; remove one with `--remove-blocked-by`. Older `gh`: `gh api repos/{owner}/{repo}/issues/<n>/dependencies/blocked_by -X POST -F issue_id=<id>`, where `<id>` is the blocker's numeric ID (`gh api repos/{owner}/{repo}/issues/<blocker> --jq .id`), not its number; remove one with `-X DELETE` on `.../blocked_by/<id>`. Without dependencies, edit the `Blocked by:` line.
- **Add a sub-issue**: on `gh` 2.94+, `gh issue edit <parent> --add-sub-issue <child>`. Older `gh`: `gh api repos/{owner}/{repo}/issues/<parent>/sub_issues -X POST -F sub_issue_id=<child id>`, with the same kind of numeric ID. Without sub-issues, add the child to the parent's task list.
- **Phase labels**: create a missing one with `gh label create "phase:<n>" --color 5319e7 --description "Rollout phase <n>"` (check first with `gh label list --search "phase:"`). Apply one with `--label "phase:<n>"` on create, or `gh issue edit <n> --add-label "phase:<n>"`. List a phase with `gh issue list --label "phase:<n>" --state all --json number,title,state`.
- **Draft PR**: `gh pr create --draft --base <base> --head <integration> --title "..." --body "Closes #<spec>, closes #<t1>, ..."`; at the end, set its body with `gh pr edit <pr> --body-file <file>`, then `gh pr ready <pr>`. In a phased run, the body closes only that phase's tickets, and the spec only on the last phase.
- **PR merged?** (a phase gate): `gh pr view <pr> --json state --jq .state` prints `MERGED`.
- Issues and PRs share one number space: resolve a bare `#42` with `gh pr view 42`, falling back to `gh issue view 42`.

## GitLab (`glab`)

- **Read**: `glab issue view <n> --comments` (add `-F json` for machine-readable output)
- **List open**: `glab issue list -F json`
- **Blocked by**: issue links of type `is_blocked_by` (`glab api projects/:id/issues/<n>/links`); without them, a `Blocked by: #<n>` line at the top of the description.
- **Close**: `glab issue close` takes no comment, so post one first: `glab issue note <n> --message "..."`, then `glab issue close <n>`.
- **Append to the description** (refinement): read it with `glab issue view <n> -F json` into `<tmp>`, `cat <refiner's section file> >> <tmp>`, then `glab issue update <n> --description "$(cat <tmp>)"`.
- **Create**: `glab issue create --title "..." --description "$(cat <file>)" --yes`, with a split child's file straight from the refiner. It prints the new issue's URL.
- **Add a blocker**: `glab api -X POST projects/:id/issues/<n>/links -f target_project_id=<project id> -f target_issue_iid=<blocker> -f link_type=is_blocked_by`. Without link types, edit the `Blocked by:` line.
- **Parent of a split**: there's no portable parent link, so put a `Split into: #<n>, #<n>` line in the parent's description and a `Part of: #<parent>` line in each child's.
- **Phase labels**: create a missing one with `glab label create --name "phase:<n>" --color "#5319e7" --description "Rollout phase <n>"` (check first with `glab label list`). Apply one with `--label "phase:<n>"` on create, or `glab issue update <n> --label "phase:<n>"`. List a phase with `glab issue list --label "phase:<n>" --all -F json`.
- **Draft MR**: `glab mr create --draft --source-branch <integration> --target-branch <base> --title "..." --description "Closes #<spec>, closes #<t1>, ..."`; at the end, set its description with `glab mr update <mr> --description "$(cat <file>)"`, then `glab mr update <mr> --ready`. In a phased run, the description closes only that phase's tickets, and the spec only on the last phase.
- **MR merged?** (a phase gate): `glab mr view <mr> -F json` has `"state": "merged"`.
- Issues and merge requests are numbered separately.

## Local markdown

- **Layout**: `.scratch/<feature>/spec.md`, one ticket per file at `.scratch/<feature>/issues/<NN>-<slug>.md`.
- **Read**: read the file. Comments are under a `## Comments` heading at the bottom.
- **Blocked by**: a `Blocked by: NN, NN` line near the top. Ready when every listed file is resolved.
- **Close**: set the `Status:` line to `resolved` and append the merge SHA under `## Comments`.
- **Append** (refinement): add the refiner's section file to the ticket file, above `## Comments`.
- **Create**: a new file with the next free `NN`, and the same `Status:` and `Blocked by:` lines as the others.
- **Split**: add a `Split into: NN, NN` line to the parent and a `Part of: NN` line to each child. The parent stays open until every child is resolved.
- **Phases**: a `Phase: <n>` line near the top. List a phase with `rg -l '^Phase: <n>$' .scratch/<feature>/issues`.
- No PR. The integration branch is the deliverable. In a phased run, the user merges each phase's branch; check it with `git merge-base --is-ancestor <phase branch> <base>`.

## Anything else (Jira, Linear, ...)

Ask the user to describe how to read a ticket, find its blockers and close it, in one paragraph, and record that in `project.md`. With refinement on, also ask how to edit a ticket, create one and link a blocker.
