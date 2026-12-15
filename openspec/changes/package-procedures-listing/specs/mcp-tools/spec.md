# Delta for mcp-tools

Issue #1601. `list_blueprint_procedures` gains one documented behavior on its surface: procedures a bluepriNNt package ships under `procedures/` without declaring them in the spec frontmatter are listed, by the unscoped discovery that skips a plain folder named `procedures` (but not a `procedures` package that carries its own spec) and by the scoped listing whose floor follows the `parent_spec` of the innermost values document, the same rules `procedure_start` resolves.

## ADDED Requirements

### Requirement: list_blueprint_procedures lists package procedures not declared in frontmatter
`list_blueprint_procedures` MUST list the procedures every bluepriNNt package ships under its `procedures/` folder, declared in the spec frontmatter or not, so the listing matches what `procedure_start` resolves.
The unscoped listing MUST discover a folder named `procedures` when it carries a package spec of its own, while a plain `procedures/` folder inside a package stays skipped.
The scoped listing MUST report the package floor with `source_kind: 'blueprint'` and `source: 'bluepriNNt:<package>'` for a root whose scope document declares `parent_spec`, and the console catalog (`schema.procedures`) MUST carry the same procedures with their reading definitions.

#### Scenario: Unscoped list_blueprint_procedures reports an undeclared package procedure
- GIVEN a domaiNN carrying `specs/bluepriNNts/procedures/spec_NN.md` and `procedures/document_sop_procedures_NN.md`
- WHEN `list_blueprint_procedures` is called with `domain: <domaiNN>`
- THEN the procedures MUST include `document-sop` with `source_template: 'procedures'`

#### Scenario: Scoped list_blueprint_procedures reports an undeclared floor procedure
- GIVEN a domaiNN whose root scope document declares `parent_spec: { name: procedures_V_0-1-0 }` and whose `specs/bluepriNNts/procedures/` ships `generate_document_from_template_procedures_NN.md`
- WHEN `list_blueprint_procedures` is called with `path` at a document of that domaiNN
- THEN the procedures MUST include `generate-document-from-template` with `source_kind: 'blueprint'`, `source: 'bluepriNNt:procedures'` and `status: 'selected'`
