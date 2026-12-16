# Contributing

## Setup

Run this once in your clone, so Git checks each commit message as you write it:

```sh
git config core.hooksPath .githooks
```

## Commit messages

Every commit and every pull request title must be a [Conventional Commit](https://www.conventionalcommits.org/en/v1.0.0/):

```text
fix(orchestrator): resume a run that stopped at a gate
```

| Type | Use it for |
|---|---|
| `feat` | Something new a user can do |
| `fix` | Something that behaved wrongly |
| `perf` | The same result for less time or fewer tokens |
| `deps` | A dependency change |
| `revert` | Undoing an earlier commit |
| `docs` | The README, this file and `docs/` |
| `style`, `refactor`, `test`, `build`, `ci`, `chore` | Anything a user wouldn't notice |

- **Skills and agents are the product, not docs.** A change to how one behaves is `feat`, `fix` or `perf`, even though the file is markdown.
- The scope is optional and lowercase, usually the skill's name.
- Add `!` when a change breaks how people use the plugin, such as renaming a command: `feat!: ...`. Say what to do about it in a `BREAKING CHANGE:` footer.

## Pull requests

Changes reach `main` through a pull request. The "Conventional Commits" check runs on its title and on every commit, and must pass before merging.

Run `claude plugin validate .` before you open one.
