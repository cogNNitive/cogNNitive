# Delta for nn-core-api

The 2026-11-28 code audit removed backwards-compatibility code from `@cognnitive/nn-core`: there is a single user and no compatibility path is wanted. Plan and evidence live in `odd/tasks/code-audit-2026-11-28.md` (T2, S3, S7, S12).

Kept on purpose, because live documents or other packages still depend on them: the `type:: model` concept and field type alias (the live domaiNN bluepriNNt declares it), the `parent:` to `parent_spec` mapping (every published Level-1 iNNfo spec declares `parent:`), and the `specification_version` / `specification_url` alias (nn-mcp and nn-preflight test fixtures use it).

## REMOVED Requirements

### Requirement: The package exports mergeKnowledge
**Reason**: No caller outside its own tests.
**Migration**: None; serialize the in-memory model with `serializeKnowledge`.

### Requirement: The package exports unitLabel, getDefiNNe, scaleRangeFor and listCanonicalBlueprints
**Reason**: Only tests used them.
**Migration**: `unitLabel` and `getDefiNNe` are deleted; `scaleRangeFor` and `listCanonicalBlueprints` remain in their modules but are no longer re-exported from the package entries.

### Requirement: The manifest reconciler reads the legacy # NN Models inventory
**Reason**: Every live domaiNN manifest and the scaffold use `# NN kNNowledge`.
**Migration**: Rename `# NN Models` to `# NN kNNowledge` and `## NN Models:` to `## NN kNNowledge:` in an old manifest.

### Requirement: A level-3 document may declare model_version instead of knowledge_version
**Reason**: `model_version` was retired in V_0-3-0.
**Migration**: Rename `model_version` to `knowledge_version`.

## MODIFIED Requirements

### Requirement: Scaffolding takes the iNNfo spec from the bluepriNNt parent_spec
Scaffolding a kNNowledge document MUST take `spec_version` and `spec_url` from the bluepriNNt's `parent_spec`, and MUST refuse with an error naming the bluepriNNt when it declares no `parent_spec` with an `iNNfo_V_x-y-z` name and a URL.

#### Scenario: A bluepriNNt without parent_spec is refused
- GIVEN a bluepriNNt `business` whose frontmatter has no `parent_spec`
- WHEN a document is scaffolded from it
- THEN scaffolding throws an error that names `business`
- AND no document is stamped with a guessed spec version

### Requirement: A FOLDER-mode document is reported once
The document-hygiene validator MUST report a document whose frontmatter declares `mode: FOLDER` with one error, and the parser and the semantic validator MUST NOT report it again.

#### Scenario: validateDocument lists the FOLDER error once
- GIVEN a level-3 document with `mode: FOLDER`
- WHEN `validateDocument` runs on it
- THEN exactly one error mentions FOLDER
