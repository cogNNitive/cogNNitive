# Delta for procedures

Issue #1502. The maintainer decided on 2026-12-12 to migrate everything and keep no legacy filename form.

## MODIFIED Requirements

### Requirement: A call names the called Procedure by its slug
A Work step's `call` field MUST name the called procedure by the `slug` of the called document's Procedure element, or by `{slot}` naming a procedure slot that a scope fills.
A `call` value that names a file (a value ending in `.md`) MUST be reported as the graph ERROR `CALL_NOT_A_PROCEDURE_SLUG`, and no filename form MUST be resolved.
A static `call` MUST resolve to the document of the caller's procedures folder whose Procedure element declares that slug, and a slug no document of that folder declares MUST be reported as `CALL_TARGET_NOT_FOUND`.
`procedureGraph` MUST expose the document's Procedure element as `procedure: { slug, name }`, or `null` when the document declares none.
The procedures bluepriNNt that carries this rule is `V_0-10-0`.

#### Scenario: A renamed document keeps its callers
- GIVEN a step with `call:: review-a-draft` and a document of the same folder whose Procedure slug is `review-a-draft`
- WHEN that document's file is renamed
- THEN the call MUST still resolve to it

#### Scenario: A file name is refused
- GIVEN a step with `call:: review_procedures_NN.md`
- WHEN its procedure graph is built
- THEN the graph MUST report `CALL_NOT_A_PROCEDURE_SLUG` for that step

### Requirement: The console shows a call as the called Procedure's Knowledge Unit
The step definition MUST render a resolved static `call` as the Knowledge Unit badge of the called Procedure element, and a click on it MUST open that element's sheet in the Navigator.
A slot call MUST show the slot name, and an unresolved slug MUST stay plain text.

#### Scenario: The call badge navigates
- GIVEN a step whose `call` resolves to a Procedure element
- WHEN the person clicks the call badge in the step definition
- THEN the console MUST open the Navigator on that Procedure element, not a modal preview

## ADDED Requirements

### Requirement: A domaiNN's filename calls are migrated in place
`nn-update`'s `migrate-domain.js --procedure-calls` MUST rewrite each `call:: <file>_NN.md` line of the domaiNN's own documents to the Procedure slug of the called document of the same folder, and MUST change no other byte.
It MUST NOT edit hydrated packages under `specs/` or imported sources under `sources/`, and it MUST report a call whose target is missing or declares no Procedure slug without changing it.
Without `--apply` it MUST write nothing.

#### Scenario: A dry run then an apply
- GIVEN a domaiNN document with `call:: planning_procedures_NN.md` whose target declares `slug:: pmbok-planning`
- WHEN `--procedure-calls` runs without and then with `--apply`
- THEN the dry run MUST report the rewrite and leave the file unchanged, and the apply MUST write `call:: pmbok-planning`
