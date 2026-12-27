<p align="center">
  <img src="assets/icon.svg" alt="" width="112">
</p>

<h1 align="center">Craftsman</h1>

<p align="center">
  <b>Spend tokens like an engineer.</b>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-4ade80?style=flat-square"></a>
  <img alt="Claude Code plugin" src="https://img.shields.io/badge/Claude%20Code-plugin-8b5cf6?style=flat-square">
</p>

<p align="center">
  <img src="assets/pipeline.svg" alt="How Craftsman works. You talk an idea through, then /to-spec and /to-tickets turn it into a spec and tickets. In /orchestrator, model-plan picks haiku, sonnet or opus by how unclear and how risky each ticket is, and you approve before anything is built. An optional refiner splits big or risky tickets. Agents build tickets in parallel with TDD, a separate agent reviews each one, and an acceptance check runs the real build against the user stories. You merge the PR. /retro shows what each ticket cost." width="100%">
</p>

Talk a feature through with Claude, then let the plugin write the spec, cut it into tickets, and build them with subagents while you make the decisions.

- **Budgeted per ticket:** you see which model builds and reviews each ticket, and why, before anything runs.
- **Checked twice:** a separate agent reviews every ticket, then the finished build is run against the spec's user stories.
- **You hold the gates:** you approve the plan, settle the costly-to-undo choices, and confirm each deploy in a phased rollout.
- **Works in any repo:** GitHub, GitLab or local markdown tickets, with no stack built in.

## Install

In a terminal:

```sh
claude plugin install craftsman --marketplace 7ahery/craftsman-skills
```

Then start a new Claude Code session.

### Update

To get new versions automatically, run `/plugin` in Claude Code, open **Marketplaces**, select `craftsman-skills` and turn on auto-update. It's off by default.

To update by hand, run this and restart Claude Code:

```sh
claude plugin update craftsman@craftsman-skills
```

## Build a feature

Discuss the feature with Claude first, then run these in order:

```
/craftsman:to-spec
/craftsman:to-tickets <spec>
/craftsman:orchestrator <spec>
/craftsman:retro run
```

`<spec>` is an issue number, a URL or a file path. The orchestrator shows you its model plan, builds and reviews the tickets in parallel, and finishes with an acceptance check and a PR body. `retro` then suggests what to improve before the next run.

> [!TIP]
> Session ended mid-run? Start a new one and run `/craftsman:orchestrator resume`.

## Token budgeting

What a run costs comes down to two things: which model does the work, and how much context it carries. The plugin budgets both.

| Where tokens go | What the plugin does |
|---|---|
| **Expensive models** | `sonnet` is the default and `haiku` takes mechanical work. `opus` needs a named reason, such as risky auth code or an unclear spec. |
| **Tool and skill listings** | Agents get file and shell tools only. An MCP server is added per ticket, when the work can't be done without it. |
| **Repeated research** | One explorer writes a note that several tickets share. |
| **Long output** | Command output goes to log files. Agents read the tail and report back in a few lines. |
| **Rework** | Vague tickets are flagged before launch. Turn on refinement to tighten or split them first. |
| **Lost sessions** | One handoff file holds the run's state, so a new session doesn't re-read finished work. |

To see the budget without running anything, use `/craftsman:model-plan <tickets>`.

After a run, `/craftsman:retro run` shows what each of your tickets cost and suggests what to improve.

## Use one skill

Each skill also works on its own. Run the command, or just ask:

| You want to | Run or ask |
|---|---|
| Pick a model for each ticket | `/craftsman:model-plan <tickets>` |
| Tighten or split oversized tickets | `/craftsman:ticket-refine <tickets>` |
| Check that a branch does what its spec says | `/craftsman:acceptance <spec>` |
| Learn from a session that went sideways | `/craftsman:retro` |
| Build one ticket | "Implement ticket 12" |
| Review a branch or PR | "Review this branch since main" |
| Write a PR body | "Write the PR body" |
| Work test-first | "Build this with TDD" |
| Design a module's interface | "Help me design this module" |

## What a run leaves behind

| Where | What |
|---|---|
| `.orchestration/` | Handoff log, project facts and agent logs. Never committed. |
| `<spec-name>-deviations.md` | Committed: where the build departed from the spec, and why. The spec itself is never edited. |
| `~/.claude/craftsman/costs.jsonl` | What each run cost, across all your projects. |

## Privacy

To measure cost, a script reads Claude Code's own transcripts on your machine when a run finishes or you use `retro`. It saves token counts, ticket IDs, repo names and outcomes to the local ledger above, never prompts, titles or code. The script sends nothing over the network.

`retro` also has Claude search the transcript of the session you ask about, so those excerpts become part of your conversation.

## Credits

Built on Matt Pocock's [skills](https://github.com/mattpocock/skills) and Dex Horthy's [`show-me`](https://github.com/humanlayer/skills), both MIT. Details in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## License

[MIT](LICENSE)
