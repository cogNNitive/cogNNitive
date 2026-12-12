# Plan: reusable templates in procedures

- **Goal:** a procedure renders a versioned template (md/html/txt/DOCX) from one instance element, and
  publishes the reviewed result with lineage.
- **Architecture:** a pure render core in nn-core (context, normalization, two engines, validation,
  hashes); two nn-mcp tools (`render_template`, `publish_render`) on the existing runner paths; a
  `Template` Concept in the Artifacts bluepriNNt; one generic procedure; a console edit mode.
- **Tech stack:** TypeScript (NodeNext, explicit `.js` imports), vitest; `mustache` 4.2.0,
  `docxtemplater` 3.71.x, `pizzip` 3.3.x (all pass `scripts/license-policy.json`).
- **Spec:** `openspec/changes/procedure-templates/specs/procedure-templates/spec.md`.
- **Design and rationale:** `openspec/decisions/procedure-templates.md` (D1–D15, M1–M14). Do not
  reopen its §9 discarded options.

## Global constraints

- Generic: no domain-specific names, data or paths anywhere (tests use neutral fixtures).
- Node-only for a domaiNN user: the new deps are bundled into `nn-mcp`; no sidecar, no normalizer.
- `rev` of a file artifact is the sha256 of its bytes; the context hash is a separate `context_rev`.
- Empty for `required` = `''`, `null`, absent, `[]`. `0` and `false` are values.
- Published names: `<stem>_V_x-y-z.<ext>`; first publish `V_1-0-0`, then patch unless minor/major is chosen.
- Publish only from a **closed** run; evidence = `<run>@<render-step>` + the template file path.
- Never render through an `engine` shell step.

## Review focus (most likely misses first)

1. Engine divergence: dotted paths, nulls, absent tags, nested sections, parent-scope lookup.
2. Word-split placeholders in DOCX files edited in Word.
3. Distributed collections and `model@element` normalization of distributed roots.
4. Compensation when the recording changeset conflicts (file removed, no row changed).
5. Publish refusals: open run, sha mismatch, existing destination, concurrent publish.

## File map

| Path | Responsibility |
|---|---|
| `iNNfo/packages/nn-core/src/template/context.ts` | Build the context from an instance: fields, references, collections |
| `iNNfo/packages/nn-core/src/template/normalize.ts` | Plain nested objects, `null`/absent → `''` |
| `iNNfo/packages/nn-core/src/template/render.ts` | `renderTemplate` for md/html/txt (mustache) and docx (docxtemplater) |
| `iNNfo/packages/nn-core/src/template/validate.ts` | Placeholder and `required` validation with the rendering parser |
| `iNNfo/packages/nn-core/src/template/hash.ts` | `contextRev`, canonical effective declaration |
| `iNNfo/packages/nn-core/src/template/declaration.ts` | Parse a `Template` element and its `Collection` children |
| `iNNfo/packages/nn-core/src/index.ts` | Export the template API |
| `iNNfo/specs/bluepriNNts/artifacts/spec_NN.md` (+ `blueprint.json`, catalog) | `Template` and `Collection` Concepts; blueprint version bump |
| `iNNfo/packages/nn-mcp/src/tools/run-outputs.ts` | Accept binary bytes on the private-output path |
| `iNNfo/packages/nn-mcp/src/tools/render-template.ts` | `render_template` tool |
| `iNNfo/packages/nn-mcp/src/tools/publish-render.ts` | `publish_render` tool |
| `iNNfo/packages/nn-mcp/src/server.ts` | Register both tools |
| `iNNfo/packages/nn-core/src/lineage/project.ts:112` | Add `txt` and `docx` to artifact extensions |
| `iNNfo/specs/bluepriNNts/procedures/procedures/generate_document_from_template_procedures_NN.md` | Generic procedure |
| `iNNfo/specs/bluepriNNts/console/ui-kit.js:3862` + `render-procedure-stepper.js` | `NewElementModal` edit mode, opened from the capture step |
| `skills/nn-innfo/SKILL.md` (and Procedures usage guidance) | Template authoring guidance |

## Tasks

Follow `nn-dev-test-driven` (observed RED before code). One PR per task group (A: 1–3, B: 4–5,
C: 6–7, D: 8–9), chained on the previous group's branch, each reviewed with `nn-dev-code-review-request`.

### Task 1 — Declaration parsing and the `Template` Concept (group A)

- **Files:** `nn-core/src/template/declaration.ts`, `artifacts/spec_NN.md`, `artifacts/blueprint.json`.
- **Produces:** `parseTemplateDeclaration(element): TemplateDeclaration | Diagnostic[]` with
  `{ file, targetConcept, required: string[], templateVersion, collections: { name, concept, match: {member, instance}[], sort? }[] }`.
- **Tests:** `parses a template with two collections`; `match pairs are split structurally, values with & and = intact`;
  `missing target_concept is an error`. Then add the Concepts to the bluepriNNt, bump `blueprint_version`
  and refresh `catalog.json` with `blueprint-catalog.mjs` (commit only that bluepriNNt's lines).

### Task 2 — Context builder and normalization (group A)

- **Files:** `nn-core/src/template/context.ts`, `normalize.ts`.
- **Consumes:** `DomainIndex` (`collection`, `resolve`), the knowledge parser.
- **Produces:** `buildTemplateContext(index, instanceAddress, declaration, readModel): TemplateContext | Diagnostic[]`;
  `normalizeContext(ctx): NormalizedContext`.
- **Tests:** `instance fields are the root`; `reference fields are followed one level and nested`;
  `collection matches on instance field values`; `distributed collection is complete across instance models`;
  `members sorted by sort field, else deterministic index order`; `each member model parsed once per build`;
  `ambiguous member address is an error`; `null and absent normalize to empty string, 0 and false stay`.

### Task 3 — Render engines and conformance suite (group A)

- **Files:** `nn-core/src/template/render.ts`; add the three deps to `nn-core/package.json`.
- **Produces:** `renderTemplate(bytes: Uint8Array, format: 'md'|'html'|'txt'|'docx', ctx: NormalizedContext): Uint8Array`.
  docxtemplater: `{{ }}` delimiters, dotted-path parser with parent-scope lookup, `nullGetter: () => ''`.
- **Tests (one table, both engines):** `scalar`, `dotted path`, `absent value renders empty, never undefined`,
  `section over list`, `inverted section on empty list`, `parent-scope lookup inside section`;
  `md does not HTML-escape`, `html escapes`; `docx placeholder split across runs renders` (fixture saved by Word).
- Run `node scripts/check-licenses.mjs` after installing.

### Task 4 — Validation and context hash (group B)

- **Files:** `nn-core/src/template/validate.ts`, `hash.ts`; wire validation into `check_domain`.
- **Produces:** `validateTemplate(bytes, format, declaration, schema): Diagnostic[]`;
  `checkRequired(declaration, ctx): Diagnostic[]`; `contextRev(templateSha, declaration, ctx): string`.
- **Tests:** `unknown placeholder is an error naming field and template`; `reference path through target_concepts passes`;
  `field of collection concept passes inside its section only`; `required field never referenced warns`;
  `required empty values error, 0 and false pass`; `contextRev changes when a used field changes`;
  `contextRev changes when the declaration changes and the file does not`; `contextRev is stable across key order`.

### Task 5 — Lineage extensions (group B)

- **Files:** `nn-core/src/lineage/project.ts:112`.
- **Tests:** `unrecorded docx artifact raises ARTIFACT_WITHOUT_RECORD`; same for `txt`.

### Task 6 — Binary private outputs and `render_template` (group C)

- **Files:** `nn-mcp/src/tools/run-outputs.ts`, `render-template.ts`, `server.ts`.
- **Produces:** tool `render_template({ path, run, step })`: reads the instance artifact of the run,
  loads the declaration, builds/normalizes/validates the context, renders, writes under
  `executions/<run>/outputs/<slug>/`, records the `Run Artifact` with `rev` = bytes sha256 and `context_rev`.
- **Tests:** `renders a docx output and records rev and context_rev`; `binary bytes survive the private-output path`;
  `conflicting changeset removes the file and changes no row`; `required empty refuses before writing`;
  `no engine shell step is used`.

### Task 7 — `publish_render` (group C)

- **Files:** `nn-mcp/src/tools/publish-render.ts`, `server.ts`.
- **Produces:** tool `publish_render({ path, run, bump?: 'patch'|'minor'|'major' })`.
- **Tests:** `open run is refused and nothing written`; `sha mismatch since review is refused`;
  `first publish is V_1-0-0, next is patch`; `minor and major bumps`; `existing destination is refused`;
  `applies produce_artifact citing <run>@<render-step> and the template file`;
  `read_lineage shows the document produced with both evidence items`; `concurrent publish: one wins, one refused`.

### Task 8 — Generic procedure (group D)

- **Files:** `procedures/procedures/generate_document_from_template_procedures_NN.md` (+ usage procedure per `scripts/check-usage-procedure.mjs`).
- Steps: instantiate (element artifact; distributed root normalized to `model@element`), capture
  (optional, human/agent), render (`render_template`), review (decision). Close the run after the
  terminal step with its required outputs validated (`procedure-record.ts:957`); publish is outside.
- **Tests:** `validate_procedure passes`; `end-to-end fixture: instantiate existing element, render md, review, close, publish`;
  `distributed instance root is normalized`; `element without recorded origin is refused with ARTIFACT_NOT_RECORDED`.

### Task 9 — Console edit mode and skills (group D)

- **Files:** `console/ui-kit.js:3862` (`NewElementModal` edit mode: prefilled, emits one `set_fields`
  with changed fields only, optional field filter), `render-procedure-stepper.js` (open it from the
  capture step), `skills/nn-innfo/SKILL.md` and Procedures usage guidance.
- **Tests:** `edit mode prefills current values`; `saving emits one set_fields with only changed fields`;
  `filter shows template fields plus required in template order`. Skills: a reviewer can follow the
  guidance to author a template and run the procedure.
- Run `node scripts/regen.js --must-commit` and commit only what it lists.
