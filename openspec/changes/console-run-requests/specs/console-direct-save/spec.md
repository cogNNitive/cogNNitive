# Delta for console-direct-save

## ADDED Requirements

### Requirement: A direct save carries run requests
`saveChangesToDomain` MUST write the pending `run_start` and `run_handoff` drafts into the same changeset it writes to `changes/`, in a `## NN Run Request` block, instead of leaving them for the Send action.
A changeset that carries run requests and no model change MUST still be written, because starting a run is the whole intent of that save.
The existing all-or-nothing rule MUST hold: a group that composes or validates as refused writes nothing, and the drafts it covered stay pending.

#### Scenario: A run start and a model change travel together
- GIVEN a console connected to its domaiNN folder with one pending field change and one pending `run_start`
- WHEN the person triggers Save Changes
- THEN the writer MUST produce changesets in `changes/` covering both, and both drafts MUST be cleared only after every write succeeded

#### Scenario: A run request alone is a save
- GIVEN a console with a pending `run_start` and no model change
- WHEN the person triggers Save Changes
- THEN a changeset MUST be written that holds the run request, and it MUST NOT be refused as "nothing to save"

#### Scenario: A refused group leaves every draft pending
- GIVEN a pending run request and a pending field change whose group a validation refuses
- WHEN the person triggers Save Changes
- THEN no file MUST be written and no draft MUST be cleared

### Requirement: import_console reads run requests from a changeset
`import_console` MUST collect `run_start` and `run_handoff` requests from the `## NN Run Request` blocks of the changeset documents it is given, in addition to the `nn-drafts` slot of the console file, so a changeset written by a direct save is executable on its own.
A request already consumed from the console slot MUST NOT be started twice when the same request also appears in a changeset.
With `apply`, each collected run request MUST start or answer its run through the same path the console slot uses.

#### Scenario: A direct-save changeset starts its run
- GIVEN `changes/ws_ana_20261209T120000Z_changes_NN.md` carrying one `run_start` for procedure `ingest-resources`
- WHEN `import_console` runs with `apply: true` against that changeset
- THEN the run MUST be started with the reviewer as actor, and the result MUST report it under `runs_started`

#### Scenario: Duplicate requests are consumed once
- GIVEN a console slot and a changeset that name the same run request
- WHEN `import_console` imports both
- THEN the run MUST be started once and the second occurrence MUST be reported as a duplicate
