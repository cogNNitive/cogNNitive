---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-6-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"
blueprint_name: "changes"
blueprint_version: "V_0-21-0"
title: "Changeset Blueprint"
description: "Level-2 blueprint defining the normative document model for graph mutations, proposals, reviews, and version transitions in cogNNitive."
nature:
  structure: members
  ownership: derived
  role: changeset
---

# NN index

* [[Change]]

# NN Concept Definition

## NN Concept Definition: Change
icon:: git-commit
type:: list
color:: blue
weight:: 100

# NN Field Definition

## NN Field Definition: tags
concept:: *
type:: select
multiple:: true
description:: Open vocabulary ad-hoc tags and classification labels.

## NN Field Definition: op
concept:: Change
type:: select
options:: [update_field, set_fields, add_element, remove_element, rename_element, rename_concept, update_matrix_cell, update_concept_text, update_concept_field, remove_matrix, add_matrix, comment, add_model, move_model, move_source, remove_model, extract_instance, freeze_slugs, bump_version, update_element_text, produce_artifact, repin_blueprint, rename_field, set_field_default, close_model, accept_warnings]
description:: Mutation or review operation.

## NN Field Definition: target
concept:: Change
type:: address
description:: Canonical D5 target address (model@element&field or model@matrix&row&col).

## NN Field Definition: from
concept:: Change
type:: string
description:: Precondition check value prior to mutation.

## NN Field Definition: to
concept:: Change
type:: string
description:: Proposed target value. For bump_version, the version level to bump: patch, minor or major. For add_matrix, the column-axis concept. For move_model, the new instance model id. For extract_instance, the new instance model id the extracted element becomes. For add_element, the optional initial fields, a one-line JSON object field -> serialized value. For set_fields, a one-line JSON object field -> serialized value; from is then an optional JSON object with the expected current value of some of those fields.

## NN Field Definition: base_hash
concept:: Change
type:: string
description:: Content hash of the target element when the change was written (the console's element hash). A different current hash is a precondition failure (conflict). Optional; absent means the change is not guarded by element content.

## NN Field Definition: concept
concept:: Change
type:: string
description:: Target concept for add_element operations, the row-axis concept for add_matrix, and the distributed concept an add_model instantiates. add_model only: naming a distributed concept makes target the instance's hierarchical id (container chain plus slug), and the new model is written at the concept's declared placement path, not under kNNowledge/. extract_instance takes the concept from the source element it cuts.

## NN Field Definition: name
concept:: Change
type:: string
description:: Display name for added or renamed entities; the title of a model created by add_model (defaults to the id); the matrix name for add_matrix.

## NN Field Definition: slug
concept:: Change
type:: string
description:: Proposed explicit slug.

## NN Field Definition: seed
concept:: Change
type:: string
description:: add_matrix only. Header elements the matrix is created with, as a JSON object {columns:[...],rows:[...]}. Sealed into proposal_sha. Creates empty cells and records no cell units; each non-empty cell needs its own update_matrix_cell change.

## NN Field Definition: author
concept:: Change
type:: string
description:: Identifier of author, reviewer, or agent.

## NN Field Definition: notes
concept:: Change
type:: string
description:: Rationale, commit note, or review critique.

## NN Field Definition: evidence
concept:: Change
type:: citation
description:: Evidence the change derives from — the ONLY provenance of the mutation — in the shared citation grammar (<path>@## <Heading>, <csv>@<row>, <json>@/<pointer>, a bare path, or the literal tokens decision / unknown). Mandatory on every change; written by the proposer at proposal time and sealed into proposal_sha; apply only verifies that it resolves.

## NN Field Definition: blueprint_name
concept:: Change
type:: string
description:: add_model and extract_instance. Name of the parent bluepriNNt of the model to create.

## NN Field Definition: blueprint_url
concept:: Change
type:: string
description:: add_model and extract_instance. Immutable URL of the parent bluepriNNt of the model to create.

## NN Field Definition: knowledge_version
concept:: Change
type:: string
description:: add_model only. Optional initial knowledge_version of the created model (inferred from the bluepriNNt when omitted).

## NN Field Definition: status
concept:: Change
type:: select
options:: [proposed, applied, partially_applied, rejected, conflict]
description:: Execution status annotation assigned by the apply engine. partially_applied is a changeset-level status (some changes applied, some conflicted); a change itself is applied, conflict or rejected. Written once in the changeset frontmatter; a change carries its own status only when it differs.

## NN Field Definition: resolution
concept:: Change
type:: string
description:: Conflict description or rejection reason, written only on a change that did not apply. A rejected changeset records why it was rejected here and is never re-applied.

## NN Field Definition: resolved_slug
concept:: Change
type:: string
description:: Disambiguated slug assigned upon insertion.

## NN Field Definition: resolved_target
concept:: Change
type:: string
description:: Execution fact stamped by the apply engine: the canonical unit address the change resolved to (model@frozen-slug&field, model@frozen-slug&#body, model@matrix-slug&row-slug&col-slug, model@concept:<Name>[&field], or the artifact path; model@frozen-slug for set_fields). Outside the seal; never accepted from a proposal. Written only when it differs from target; otherwise target is the address.

## NN Field Definition: evidence_sha256
concept:: Change
type:: string
description:: Execution fact stamped by the apply engine: one lowercase hex sha256 per evidence entry, in evidence order, as a positional list [a, b]. Omitted for decision and unknown. Outside the seal; a later mismatch downgrades anchor checks to EVIDENCE_SOURCE_CHANGED. The changeset frontmatter carries one evidence_sha256 map (cited path -> sha256) for the whole batch; a change carries its own list only for a cited path the map does not carry.

## NN Field Definition: applied_at
concept:: Change
type:: string
description:: Execution fact stamped by the apply engine: when the change was applied, UTC ISO-8601. Outside the seal. Changes of one batch share it; apply clamps it to max(now, latest + 1 ms). Written once in the changeset frontmatter and inherited by every change.

## NN Field Definition: batch
concept:: Change
type:: string
description:: Execution fact: the batch identity of the apply (the changeset stem). Outside the seal. Written once in the changeset frontmatter and inherited by every change.

## NN Field Definition: atomic
concept:: Change
type:: boolean
description:: Atomicity of the proposal, in the changeset frontmatter. When true, any conflicted change conflicts every change of the changeset and nothing is written: the batch applies wholly or the changeset is recorded as conflict. Sealed into proposal_sha, because atomicity is part of what was proposed. Absent or false keeps the partial-apply behavior.

## NN Field Definition: version_origin
concept:: Change
type:: select
options:: [template, authored, edited, received]
description:: produce_artifact only. How this version of an object's file came to be: rendered from a template, made on the fly by a step, edited by hand from the previous version, or received from outside. Sealed into proposal_sha.

## NN Field Definition: basis
concept:: Change
type:: string
description:: produce_artifact only. What the file was made from, a one-line JSON object unit -> sha256 of the value read. A unit is a field (model@element&field), a prose body (model@element&#body), a workspace file or the members of a collection (Concept?field=value). It is not evidence: it may name a live unit of an open model. A received version has none. Sealed into proposal_sha.

## NN Field Definition: unmet
concept:: Change
type:: string
description:: Execution fact: the conditions and notices a person passed with the reason in notes, as a JSON array. Written only on a state change that had any. Outside the seal.

## NN Field Definition: run
concept:: Change
type:: string
description:: Run context, in the changeset frontmatter: <run-id>@<step-slug> when the changeset was written inside a procedure step. Sealed into proposal_sha, because it is part of what was proposed. It is a frontmatter fact rather than evidence because an open run is not citable. A human gate verdict carries none and links to its step through that step's evidence.

## NN Field Definition: codes
concept:: Change
type:: string
description:: accept_warnings only. Bracketed list of provenance warning codes accepted for the target model (EVIDENCE_UNKNOWN, UNIT_WITHOUT_RECORD, MODEL_WITHOUT_FILE, EVIDENCE_SOURCE_CHANGED, EDITED_WITHOUT_RECORD). Sealed into proposal_sha.

## NN Field Definition: change_ids
concept:: Change
type:: string
description:: accept_warnings only. Optional bracketed list of change ids scoping the acceptance to diagnostics carrying one of those ids (only for change-level diagnostics such as EVIDENCE_UNKNOWN). Sealed into proposal_sha.

## NN Field Definition: provenance_accepted
concept:: Change
type:: string
description:: Execution fact stamped by the apply engine on an applied accept_warnings change: JSON object {model, codes, reviewer, accepted_at, change_ids?} recording the snapshot count of each accepted code at acceptance time. Outside the seal.

# Changeset Blueprint

## A level-2 blueprint defining the normative document model for graph mutations, proposals, reviews, and version transitions in cogNNitive

## Philosophy

Every graph mutation in cogNNitive is represented as a structured changeset document. Rather than performing uncoordinated mutations or relying on informal agent chat transcript promotion, changesets serve as the single authoritative mutation and provenance medium. Changesets are sealed with a proposal hash, an integrity check verified before application that catches an accidental modification of the proposal between proposal and apply, and are recorded permanently to form the chain of provenance. The seal carries no key: anyone able to edit the file can recompute it, and it does not cover the execution facts. The seal is produced at intake when a proposer omits it (see Specification).

## Objectives

- Standardize graph mutation operations across models, elements, fields, and matrices.
- Seal each proposal with a hash: an integrity check against accidental modification between proposal and apply, not an authentication of who wrote it.
- Support atomic two-phase transactions with zero partial side-effects on validation failure.
- The change is the only provenance: no field of a model carries a citation.
- Enable structured human and agent review feedback as comment operations.

## Specification

A changeset document lives in the changes/ directory at the domain root with the filename pattern <prefix>_<author>_<stamp>_changes_NN.md. The prefix is the workspace_id for a changeset written by the MCP (propose_changeset, apply_change) and the model slug for a changeset exported by the console review.

Each change is declared as an element of concept Change:
- op: One of update_field, set_fields, add_element, remove_element, rename_element, rename_concept, update_matrix_cell, update_concept_text, update_concept_field, remove_matrix, add_matrix, comment, add_model, move_model, move_source, remove_model, extract_instance, freeze_slugs, bump_version, update_element_text, produce_artifact, repin_blueprint, rename_field, set_field_default, close_model, accept_warnings.
- update_element_text: Replaces the prose body of an element (ElementNode.description), named to mirror update_concept_text. target is model@element; from is the current prose and to the new prose. notes never writes the prose body, and update_field on description is rejected with USE_UPDATE_ELEMENT_TEXT.
- rename_element: Changes one element's display name. target is model@element (with concept when the name is ambiguous) and to is the new display name. The element's slug is immutable and is preserved, so every address that uses the slug keeps resolving after the rename; that is why renaming is not a way to change identity. The cascade is part of the same atomic change, never a follow-up: taxonomy parent/child labels, matrix row and column labels, `[[...]]` wikilinks in fields and prose, declared `reference` and `knowledge` field values, and `relationships[].target` are all rewritten on apply. A sibling with the same display name inside the same concept is rejected (D3). On a model whose slugs are not frozen yet, the mutation freezes them first, so the applied change leaves explicit `slug::` declarations behind.
- produce_artifact: Records that an artifact was produced. target is a workspace-relative artifact path; evidence lists the units or sources consumed; author is the producing procedure. A regenerable view (the console HTML, the impact report family) needs no record.
- move_source: Records that one source file moved, and performs the move. target is the previous workspace path, to is the new one, and it carries no element payload, no from and no base_hash. If target has no file on disk the change conflicts with MOVE_SOURCE_MISSING_FILE and no record is written, so a typo cannot manufacture a move. A destination that already exists is MOVE_SOURCE_DESTINATION_EXISTS. The applied change is the register: citation resolution follows it. A citation that still spells the previous path resolves at the new one (resolve_sources reports the current path and the previous one as movedFrom, and validation reports KU_SOURCE_MOVED naming the move instead of KU_DANGLING_FILE), and check_domain reports every document whose citations still carry the previous path. Recording a move never rewrites an applied changeset: the evidence_sha256 maps of sealed changesets stay historical, and no citation is edited on disk.- repin_blueprint: Moves a model's parent_spec (name and url) and its blueprint_version pin to a target bluepriNNt version. target is the bare model id, to is the target parent_spec.name, blueprint_url is the target url, and from is an optional precondition on the current parent_spec.name. It is the only supported way to repoint a model: patching frontmatter text is not a change and leaves no record. A stale from is MUTATION_FAILED.
- rename_field: Renames one field key on every element of the model that carries it. target is the bare model id, from is the current field name, to is the new one, and concept optionally scopes the rename to one concept. It replaces text-level rewrites of a field a newer bluepriNNt renamed. Renaming a field no element carries is a successful no-op with a warning.
- set_field_default: Populates a field introduced by the newer bluepriNNt on every element that lacks it, never overwriting an existing value. target is the bare model id, name is the field, to is the default value, and concept optionally scopes it. It is a successful no-op when every element already carries the field.
- close_model: The closing event of a model. target is the bare model id; it sets `closed: true` in the model frontmatter, and the changeset that carries it records who closed the model and when. After it, every write to the model is refused with MODEL_CLOSED, in the same changeset too, and a second close_model is MODEL_CLOSED. A log that never ends is closed in segments.
- accept_warnings: Records an explicit human or reviewer acceptance of existing provenance warnings on a model without mutating the model file (valid on open, archived, closed, and missing-file models). target is the bare model id, codes is a non-empty list of provenance warning codes, notes is the rationale, and change_ids optionally scopes change-level warnings to specific change ids. On apply, the engine stamps provenance_accepted with the live warning counts per code at acceptance time. Diagnostics matching an accepted code whose live count has not grown beyond the accepted count move to provenance.acknowledged; any growth beyond the accepted count invalidates that acceptance and surfaces the warnings again.
- add_element: Creates an element with its concept, name and optional explicit slug, and optionally its initial fields in to: a one-line JSON object field -> serialized value, the shape set_fields uses (an empty or non-object to or a repeated key is INVALID_OPERATION; the key description is USE_UPDATE_ELEMENT_TEXT). Every value is validated like update_field validates it, and the element is written with its fields in the one change under its one evidence, all or nothing; an append-only instance is thus written once with its values. The change log records one unit per field (model@slug&field) whose origin is the add_element. There is no fields key. A field whose evidence differs is set afterwards by its own update_field change (no from, because the field does not exist yet). notes is rationale, never prose.
- set_fields: Sets several fields of one element from one evidence in one change. target is model@element (no &field); to is a one-line JSON object whose keys are field names and whose values are the serialized field values update_field would write; from is optional and holds the expected current value of a subset of the keys of to (a key absent from from has no precondition). It is all or nothing: a failed from or base_hash precondition conflicts the whole change and writes no field. An empty or non-object to, a repeated key, or a from key that to does not set is INVALID_OPERATION; the key description is USE_UPDATE_ELEMENT_TEXT. to and from are sealed as written. The change log records one unit per field (model@slug&field), each with the same history hop, evidence and position. update_field stays for a single field or for fields whose evidence differs.
- target: Canonical target address identifying the model, element, field, matrix, row, or column.
- from: Precondition value that must match the live model state.
- to: Proposed value.
- add_model: Creates a new Level-3 kNNowledge document. target is the new model id; blueprint_name and blueprint_url are required; name (title) and knowledge_version are optional. It carries no from, to or base_hash and no element payload: initial elements are add_element changes that follow it in the same changeset. With concept it instantiates a distributed concept: target is then the instance's hierarchical id (container chain plus slug), the file is written at the concept's declared placement path, and the skeleton carries the instance root element (## NN &lt;Concept&gt;: &lt;name&gt; plus slug:: &lt;slug&gt;).
- move_model: Renames or relocates an instance model, which changes its id and the ids of every descendant instance. target is the old instance model id and to is the new one (same concept). The instance root folder, the file stem and the root slug:: move together inside the same atomic persistence; only the moved model is bumped, and only when its body changed. Recorded targets are never rewritten: the fold carries them forward. Every typed reference to the old id must be retargeted by an update_field in the same changeset, or the move is rejected with MOVE_LEAVES_DANGLING_REFERENCES. A compact model is MOVE_REQUIRES_INSTANCE; an occupied id is MODEL_EXISTS; a missing container is CONTAINER_MISSING.
- remove_model: Removes one instance model as a recorded change. target is the instance model id and the change carries nothing else: it is a sealed, reviewable change, not an unrecorded filesystem delete, and no copy is kept outside changes/. Applying it deletes the model file inside the same atomic persistence and writes the change's execution facts, so the removal is reversible from the model's earlier changes and git history; the model's units leave the fold and the id becomes a terminal state for MODEL_WITHOUT_FILE instead of a reported loss. A compact model is REMOVE_REQUIRES_INSTANCE; a model whose folder still holds another model is REMOVE_MODEL_HAS_DESCENDANTS (remove the children first); every typed reference to the id or a descendant must be retargeted by an update_field in the same changeset, or the removal is rejected with REMOVE_LEAVES_DANGLING_REFERENCES. An address to a removed id is REF_MODEL_NOT_FOUND, naming the changeset that recorded the removal. A removal records no version transition: a removed model has no next version.
- freeze_slugs: Writes an explicit slug for every element of the model that lacks one. target is the bare model id; it carries no other payload.
- extract_instance: Migrates a compact element into its own distributed instance model. target is the source element address (compact model id plus the element slug), to is the instance id it becomes (which must end in that slug), and blueprint_name with blueprint_url name the bluepriNNt that declares the concept distributed. The extracted element becomes the instance root, its descendants move with it, and both models are bumped. The change records the moved slug set as an execution fact (extracted_slugs), so the fold re-keys the units to the new id and no unit fires UNIT_WITHOUT_RECORD. A concept the bluepriNNt does not distribute is EXTRACT_NOT_DISTRIBUTED; an instance model is EXTRACT_REQUIRES_COMPACT; an existing instance or an occupied destination folder is a conflict, and every extraction of the same source then conflicts as DEPENDS_ON_CONFLICTED_CHANGE: the migration is all or nothing. Use remove_element to drop a duplicate, never extract_instance.
- bump_version: Raises the model knowledge_version by the level named in to (patch, minor or major). target is the bare model id. The apply engine bumps each touched model exactly once: a changeset that carries bump_version applies that level instead of the default patch bump, never both. The unversioned lineage record cannot be bumped.
- add_matrix: Adds a new matrix table to a Level-3 model. target is model@matrix:&lt;name&gt;; name is the matrix name, concept is the row-axis concept and to is the column-axis concept. seed ({columns, rows}) supplies the header elements; when omitted they default to the axis concepts' own elements. Every seeded cell starts empty, ready for update_matrix_cell, and records no cell unit. seed is sealed and is refused on any other op. It is refused on a Level-2 bluepriNNt (declare a Matrix Definition element there instead), and rejected when the matrix already exists.
- base_hash: Optional precondition on the target element content; a mismatch is a conflict.
- evidence: Mandatory. One citation, a bracketed list of citations, or the literal token decision / unknown (the keywords only ever alone); written by the proposer and sealed with the proposal. The change is the only provenance of the mutation.

#### Origins of a value

Evidence always points outside the living knowledge graph: every value of a model ends in one of these origins.

| Origin | How the change records it |
|---|---|
| A person's decision | `evidence:: decision` in a changeset with `author_kind: human` |
| An AI agent's decision or proposal | `evidence:: decision` in a changeset with `author_kind: agent`; the proposed changeset is the proposal |
| A conversation | a citation of the transcript, `conversations/<file>.md@## <heading>` |
| An external document | a citation of the source, `sources/<path>@<unit>` |
| A run of a procedure | a citation of the closed run, `<run id>@<event>` (the `runs` bluepriNNt) |
| A computed value | a citation of the closed run that computed it: the computation is a run whose events record each input read (address, value, version) and the result |
| Not known | `evidence:: unknown` |

A model is cited by its id (`<model id>@<element>`), never by its file path, and only once it is closed by `close_model`: a closed model is a frozen record, so it is a source, while an open model is knowledge still changing. Citing an open model is CITATION_NOT_CLOSED; the engine stamps the closed model file's sha256 in evidence_sha256 like any source.
- Execution annotations (status, resolution, resolved_slug, applied_at, batch) and the execution facts (resolved_target, evidence_sha256) record the outcome of applying the change. Every change has an applied_at (UTC), status, author and batch. The batch-wide facts are written once, in the changeset frontmatter (applied_at, batch, status, and evidence_sha256 as a map from each cited path to its sha256), and every change inherits them: a change carries a fact only when its value differs (status when it differs from the changeset status, author when it differs from the frontmatter author, resolution only when the change did not apply, resolved_target only when it differs from target, evidence_sha256 only for a cited path the map does not carry; applied_at and batch never). The change log resolves each fact as the change's own value, else the changeset's, so a changeset whose changes carry every fact themselves resolves the same way. The change chain, ordered by (applied_at, changeset stamp, filename, document index), is a unit's history.

Changeset status is one of proposed, applied, partially_applied, rejected, conflict. A changeset is rejected when the proposal itself is invalid (a failed validation or an unresolved citation): the status and the reason (resolution) are persisted and the changeset is never re-applied. A conflict is a failed precondition of the live model and may be fixed and retried.

A changeset MAY declare `run` in its frontmatter as `<run-id>@<step-slug>`, naming the procedure step that wrote it. It is sealed into `proposal_sha` and is a frontmatter fact rather than `evidence`, because an open run is not citable: "what did this step produce" is the set of applied changes carrying that `run`, and "which run produced this element" is the `run` of the element's origin change. A human `review_gate` carries no run context and links to its step through that step's evidence.

A changeset MAY declare `atomic: true` in its frontmatter. An atomic changeset is all or nothing: when any change conflicts — a failed `from` or `base_hash`, a missing target, a stale target, a reference conflict — every change of the changeset is conflicted, nothing is written, and the changeset is recorded as `conflict` with reason `ATOMIC_CHANGESET_CONFLICT`, which names the original failure. An atomic changeset whose changes all apply is `applied`. The declaration is sealed into `proposal_sha`: a changeset sealed as non-atomic cannot be turned into an all-or-nothing one after the fact without breaking the seal. Absent or `false`, the changeset keeps the partial-apply behavior described above.

A changeset MAY be authored by hand (for example a large agent-generated batch) and applied by path with `apply_change`; it does not require a pre-computed `proposal_sha`. When the seal is omitted the runtime computes it at intake; a present but non-matching value means the proposal was modified after it was sealed and is rejected (`PROPOSAL_TAMPERED`), so a hand-authored changeset MUST either omit the seal or carry the exact hash. The document-level `proposal_sha` is therefore optional in the template below.

## Template

### Level 3 Changeset Template

```markdown
---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"
blueprint_version: "V_0-14-0"
status: proposed
proposal_sha: "<64-character-sha256-hex>"
title: "<Changeset Title>"
author: "<Author>"
---

# NN index

* [[Change]]

# NN Change

## NN Change: change-1
op:: update_field
target:: model@element&field
from:: "old_value"
to:: "new_value"
evidence:: sources/import/<file>@## <Heading>
```

## Examples

### Field Update and Review Comment

```markdown
## NN Change: c-01
op:: update_field
target:: strategy@vision&statement
from:: "Initial draft"
to:: "Accelerate renewable adoption"
author:: agent-1
notes:: Align with 2026 sustainability roadmap

## NN Change: c-02
op:: comment
target:: strategy@vision&statement
author:: reviewer-human
notes:: Verified alignment with executive briefing
```
