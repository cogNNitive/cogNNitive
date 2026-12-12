# Delta for procedure-templates

Design and decision log: `openspec/decisions/procedure-templates.md` (validated by two models, 2026-12-12).

## ADDED Requirements

### Requirement: A Template element declares a template
The Artifacts bluepriNNt MUST declare a `Template` Concept whose element carries `file`, `target_concept`, `required` and `template_version`, with one child `Collection` element per collection carrying `concept`, `match` and an optional `sort`.
`match` MUST be parsed as structured equality pairs `<member field> = <instance field>`, never interpolated into a query string.
A template MUST NOT require a sidecar: the render reads and hashes the template file itself.

#### Scenario: A declared template validates
- GIVEN a `Template` element whose `file` exists and whose `target_concept` is a Concept of the domaiNN
- WHEN the domaiNN is checked
- THEN no template diagnostic MUST be reported

#### Scenario: A collection value cannot alter its filter
- GIVEN an instance whose matched field value contains `&` and `=`
- WHEN the collection is resolved
- THEN the members MUST be exactly those whose member field equals that full value

### Requirement: The instance element is the only root of the render context
The render context MUST be built from one instance element of the template's `target_concept`: its fields, its reference fields followed to their target elements, and its collections.
Collection members MUST come from `DomainIndex.collection(concept)`, for compact and distributed concepts alike, hydrated by parsing each member's model at most once per render.
Members MUST be ordered by `sort` when declared, else by the index's deterministic order, and an ambiguous member address MUST be an ERROR.

#### Scenario: A distributed collection is complete
- GIVEN a collection over a concept stored distributed across several instance models
- WHEN the context is built
- THEN every matching member from every instance model MUST be present, in deterministic order

### Requirement: Both engines read one normalized context
Text formats (md, html, txt) MUST render with `mustache` and DOCX MUST render with `docxtemplater` using `{{ }}` delimiters, a dotted-path parser with parent-scope lookup and a `nullGetter` returning the empty string.
Before rendering, the context MUST be normalized to plain nested objects in which `null` and absent values are the empty string.
One conformance suite MUST run the same cases through both engines and expect the same text.

#### Scenario: An absent value renders empty in both engines
- GIVEN a template referencing `{{program_ref.alias}}` and an instance whose reference is empty
- WHEN it is rendered as md and as DOCX
- THEN both outputs MUST contain the empty string where the value goes, never `undefined`

#### Scenario: Markdown is not HTML-escaped
- GIVEN a value containing `<` and `&`
- WHEN it is rendered as md
- THEN the output MUST contain the characters unescaped

### Requirement: Templates are validated with the rendering parser
Template validation MUST use the same parser as rendering and MUST run when the domaiNN is checked and before rendering.
A placeholder that is neither a field of the target Concept, a path through reference fields, a declared collection, nor, inside a section, a field of the collection's Concept or an enclosing scope MUST be an ERROR.
At render, a field listed in the template's `required` whose value is `''`, `null`, absent or `[]` MUST be an ERROR; `0` and `false` MUST count as values.

#### Scenario: An unknown placeholder is refused
- GIVEN a template containing `{{unknown_field}}`
- WHEN the domaiNN is checked
- THEN an ERROR MUST name `unknown_field` and the template

### Requirement: render_template writes a private, hashed output
nn-mcp MUST expose `render_template`, which renders a run's instance with its template and writes the bytes under `executions/<run>/outputs/<slug>/` through the existing write-then-commit-or-compensate path, extended to binary files.
The `Run Artifact` row MUST record `rev` as the sha256 of the written bytes and a separate `context_rev` hashing the template sha256, the canonical effective declaration and the normalized context, in the same changeset.
Rendering MUST NOT run through an `engine` shell command.

#### Scenario: A failed commit leaves no recorded output
- GIVEN a render whose recording changeset conflicts
- WHEN `render_template` runs
- THEN the written file MUST be removed and no `Run Artifact` row MUST change

#### Scenario: Drift is detected
- GIVEN a rendered artifact and a later edit to a field the template uses
- WHEN the context is rebuilt
- THEN its `context_rev` MUST differ from the recorded one

### Requirement: Publishing consumes a closed run
Publishing MUST be an explicit action on a closed run whose review step approved the render, and MUST refuse when the private file's sha256 differs from the recorded `rev`.
It MUST write the file to the Artifact's `at` with the next `_V_x-y-z` suffix (`V_1-0-0` first, then the patch unless the reviewer chooses minor or major), MUST refuse an existing destination, and MUST apply a `produce_artifact` change whose evidence cites `<run>@<render-step>` and the template file.

#### Scenario: An open run cannot be published
- GIVEN a run whose review step is completed but which is not closed
- WHEN publish is requested
- THEN it MUST be refused and no file MUST be written

#### Scenario: A published document has lineage
- GIVEN a published document
- WHEN `read_lineage` is read
- THEN it MUST show the document produced by a change whose evidence includes the closed run and the template file

### Requirement: One generic procedure generates documents from templates
The Procedures bluepriNNt MUST ship `generate_document_from_template` with one slot `template` and the steps instantiate (create or select the instance; an `element` artifact recorded as `model@element`), capture (optional, human or agent), render, and review.
A distributed instance root MUST be normalized to `model@element` before it is recorded.

#### Scenario: Selecting an existing instance
- GIVEN an existing instance element with a recorded origin change
- WHEN the instantiate step selects it
- THEN its artifact MUST be validated with the element's origin change id as `rev`
