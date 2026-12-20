# Delta for procedures

Procedure and artifact runs are read by opaque ids and slugs, so a list of runs says nothing about which instance of a procedure each run is. This change adds a readable `caption` derived at read time: a Procedure or Artifact element may declare a `caption::` Mustache template (the same engine as template rendering), and the reader renders it over the run context instead of storing a rendered value anywhere. A procedure or artifact that declares no template reads with its `short_name` or its name, so existing documents need no migration and the procedures bluepriNNt version does not change.

## ADDED Requirements

### Requirement: A run's caption is derived at read time, never stored
When a reader folds a run, it MUST derive the run's `caption` by rendering the procedure's `caption::` template, when the Procedure element declares one, over the run context: the run's slot values from `params` (also aliased as `slots`), `run`, `procedure`, `short_name`, `caller`, `caller_run`, `caller_step`, `step`, `status` and `def_rev`.
The derived `caption` MUST NOT be written to the run header or to any step or artifact row, and deriving it MUST NOT change any stored run data.
A procedure that declares no `caption::` MUST read with a `caption` equal to its `short_name`.

#### Scenario: A run with a caption template reads its instance values
- GIVEN the procedure `register-curators` declares `caption:: Register {{person}}`
- WHEN a reader folds a run of it started with `params` `{person: lucas}`
- THEN the folded state MUST carry `caption: "Register lucas"` and the stored run model MUST be unchanged

#### Scenario: A run without a caption template reads its short name
- GIVEN a procedure with `short_name:: Review a draft` and no `caption::`
- WHEN a reader folds a run of it
- THEN the folded state MUST carry `caption: "Review a draft"`

### Requirement: An artifact's caption is derived with the run's context
When a reader folds a run, it MUST derive each artifact's `caption` by rendering the artifact's `caption::` template, when its Artifact element declares one, over the run context plus `artifact`, `artifact_name`, `kind`, `value`, `rev` and the producing `step`.
An artifact that declares no `caption::` MUST read with a `caption` equal to its name.
The derived artifact `caption` MUST NOT be written to the Run Artifact row.

#### Scenario: An artifact with a caption template reads its produced value
- GIVEN an artifact `draft-doc` that declares `caption:: Draft: {{value}}`
- WHEN a reader folds a run whose `draft-doc` row holds `value: draft.md`
- THEN the folded artifact MUST carry `caption: "Draft: draft.md"` and its stored row MUST be unchanged

### Requirement: A malformed caption template falls back instead of failing the read
When a `caption::` template cannot be rendered, the reader MUST fall back to the default caption (`short_name` for a run, name for an artifact) and MUST NOT fail the read.
A rendered caption MUST be a single line: whitespace runs collapse to one space and the result is trimmed.

#### Scenario: An unclosed Mustache section does not break folding
- GIVEN a procedure that declares `caption:: {{#person}}unclosed`
- WHEN a reader folds a run of it
- THEN the fold MUST succeed and the caption MUST equal the procedure's `short_name`
