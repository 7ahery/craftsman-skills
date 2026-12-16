# <Spec title>: deviations and implementation decisions

Spec: <link or path>. Written only by the orchestrator; committed so it outlives the run and can feed the ADR. Accepted entries amend the spec. IDs are never reused, and rejected entries stay as a record of what was considered.

## Deviations

Where the implementation differs from what the spec says. Status: `proposed`, `accepted` or `rejected`.

| ID | Requirement | Deviation | Reason | Impact | Status | Ticket | Merge |
|---|---|---|---|---|---|---|---|
| DEV-1 | <§ and short quote> | <what we do instead> | <why> | <who or what it affects> | proposed | <ticket> | <sha, once merged> |

## Implementation decisions

One-way doors the spec left open (schema, public API, data formats, new dependencies, anything costly to undo), settled during implementation.

| ID | Decision | Reason | Alternatives rejected | Status | Ticket | Merge |
|---|---|---|---|---|---|---|
| DEC-1 | <what was decided> | <why> | <options not taken> | accepted | <ticket> | <sha> |

## Details

Only for entries too long for one row (a full format, a schema). One subsection each, headed by the ID:

### DEC-1: <title>
