# Plan: object lifecycle (phase 1)

**Goal.** An object keeps versioned files with a known origin, its state changes may carry conditions,
and what went out of date is reported.

**Spec.** `openspec/changes/object-lifecycle/specs/object-lifecycle/spec.md`. Decision:
`openspec/decisions/object-procedure-model.md`.

**Architecture.** The pure rules (grammar, versions, notices) live in `nn-core/src/objects/`. Apply gets
one phase, after the mutations and before validation, so a condition reads the state the changeset
produces. nn-mcp gets one tool, `record_artifact`, and `check_domain` reports the notices.

## Global constraints

- Origins: `template`, `authored`, `edited`, `received`. First version `V_1-0-0`.
- Path of a version: `artifacts/<model id>/<element slug>/<field>_V_x-y-z.<ext>`.
- One version is one atomic changeset: `produce_artifact` (carrying `version_origin` and `basis`) and the
  `update_field` that moves the file field.
- A person is a changeset that passes the `review_gate` provenance rule. A reason is its `notes`.
- Conditions: `=`, `!=`, `<`, `<=`, `>`, `>=`, `empty`, `not empty`, `outdated`, `not outdated`,
  `<file>.origin`, `all <Concept>.<test>`, joined by `and`. Nothing else.
- Codes: `CONDITION_UNMET`, `STATE_CHANGE_PENDING_NOTICE`, `VERSION_NEEDS_PERSON`, `CONDITIONS_INVALID`;
  notices `ARTIFACT_OUTDATED`, `ARTIFACT_CHANGED_ON_DISK`, `OBJECT_CHANGED_SINCE_STATE`.
- A file field whose value has no record keeps working: no origin, no basis, no notice.

## Review focus

1. A field whose value holds `&`, `=`, a comma or a line break.
2. `set_fields`, `add_element` and `update_field` must meet the same checks.
3. A model moved or an element renamed after the basis was recorded.
4. A template that reads a collection: a member added later outdates the file.
5. Two models in one changeset declaring the same concept with different conditions.

## Tasks

### 1. Condition grammar

**Files.** `nn-core/src/objects/conditions.ts`, `conditions.spec.ts`.
**Produces.** `parseExpression(text): Expression | { error: string }`,
`evaluateExpression(expr, reader): { ok: true } | { ok: false, failed: string[] }`, where `reader` answers
`field(path)`, `artifact(path)` and `parts(concept)`.
**Tests.** Each operator; numbers compare as numbers and text as text; `and`; quoted values that contain
`and`; an absent field is `empty`; `all` over no parts holds; an unknown form is an error that names it.

### 2. `conditions` on a Field Definition

**Files.** `schema/transitions.ts`, `schema/extract.ts`, `schema/metaschema.ts`, `types/parser.ts`, new
`iNNfo/specs/iNNfo_V_0-12-0_NN.md` and its registration beside `V_0-11-0`.
**Produces.** `ConceptField.conditions?: Record<string, string[]>`, `conditionsProblems(field)`.
**Tests.** Read from a bluepriNNt; refused on a field without `transitions`, for an unknown option and for
an expression that does not parse.

### 3. Origin and basis on a change

**Files.** `changeset/{types,parser,serializer,hasher}.ts`, `engine/propose-changeset.ts`,
`changelog/{index,load}.ts`, Changes bluepriNNt spec.
**Produces.** `ChangeItem.version_origin`, `ChangeItem.basis` (unit to sha256), valid on `produce_artifact`
only; the same facts on `LoggedChange`.
**Tests.** Round trip; both are sealed; refused on another op, with an unknown origin or a malformed hash;
an open model in `evidence` is still `CITATION_NOT_CLOSED`.

### 4. Version records and notices

**Files.** `nn-core/src/objects/{versions,basis,notices}.ts` and specs.
**Produces.** `artifactVersion(name)`, `nextArtifactVersion`, `versionRecordOf(log, path)`,
`basisValue(reader, unit)`, `objectNotices(input): ObjectNotice[]`.
**Tests.** The scenarios of "outdated", "edited by hand", "final state", "changed since" and "one
changeset", plus review focus 1, 3 and 4.

### 5. The apply phase

**Files.** `engine/apply/object-checks.ts`, `engine/apply-change.ts`, `changeset/gates.ts`.
**Produces.** `humanProvenanceProblems(frontmatter, policy)` extracted from the review gate, and the
`checkObjects` phase.
**Tests.** An unmet condition is refused for an agent, and for a person without notes; it applies with
notes and records what was unmet; an undeclared transition is refused whatever the notes; replacing a
`received` version needs a person; review focus 2 and 5.

### 6. `record_artifact`

**Files.** `nn-mcp/src/tools/{record-artifact,template-context}.ts`, `tools/registry/templates.ts`,
`server.ts`, tool docs and lists.
**Produces.** `record_artifact({ target, origin, file | template, basis?, bump?, notes? })`.
**Tests.** First and next version; a failed commit leaves no file; a render records only the fields it
read; `edited` keeps the basis; a path outside the domaiNN is refused.

### 7. Report the notices

**Files.** `nn-mcp/src/tools/check-workspace.ts`.
**Tests.** `check_domain` lists each notice as a warning; a domaiNN without file fields gets none.

## Not in this phase

Showing notices and asking for a reason in the console views (phase 4). Until then `check_domain` shows
them, and a person passes a condition with a commented edit from the console.

## Verification

Focused tests per task, then both package suites, the three typechecks, `check:openspec`,
`regen.js --must-commit`, and one run on a copy of a real domaiNN.
