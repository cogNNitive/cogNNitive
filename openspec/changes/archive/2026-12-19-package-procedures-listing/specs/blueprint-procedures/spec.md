# Delta for blueprint-procedures

Issue #1601. A procedure a bluepriNNt package ships under `procedures/` is listed wherever procedures are listed, whether or not the package's spec frontmatter declares it: the package's own `procedures/` folder is what `procedure_start` resolves, so the console catalog and `list_blueprint_procedures` must show the same set.

## ADDED Requirements

### Requirement: The procedures blueprint is a bluepriNNt package in listBlueprints
`listBlueprints` MUST treat a folder named `procedures` as a bluepriNNt package when it carries a package spec of its own, while the plain `procedures/` folder inside another package (no package spec of its own) stays skipped, so the `procedures` package is discoverable by name and its shipped procedures are reachable through unscoped discovery.

#### Scenario: The procedures package is listed as a blueprint
- GIVEN a workspace carrying `specs/bluepriNNts/procedures/spec_NN.md` beside a plain `procedures/` folder inside another package
- WHEN `listBlueprints` scans the workspace
- THEN the `procedures` package MUST be returned with the version its spec declares, and no plain `procedures/` folder MUST be returned

### Requirement: Package procedures not declared in frontmatter are listed by the console catalog
The console schema resolution MUST list every procedure document a bluepriNNt package ships under `procedures/` (the one `procedure_start` resolves for the package floor), taking the id from `procedureIdOf`, the name from the document frontmatter `title` or the inferred stem, the path as `procedures/<file>`, the reading definition as `def`, and synthesizing the guide entry for `usage_procedures_NN.md` when the frontmatter declares none.
A procedure the frontmatter declares and the `procedures/` folder also ships MUST appear once, with the declared entry winning; only the one procedure-document rule on disk (`*_procedures_NN.md`) counts, never a catalog, a spec or an unsuffixed document.

#### Scenario: An undeclared package procedure reaches the console catalog
- GIVEN a bluepriNNt package whose `spec_NN.md` declares no `procedures:` array and whose `procedures/` folder ships `generate_document_from_template_procedures_NN.md`
- WHEN `resolveConsoleSchema` resolves a model whose `parent_spec` names that package
- THEN `procedures` MUST contain `{ id: 'generate-document-from-template', path: 'procedures/generate_document_from_template_procedures_NN.md', def: { scope: 'bluepriNNt:<package>', ... } }`

#### Scenario: A package that ships only its guide lists the guide
- GIVEN a bluepriNNt package with no `procedures:` array and a `procedures/usage_procedures_NN.md` (the shipped `procedures` and `domaiNN` packages)
- WHEN `resolveConsoleSchema` resolves it
- THEN `procedures` MUST contain exactly one guide entry `<package>-usage`, first in the list

#### Scenario: Declared and undeclared entries do not duplicate
- GIVEN a bluepriNNt package whose frontmatter declares `document-sop` at `procedures/document_sop_procedures_NN.md` and whose folder ships the same file
- WHEN `resolveConsoleSchema` resolves it
- THEN `procedures` MUST contain a single `document-sop` entry carrying the declared name

#### Scenario: Undeclared procedures of included blueprints are listed
- GIVEN a bluepriNNt package whose frontmatter includes another package that ships an undeclared procedure
- WHEN `resolveConsoleSchema` resolves the including package
- THEN the included package's undeclared procedure MUST be listed with its `def` scoped to the included package

### Requirement: list_blueprint_procedures unscoped and scoped listings expose package procedures
The unscoped `list_blueprint_procedures` discovery MUST treat a folder named `procedures` as a bluepriNNt package when it carries a package spec of its own, so the `procedures` package and its shipped procedures are discovered rather than skipped.
The scoped `list_blueprint_procedures` listing MUST carry the floor of the bluepriNNt package named by the `parent_spec` of the innermost values document of the scope chain, whether that values document is the scope's own marker or a nested one, with `source_kind: 'blueprint'` and `source: 'bluepriNNt:<package>'`.

#### Scenario: Unscoped discovery finds the procedures package
- GIVEN a domaiNN carrying `specs/bluepriNNts/procedures/spec_NN.md` and its `procedures/` folder
- WHEN `list_blueprint_procedures` is called without a path
- THEN the listing MUST include the `procedures` package's procedures, such as `document-sop` at `procedures/document_sop_procedures_NN.md`, with `source_template: 'procedures'`

#### Scenario: Scoped listing includes the package floor of an undeclared procedure
- GIVEN a domaiNN carrying a `procedures` package and a scope document (`scope: true`) whose `parent_spec` names the package, the package shipping `document_sop_procedures_NN.md` and `usage_procedures_NN.md` with no `procedures:` frontmatter
- WHEN `list_blueprint_procedures` is called with `path` inside that domaiNN
- THEN the listing MUST include `document-sop` and `usage` with `source_kind: 'blueprint'`, `source: 'bluepriNNt:procedures'` and `status: 'selected'`

### Requirement: A page whose only catalog entries are blueprint procedures lists them
The console Procedures view MUST treat a payload whose `procedureGraphs` is empty as having procedures when `schema.procedures` carries non-shadowed entries, rather than showing the empty state, and the Domain tab MUST list the blueprint procedures whenever `schema.procedures` carries non-shadowed entries.

#### Scenario: A domaiNN with package procedures and no runs shows them
- GIVEN a console payload with an empty `procedureGraphs` array and `schema.procedures` holding the procedures package's `generate-document-from-template` and its guide
- WHEN the Procedures view and the Domain tab mount
- THEN both MUST display the blueprint procedures and the Procedures view MUST NOT show `No procedures in this export.`
