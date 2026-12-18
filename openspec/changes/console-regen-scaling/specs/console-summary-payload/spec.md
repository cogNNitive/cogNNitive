# Delta for console-summary-payload

The domain console is a summary of the domaiNN, not its lineage audit tool. The export stops
baking per-element history and citation excerpts into the payload, so its cost no longer
depends on how many changes cite a source or on how large that source is (issue #1715).

## ADDED Requirements

### Requirement: Element history is derived from the embedded ledger
The console export MUST NOT attach a `history` array, a `historyTotal` count or any per-element copy of a change to the elements of the payload; an element MUST carry only `changeRefs`, the positions of its changes in the embedded `changes` ledger, and the console MUST build the element's history in the browser from the ledger entries those positions name.
Each change MUST appear once in an element's history as the whole change the ledger holds: a `set_fields` change with N fields is one entry listing its N fields, never N entries.
The history MUST NOT be capped: every change of the ledger that targets the element is listed.
The rule that decides which change targets which element (element slug, id or name, qualified by the model part of the change target) MUST stay the nn-core implementation run by the export, indexed by element so its cost is linear in elements plus changes; the console MUST NOT implement a second matcher.

#### Scenario: A set_fields change is one history entry
- GIVEN an applied changeset holding change `c-0217`, a `set_fields` on `NN_Resources_resources@test-summary` with 14 fields
- WHEN the domain console is exported and the element modal of `test-summary` is opened
- THEN the history MUST show one entry for `c-0217` that lists its 14 fields with their values, and the payload element MUST carry one `changeRefs` position for it and no `history` and no `historyTotal`

#### Scenario: Matching keeps its model boundaries
- GIVEN a ledger whose changes target elements by slug, by id and by name across several models, including two models with an element of the same slug
- WHEN the domain console is exported
- THEN each element's `changeRefs` MUST name exactly the changes whose unit address targets that element in its own model, and a change MUST NOT be referenced by an element of another model

### Requirement: Each change is embedded once
The console export MUST NOT embed the `Change` units of the `changes` collection as payload elements; the payload MUST carry each change once, in the `changes` ledger, plus the `changes` model summary in `meta.models`.
The console MUST build one `Change` unit per ledger change at decode, with the fields, identity (`<batch>#<change id>`), location and collection membership the export gave it before, and the decode MUST be idempotent: a model expanded twice holds one unit per change.
A unit's `evidence` citation MUST be built in the browser from the ledger cell, as the Changes tab builds it, and is not checked for existence; the existence of change evidence stays with `check_domain`.

#### Scenario: The ledger is not copied into the elements
- GIVEN a domaiNN whose ledger holds 3,324 changes
- WHEN the domain console is exported
- THEN the payload elements MUST hold no `Change` unit, and the console opened on it MUST list 3,324 `Change` units in the `changes` collection, the same ones the ledger holds

### Requirement: Citations carry no source content
The console export MUST NOT read the content of a cited source file to build a citation, for a change's `evidence` and for an element citation field alike; a citation in the payload MUST carry only its path, its anchor, whether the file exists and, when a recorded `move_source` relocated it, the path it was cited under.
The payload MUST NOT carry a citation `excerpt`, `truncated` flag, `sha256`, `media_sha256`, `version`, or an origin or author read from the cited file.
The console MUST render a citation as a link to its path and anchor, with an action that copies a prompt asking the AI agent to show the cited unit.
Validating that an anchor still resolves (`UNKNOWN_ANCHOR`) MUST stay with the domaiNN checks (`check_domain`), not with the console export.

#### Scenario: Evidence citing a large CSV is not read
- GIVEN 1,200 applied changes whose `evidence` cites rows of the same 175 KB CSV under `sources/`, and elements whose citation field cites rows of that CSV
- WHEN the domain console is exported
- THEN the export MUST NOT read the content of that CSV, and each citation in the payload MUST hold its path, anchor and existence and no excerpt

#### Scenario: A missing source is still reported
- GIVEN an element whose citation field names `sources/import/gone.csv@row-1`, a file that does not exist
- WHEN the domain console is exported
- THEN the citation MUST be reported as not existing, without reading any other file content

#### Scenario: The excerpt is asked of the agent
- GIVEN an exported console showing a history entry whose evidence cites `sources/import/resources/NN_resources_V0-1-2_clean.csv@2025-01-14 17:10:25`
- WHEN the person uses the citation's copy-prompt action
- THEN the clipboard MUST hold a prompt that names that path, that anchor and the change it backs

### Requirement: The ledger is embedded whole or not at all, by size
The console export MUST decide whether to embed the `changes` ledger by its serialized size alone, against the existing 20 MB threshold, and MUST NOT apply a limit on the number of changes.
Over the threshold the export MUST embed no change, record `changesOmitted` in the payload meta and inject the existing omitted-changes banner.
When the ledger is omitted, the element modal MUST say that the domaiNN holds too much history for the console and MUST offer a copy-prompt action that asks the AI agent for that element's history, naming the element's qualified id.

#### Scenario: Many small changes stay embedded
- GIVEN a domaiNN whose ledger holds 20,000 changes serializing to less than 20 MB
- WHEN the domain console is exported
- THEN the ledger MUST be embedded and `changesOmitted` MUST be absent

#### Scenario: An oversized ledger is omitted with an explanation
- GIVEN a domaiNN whose ledger serializes to more than 20 MB
- WHEN the domain console is exported and an element modal is opened
- THEN the payload MUST embed no change, the banner MUST be present, and the modal MUST explain the omission and offer the per-element copy-prompt action

### Requirement: No manual opt-out of the ledger
The console export MUST NOT offer a manual way to omit the ledger: the `--no-changes` CLI option and the `changes` option of `writeConsole` MUST be removed, and the size threshold MUST be the only reason the ledger is left out.
`--no-changes` MUST be rejected as an unknown option rather than ignored.

#### Scenario: The removed option is refused
- GIVEN any domaiNN
- WHEN `node scripts/export-console.mjs <root> --domain --no-changes` runs
- THEN the command MUST fail naming `--no-changes` as an unknown option, and no console MUST be written
