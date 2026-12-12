# Decision: reusable templates in procedures, captured by form or agent

Date: 2026-12-12
Status: accepted (validated by Claude and GPT-6.1 Terra, review round 4 «Sin bloqueantes»)
Spec: `openspec/changes/procedure-templates/specs/procedure-templates/spec.md`

Nothing is implemented yet. Four review rounds (R1–R9, S1–S11, T1–T2) and fourteen maintainer
decisions (M1–M14, grill-me) are recorded here; §11 and §12 supersede the body where they differ.
§9 lists what was discarded and why. Ids are kept for cross-reference.

## 1. Problem

Procedures often end in a document: a report, an invoice, an evaluation sheet, an e-mail. Today an
agent reads a "template" with free placeholders and writes the deliverable by hand. Nothing declares
which placeholder maps to which field, nothing validates the template, there is no typed form to
capture missing values, and a deliverable cannot be traced to the data it came from.

Goals: one placeholder syntax for every format; an unambiguous placeholder-to-field map; a versioned
template; capture by console form or agent before generating; outputs in several formats and, later,
as a model element; maximum reuse of existing mechanisms; no over-engineering; Node-only for a
domaiNN user; a generic mechanism with no domain-specific data. Domains adapt to the mechanism.

## 2. The model in one paragraph

A **template** is a file plus a `Template` element that declares it. Its **variables are the Field
Definitions of a Concept**; an **instance** is one element of that Concept and the only root of the
data. A **run** of one generic procedure instantiates (creates or selects the instance), captures
values (form or agent), renders into the run's private outputs, and, on approval, an explicit publish
writes a versioned file recorded by a `produce_artifact` change that cites the template and the
instance.

## 3. Decisions

### D1 (M1). Variables are Field Definitions; the instance is the only data root

- Template variables are the Field Definitions of a Concept in the domaiNN's bluepriNNt: type,
  options, reference targets and widget come from there. No placeholder concept, no types in the
  template.
- An instance is an element of that Concept. It is the **only root** of the render context; everything
  else is reached from its fields: references (`{{program_ref.alias}}`) and collections filtered by its
  field values (D4). Every generated document is backed by an element.
- Placeholder-to-field map is name identity: `{{notes}}` is the field `notes`.

### D2 (M4, M12). Template = file + one `Template` element; no sidecar, no new bluepriNNt

- A new `Template` Concept in the existing **Artifacts** bluepriNNt (one concept, not a new
  bluepriNNt). Fields: `file`, `target_concept`, `required` (fields required **by this template**),
  `template_version`. One child element per collection:

  ```
  ## NN Template: Monthly report
  file:: templates/monthly_report_V_0-3-0.docx
  target_concept:: Report
  required:: [summary]
  template_version:: V_0-3-0

  ### NN Collection: follow_ups
  concept:: Follow Up
  match:: program_ref = program_ref, period = period
  sort:: member_name
  ```

- **No sidecar** (M12): the render hashes the template bytes itself, and the publish change cites the
  template path. `cognitivize` needs a normalizer for DOCX (`nn-mcp/src/tools/cognitivize.ts:62`),
  which would break Node-only. A domaiNN may keep a sidecar for its own reasons; the mechanism never
  reads one.
- Not the procedure's `Artifact` element (ties the template to one procedure); not a `Source` entry
  (adds nothing, D11).

### D3 (S3). Syntax: Mustache, logic-less, one resolver for both engines

- `{{var}}`, `{{a.b}}`, sections `{{#list}}…{{/list}}`, inverted `{{^list}}…{{/list}}`. Lists and
  conditionals are in v1. No helpers, no lambdas (computation happens before, D13).
- Text formats: `mustache`. DOCX: `docxtemplater` with `{{ }}` delimiters.
- The engines differ on dotted paths, `null` shadowing and absent tags (docxtemplater prints
  `undefined` by default). So the context is **normalized** before rendering: plain nested objects,
  references already followed, `null`/absent → `''`. docxtemplater gets a custom `parser` (dotted path,
  parent-scope lookup) and `nullGetter: () => ''`. **One conformance suite** runs the same cases
  through both engines.
- Escaping per format: none for md/txt, HTML for html; DOCX handled by docxtemplater.
- Existing `{{name}}` placeholders are already valid; compatibility is declaring the field.

### D4 (M7, S7). Collections resolve through `DomainIndex.collection`

- A collection is `concept` + `match` (structured equality pairs `<member field> = <instance field>`) +
  optional `sort`. Never a query string, so a value containing `&` or `=` cannot alter a filter.
- Members come from `DomainIndex.collection(concept)` (`nn-core/src/domain/index.ts:65`): every
  instance across the domaiNN, compact or distributed. `CollectionMember` has address/path/slug, not
  values (`domain/types.ts:129`), so members are **hydrated by parsing their model once per render**,
  cached by path, as `resolve-sources.ts:65` already does.
- Order: `sort::` when declared, else the index's deterministic order (id, slug, path). An ambiguous
  address is an ERROR.

### D5. Layers, never mixed

| Layer | What it is | Where it lives |
|---|---|---|
| Form schema | Field Definitions of the template's Concept | bluepriNNt (level 2) |
| Template | File and its `Template` element | domaiNN files + Artifacts catalog |
| Instance values | Fields of one element of the Concept | kNNowledge, written by changeset |
| Run payload | `template` (reference to the `Template` element) | run `params` |
| Render | Bytes + `Run Artifact` (`rev` = file sha256, `context_rev`) | `executions/<run>/outputs/<slug>/` |
| Published artifact | Versioned file + `produce_artifact` change | the Artifact's `at` |

### D6 (M10, S6). Versioning

- One `Template` element per template. A new version writes a new write-once file
  `<name>_V_x-y-z.<ext>` and moves `file`; procedures point at the template, never at a version.
- `template_version` (`V_x-y-z`, the repo's rule) bumps when the file **or** the declaration (target
  Concept, `required`, collections) changes. History is the change log.
- A versioned name does not prevent an edit; the hashes (D12) detect it. No immutability promised
  beyond detection.

### D7 (M3). v1 formats: text (md, html, txt) and DOCX

- One output contract: render → file → `Run Artifact`.
- **Element output is v2** (§7): a field → expression map rendered into an `add_element`/`add_model` +
  `set_fields` changeset.
- **CSV/JSON out**: text templating breaks their escaping; if ever needed, structured serializers over
  the same context.
- **PDF is not a template format**: an optional conversion step with a tool the domain chooses.

### D8 (M2, M9, S8). One generic procedure; instantiation is its first step

`generate_document_from_template` in the Procedures bluepriNNt. Slot: `template`. Steps:

1. **Instantiate** — create the instance or select an existing one; output `Artifact kind:: element`.
   A distributed root is normalized to `model@element` first. The runner records the element's
   **origin** change id as `rev` (`procedure-record.ts:764-790`): it pins *which* element, **not its
   values** (D12 covers values). An element with no recorded origin is refused with the existing
   `ARTIFACT_NOT_RECORDED`.
2. **Capture** — `human` opens the capture form (D1a), or `agent` proposes a changeset. Optional; the
   element can also be edited outside the run.
3. **Render** — `render_template` (D10); input is the instance artifact.
4. **Review** — `human` approves or rejects the render.
5. **Publish** — explicit action (D14).

A new artifact version is a new run; no loops. Batch generation is several run starts.

### D1a (M13). Capture form = `NewElementModal` in edit mode

Same dialog and widgets as element creation (`console/ui-kit.js:3862`), prefilled with the current
values; saving emits one `set_fields` draft with the changed fields only (the draft the console already
produces, `console/nn-runtime.js:10910`). Optional filter: the fields the template references plus its
`required`, in template order. Opened from the run's capture step.

### D9 (R8, S9). Validation

- One parser for validation and rendering.
- ERROR: a placeholder root that is neither a field of the target Concept, a reference path through
  `reference` fields' `target_concepts`, nor a declared collection; inside a section, not a field of the
  collection's Concept or of an enclosing scope.
- ERROR at render: a field in the template's `required` is empty. Empty means `''`, `null`, absent or
  `[]`; `0` and `false` are values.
- WARNING: a `required` field never referenced by the file.
- Runs when the template is saved (`check_domain`) and before rendering.

### D10 (R6, S1, S5). `render_template` is an nn-mcp tool

- Not an `engine` step: `engine` runs a shell command and refuses the call when any param is not
  shell-safe (`procedure-record.ts:1196`); `requested_outputs` is UTF-8 up to 256 KiB.
- It builds and normalizes the context, renders, and writes bytes under
  `executions/<run>/outputs/<slug>/` via the existing write-before-commit-then-compensate path
  (`procedure-record.ts:1851`, `run-outputs.ts:174`), extended to binary bytes.
- The `Run Artifact` row gets `rev` = **sha256 of the file bytes** (the runner rejects anything else,
  `procedure-record.ts:792`) and a separate `context_rev` (D12), in the same changeset.
- Guarantee: compensation on a failed commit, not a filesystem transaction. A crash may leave an
  unrecorded file in the run's private outputs: harmless, detectable.

### D11 (M5, S2). Lineage through `produce_artifact`

A published document is derived from its template and its data. The publish applies a
`produce_artifact` change whose evidence cites the template file and the instance element.
`read_lineage` builds its edges from applied changes (`server.ts:669`, `lineage/project.ts:495`), so
"which template and which data produced this" needs no new projection, and the existing
`ARTIFACT_WITHOUT_RECORD` diagnostic covers unrecorded `md`/`html`/`htm`/`csv`/`json` outputs only (`lineage/project.ts:112`); `txt` and `docx` need the extension list widened (plan item, T2).

### D12 (M6, S1, S6). Traceability and drift, no data copy

- `context_rev = hash(template sha256 + canonical effective declaration + normalized context)`; the
  context includes instance values and collection membership and order.
- Drift: rebuild, compare `context_rev`; a mismatch marks the artifact stale.
- No `context.json`: past values come from the change log; the published file is the readable
  snapshot. Exact regeneration of an old version from changed data is not promised.

### D13 (M8, S10). Formatting lives in presentation fields

The step that computes a value writes its formatted form to a field (`total` / `total_text`) **in the
same changeset**. Templates stay logic-less; the displayed value is in the model and reviewable.

### D14 (M11, S4). Publish is an explicit action

- Approval alone copies nothing.
- The publish call names the reviewed render; refuses if the private file's sha256 changed since
  review; resolves the next `_V_x-y-z` (an instance's first publish is `V_1-0-0`, later ones bump the
  patch unless the reviewer chooses minor or major); refuses an existing destination; writes the file to
  the Artifact's `at`; applies the `produce_artifact` change (D11).
- A rejected render never reaches the published location.

### D15. Genericity and skills

- No domain-specific data, names or paths in the implementation.
- Done includes updating `nn-innfo` and the Procedures usage guidance, or adding a template-authoring
  skill. Personal data handling is out of scope.
- Typed slots in core (`SlotDecl` drops `type/label/options`) are useful but **not in v1** (S11).

## 4. Dependencies and installation

| Package | Licence | `scripts/license-policy.json` |
|---|---|---|
| `mustache` 4.2.0 | MIT, no deps | allow |
| `docxtemplater` 3.71.x | MIT; dep `@xmldom/xmldom` (MIT) already in the tree | allow |
| `pizzip` 3.3.x | `MIT OR GPL-3.0` → best branch, MIT | allow |
| `pako` (via pizzip) | `MIT AND Zlib` | allow |

Pure JavaScript, bundled into the self-contained `nn-mcp` bundle: **a domain user needs only Node.js**.
No sidecar, no normalizer. Cost: bundle size (to measure).

## 5. Evidence

- **Pilot** (throwaway): a real monthly report template in Mustache, rendered from a real kNNowledge
  file, reproduced the hand-written report (same 9 members, same 4 sessions). Found: collections are
  needed; references and sections work; a date-range filter needed a domain-side period field; HTML
  escaping must be off for Markdown; free text needs a field on the instance.
- **Fit**: monthly report, invoice (computed and formatted first, html render, optional PDF), plain-text
  e-mail and a DOCX evaluation sheet fit. Spreadsheet ledger updates and file copying are not rendering.

## 6. Risks

- Word splits `{{x}}` across XML runs; needs tests with files edited in Word.
- Engine divergence outside the normalized context (conformance suite, D3).
- Bundle size growth.
- Write-once template files: detected, not enforced.
- Hydration cost of large collections (parse once per model, cached).

## 7. Element output (v2) reference case

Creating a distributed instance whose fields are copied from other elements following a fixed skeleton
(`add_model` + `update_field` + cleanup, by hand today). An element template = target Concept +
per-field Mustache expressions over the instance context, rendered into one changeset for review.

## 8. Implementation slices (proposed order)

1. Render core in nn-core: context builder (instance, references, collections with hydration/sort),
   normalization, both engines behind one resolver, conformance suite, `context_rev`.
2. `Template` Concept in the Artifacts bluepriNNt + validator (D9).
3. `render_template` in nn-mcp (D10), binary private outputs.
4. Publish action (D14) with `produce_artifact` (D11).
5. Generic procedure (D8) and its usage procedure.
6. Console: `NewElementModal` edit mode opened from the capture step (D1a).
7. Skills (D15).

## 9. Discarded, and why

| Discarded | Why |
|---|---|
| `Placeholder` concept with `marker`/`field` | Duplicated Field Definitions; no type, no widget |
| Values on the template element | Conflates schema and data |
| Values in run `params` | Untyped, not queryable, lost on close, shell-unsafe |
| A dedicated `templates` bluepriNNt | One `Template` concept in Artifacts suffices |
| Handlebars | Same syntax for our subset; pulls `uglify-js`, invites helpers |
| `query_units` for collections | One file per query, string interpolation, model paths in templates |
| Separate `target` + instance | Two roots; unclear what to create or pass |
| Pinning via `Input` rows | Caller-supplied rev; nothing pins membership |
| `context.json` per output | Copies data already in the model and the file |
| `rev` = context hash | The runner requires the file's sha256 |
| `engine` command for rendering | Shell, `UNSAFE_COMMAND` on any param, text-only outputs |
| Lineage via the sidecar's `sources` | `read_lineage` reads applied changes; sidecars have one writer |
| Sidecar for templates | Not Node-only for DOCX; no load-bearing role left |
| CSV/JSON via templates | Escaping breaks them |
| Formatters / helpers | A mini-language; values not in the model |
| A `Template` element per version | Procedures repointed on every bump |
| Rendering straight into `at` / publish on approval implicitly | Unreviewed or unrecorded files in published locations |
| Per-field editing only for capture | Ten dialogs for a ten-field sheet |
| Typed slots in v1 | Not a prerequisite once the `instance` slot is gone |
| Dropping the generic procedure (reviewer) | One document vs. a copy per domaiNN |

## 10. Review round 3 question

Is there any **blocker** that prevents implementing this design as written, or any **factual error**
about the existing code? Everything else is a note for the implementation plan, without veto.

## 11. Review round 3 (GPT-6.1 Terra): «Con bloqueantes»

Both findings verified against the code.

- **T1 (blocker, D8/D11): an open model cannot be cited as evidence.** `resolveModelCitation` refuses any
  model without a closing event (`CITATION_NOT_CLOSED`, `changeset/engine/model-citation.ts:39`), and
  `apply-change.ts:1132` applies it to every evidence item: "a closed model is a frozen record, so it is
  a source; an open one is knowledge still changing". An instance element lives in an open model, so a
  `produce_artifact` citing it is refused at publish. Open: G7.
- **T2 (factual error, D11): `ARTIFACT_WITHOUT_RECORD` does not cover `txt` or `docx`.** The projection's
  artifact extensions are `md, html, htm, csv, json` (`lineage/project.ts:112`). The D11 claim is
  narrowed; extending the set to `txt` and `docx` is a plan item (it would raise new warnings for
  existing unrecorded files in domaiNNs).
- Notes for the plan: test publish with open compact and distributed models; D1a's `set_fields` path
  exists for creation, the multi-field edit flow must be wired; specify commit-failure and concurrent
  publish behaviour.

### Maintainer decision, round 3

- **M14 (2026-12-12). Publish after the run closes, citing the closed run.** The generic procedure ends
  at **review**; on approval the run reaches its terminal state and is closed (`close_model`). Publish
  is then an action on that closed run: its `produce_artifact` evidence cites `<run>@<render-step>` and
  the template file. A closed run is an accepted citable record — verified by
  `nn-mcp/test/procedure-execution.test.ts` ("accepts citing a closed run and stamps its file hash";
  an open run is refused with `CITATION_NOT_CLOSED`). The closed run freezes the instance address and
  origin rev, the render's sha256 and `context_rev`, and the approval. Lineage: published document ←
  closed run ← instance and template. The core citation rule is unchanged and the instance stays
  editable. The maintainer values the resulting transactional shape: a run is one reviewed, closed
  transaction; publishing consumes it. Supersedes D8 step 5 and the evidence part of D11/D14.
  Resolves T1/G7.

## 12. Review round 4 (confirmation of M14): «Sin bloqueantes»

GPT-6.1 Terra verified that a closed run is accepted as model evidence, that `produce_artifact` accepts a
target outside `executions/` and evidence listing the run and a resolvable template file. The pending
D11 wording (T2) was corrected. Plan notes: close only after the terminal step is completed and its
required outputs validated (the runner refuses otherwise, `procedure-record.ts:957`); test the full
publish with both evidence items, a valid destination and the real render-step slug; keep widening the
diagnostic's extension list as an explicit task.
