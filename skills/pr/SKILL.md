---
name: pr
description: Write a pull request body as a Summary visual, before-and-after Evidence, and a Merge Danger call (one-way or two-way door, blast radius). Use when writing or updating a PR body, or when the orchestrator readies its integration PR.
---

# PR body

Use this template for the PR body:

```markdown
## Summary

<diagram, diff-sketch, or tree>

## Evidence

- **Before:** <screenshot/output/failing test run>
  **After:** <screenshot/output/passing test run>

## Merge Danger

**Door:** <one-way or two-way>

<optional: description>

**Blast Radius:** <one-word description>

<optional: potential ramifications of merge>

<closing references, e.g. Closes #12, closes #14>
```

When the PR already has a body, keep its closing references (`Closes #…`): they close the tickets when it merges.

## When a craftsman run is behind the PR

The run already recorded most of what this body needs. Take it from there rather than re-deriving it:

- **Merge Danger**: each accepted `DEC-n` in the deviations file is a one-way door the run settled. Name the IDs with a few words each and link the file; don't copy the rows. Name each accepted `DEV-n` the same way, since a reader who knows the spec will expect the original behaviour.
- **Evidence**: the acceptance report is the After: its verdict (`ACCEPTED <sha>`) and, for the stories that matter most, the command and output that showed each one holds. Its files stay local, so quote rather than link, and describe a screenshot in a line. Name the stories left for manual QA. Add the final review's verdict and check run (`APPROVED <sha>`, `<command> → <result>`), and the tests that now pass at the spec's seams.
- **Summary**: `git diff --stat <base>...<head>` gives the file tree; the tickets give the call tree or flow.
- **A phased run**: the PR ships one phase. Take Merge Danger from that phase's row in the spec's Rollout section: its rollback is the way back through the door, and a one-way step listed for this phase makes the door one-way. Name the flags it ships and their state, and the gate ticket that follows the merge. The closing references cover only this phase's tickets; the spec closes with the last phase's PR.

## Sections

Skip all preambles and keep prose brief. Use the project's glossary vocabulary.

### Summary

Pick the smallest view that makes the key point clear.

- Show logic or an algorithm as pseudocode:

```text
on(save)
  if content is unchanged
    return cached result
  write new content
  return fresh result
```

- Show runtime control flow as a call tree:

```text
submitForm
  createSession
    persistPrompt
    launchAgent
  navigateToSession
```

- Show UI structure as a component tree, including state and module boundaries that matter:

```text
<SessionPage> (apps/example/src/routes/session.tsx)
  useSessionEvents()
  <SessionToolbar>
    <RunSkillButton> (packages/ui)
```

- Show file responsibility or a broad refactor as a shallow file tree:

```text
src/
├── commands/       # parses user actions
├── sessions/       # owns session state
└── transport/      # sends API requests
```

- Show component interaction, control flow, or data flow with Mermaid:

```mermaid
sequenceDiagram
    participant User
    participant UI
    participant Daemon
    User->>UI: choose command
    UI->>Daemon: send expanded prompt
    Daemon-->>UI: stream result
```

- Use `diff` when the point is what changes and the surrounding shape already exists. Match the diff shape to the topic.

For a component change:

```diff
 <SessionPage>
   useSessionEvents()
   <SessionToolbar>
+    <RunSkillButton />
   <SessionTimeline>
+    <SkillResultCard />
```

For a file-layout change:

```diff
 src/
 ├── commands/
+│   └── show-me.ts       # expands the slash command
 ├── sessions/
-└── transport.ts
+└── transport/
+    ├── client.ts
+    └── stream.ts
```

For a call-tree or call-stack change:

```diff
 submitForm
   createSession
     persistPrompt
+    expandSkillMention
     launchAgent
-  navigateToSession
+  navigateToSession
+    subscribeToEvents
```

For a state or control-flow change:

```diff
 on(save)
-  write content
+  if content is unchanged
+    return cached result
+  write new content
+  invalidate cache
```

- Show the whole block when most of it is new, when omitted context would hide ownership or order, or when the user needs a copyable target shape:

```ts
function expandSkill(command: string): string {
  const skillName = command.slice(1);
  return `use the ${skillName} skill`;
}
```

#### Guidance

Place each visual next to the short text it supports. Keep only the calls, files, props, states, and boundaries needed to answer the user's current question or the options to resolve the current discussion point.

You may use one of these, you may use several, it is unlikely you will use all of them. Use your judgement and don't overwhelm the user.

### Evidence

Concrete evidence that the change works. Show a before and after.

Screenshots are S-tier - when the environment is set up for it and the change is visual.

Execution-based evidence is A-tier. Test results, console output. Show the exact test that now fails and passes, using pseudocode.

### Merge Danger

Describe whether it's a one-way or two-way door. You can walk back through two-way doors, but not one-way doors. A PR that is cheap to roll back is lower risk. Changes that involve destructive actions or hard-to-reverse decisions are one-way doors.

The blast radius is the potential impact or scope of the changes introduced by this PR. Consider all possibilities. Examples are layout shift, breakages for consumers, mobile responsiveness, etc.
