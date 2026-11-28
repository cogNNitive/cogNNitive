# Delta for archive-lifecycle

Procedure runs grow without bound and, once closed, bury the active runs in the domain console. This change only changes how closed runs are shown: the console's run list keeps them behind a `Closed` filter and marks a closed run as such, keyed on the terminal `state` the run model already records. It changes no stored byte.

The first draft of this change (archived run state, cold placement, changeset relocation with a change-log seal, compact segment rotation, a universal archive op and an automatic `archive_policy`) was rejected by a multi-model review. Its reasoning, decisions D1-D11 and the reviewers' reports are preserved in `openspec/analysis/2026-11-27-archive-lifecycle/`, starting with `consolidated-plan-and-verdict.md`. Read them before proposing any storage-level archival: each rejected mechanism breaks an existing contract (placement-derived identity, `close_model` immutability, `evidence_sha256`, the single `changes/` log, `write_policy`, the private run output paths).

Non-goals, each with the decision that rejected or deferred it: no `archived` value in a run's `state` and no write to a closed run (D1); no relocation of an instance to a cold placement (D2); no moving or sealing of changesets (D3); no compact segment rotation (D4); no universal archive or unarchive op (D6); no `archive_policy` and no automatic archival pass (D7); no change to any MCP tool output, discovery, validation or lineage. Reopen any of them only when a real use case breaks with this view, and decide then whether that case is out of scope.

## ADDED Requirements

### Requirement: The console separates closed runs behind a filter

The domain console MUST list a procedure's runs and MUST offer a filter that separates a closed run from an open one: the `Open` filter MUST show only runs that did not reach a terminal `state`, and the `Closed` filter MUST show only runs that did.
The default view MUST list every run, because a person opening a procedure expects to see the run they just closed.
A closed run MUST be marked as closed where its identity is shown, so a list that mixes both reads unambiguously.
The filter MUST own the selection: when the active run is hidden by the filter, the console MUST NOT keep showing its panel.

#### Scenario: The Closed filter shows only closed runs
- GIVEN a procedure with three open runs and forty runs in a terminal `state`
- WHEN the person selects the `Closed` filter
- THEN the list shows the forty closed runs
- AND the `Open` filter shows the three open runs

#### Scenario: The default view keeps every run
- GIVEN a procedure with open and closed runs
- WHEN the console opens the procedure with no filter chosen
- THEN the list shows both, and each closed run is marked as closed

#### Scenario: A hidden run loses the panel
- GIVEN a run selected in the panel
- WHEN the person switches to a filter that excludes it
- THEN the console stops showing that run's panel

### Requirement: A closed run is read-only

Every run in a terminal `state` MUST be shown read-only: the console MUST NOT offer an action that advances it, drafts a request against it, or writes to its model.
Opening a closed run MUST show the same steps, artifacts and recorded state as an open one.

#### Scenario: A closed run offers no action
- GIVEN a run in state `completed`
- WHEN the person opens it
- THEN its steps and artifacts are shown as recorded
- AND no action is offered to advance or request anything

### Requirement: The split changes no stored data

Separating closed runs MUST be computed when the console is built and MUST NOT write, move, rename or remove any file of the domaiNN.
Every closed run MUST keep resolving exactly as before: by its hierarchical id through `read_knowledge` and `procedure_state`, and as a cited source with its unchanged `evidence_sha256`.

#### Scenario: Building the console leaves the domaiNN untouched
- GIVEN a domaiNN with open and closed runs
- WHEN the console is exported
- THEN no file under the domaiNN root changes, except the console output itself

#### Scenario: A citation of a closed run still verifies
- GIVEN a changeset that cites the closed run `r-7` as evidence with its `evidence_sha256`
- WHEN the domaiNN is validated after the view ships
- THEN the citation resolves and its hash matches
