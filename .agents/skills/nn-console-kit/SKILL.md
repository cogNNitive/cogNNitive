---
name: nn-console-kit
version: "1.0.0"
description: Architecture, rendering rules, and bundle integrity guardrails for the cogNNitive domain console (Preact + HTM standalone bundle).
---

# nn-console-kit Skill (Domain Console Architecture & Governance)

## Overview

The `cogNNitive` domain console is a single-file, offline-capable, standalone UMD bundle located at `iNNfo/specs/bluepriNNts/console/nn-console.bundle.js`. It runs in any modern browser without an active server, bundler, or build tool.

Whenever an agent or developer touches the console UI, views, or bundle pipeline, they MUST adhere to these architectural constraints.

---

## 1. Architectural Invariants (MANDATORY)

### Rule A: No JSX — Pure HTM Tagged Templates Only
The console runtime does NOT compile JSX at runtime or during development.
* **FORBIDDEN**: `<div className="card"><span>{title}</span></div>`
* **MANDATORY**: `html\`<div class="card"><span>${title}</span></div>\`` using the global `html` tag provided by `vendor/htm.umd.js` and bound in `nn-preact-init.js`.

### Rule B: Zero Runtime Network Calls & No Modules
* The console must be fully self-contained and work offline on the `file://` protocol.
* **FORBIDDEN**: `fetch(...)`, `XMLHttpRequest`, or `<script type="module">`.
* Payload data is injected into HTML shells via embedded script slots. `nn-config`, `nn-schema` and `nn-view-data` are plain JSON. `nn-model` (`type="application/x-nn-deflate-base64"`) holds the model JSON compressed with deflate-raw (level 9) and base64-encoded; the runtime decodes it with `DecompressionStream('deflate-raw')` in `autoBoot` before the synchronous `boot(document, { modelText })`, and shows a visible error when the browser lacks it. Saved drafts and UI state live in the plain JSON `<script id="nn-drafts">` slot (`{ drafts, uiState }`, `{}` in a fresh export), never in `nn-model`.
* Decode the model of an exported console in Node: `node -e "const h=require('fs').readFileSync(process.argv[1],'utf8');const b=/id=.nn-model.>([^<]*)</.exec(h)[1];console.log(require('zlib').inflateRawSync(Buffer.from(b.trim(),'base64')).toString())" domaiNN_console.html`

### Rule C: No Ad-Hoc NPM Runtime Dependencies
* All runtime code must belong to the canonical sources listed in `scripts/lib/console-bundle.js` (section 2 mirrors that list).
* Adding a third-party library requires explicit maintainer approval and a standalone UMD vendor file placed under `iNNfo/specs/bluepriNNts/console/vendor/`.

### Rule D: One Chart Library (Chart.js) and One Diagram Renderer (SVG)
* Every quantitative chart (built-in tabs and custom views) is a native Chart.js config `{ type, data, options }` drawn with `nnConsole.renderChart(host, config, opts?)`. It sizes the canvas (`opts.width`/`opts.height`, else the host, else 960x400), gives uncoloured datasets the console palette, calls `opts.onPick(item, hit)` with the data item of a clicked element, and returns the Chart, or `null` with a warning when Chart.js is missing. A type Chart.js has not registered (the registered set includes `treemap`) is shown as an error in the host and thrown, never drawn as another type. Never pass an ECharts-shaped option, and never patch `Chart` or add a `window.echarts` shim.
* Every node-and-edge diagram that needs geometry (the Schema tab, the Map tab's neighbourhood) is drawn as SVG with `nnConsole.renderGraph(host, spec, opts?)` from the console's own spec (nodes, edges, marks in px; documented on `renderGraph` in `studio.js`). `opts.onPick(node)` gets the clicked spec node.
* The procedure flow is the exception: `render-procedure-stepper.js` draws it as a layered DOM node list (`buildNativeGraph`: rows of `.dag-node[data-step]` buttons carrying `data-status`, `data-layer` and `current/selected`), and never calls `renderGraph`. It is the only flow renderer; there is no chart or SVG path behind it. Do not add a second one.
* Production code carries no test-only seams: tests read the real Chart (`Chart.getChart(canvas)`) and the real SVG, and click through the DOM.
* Never render a whole element graph: a force layout with ~2000 nodes blocks the page for ~18 s. Show concepts, or a one-hop neighbourhood of one element.

### Rule E: The Procedure Fold Runs As A Hashed Script, Never Through Eval
* The shell's `#nn-procedure-core` slot is inert (`type="application/json"`) in `artifact_shell.html`. `scripts/export-console.mjs` replaces it with an executable `<script type="text/javascript" id="nn-procedure-core">` holding the fold source, and the CSP generator allows it by its SHA-256 hash.
* The fold source assigns its module to a global (`nnProcedureFold` / `__nnFoldModule`), and `nn-procedure-core.js` picks it up from `window` first. That is what lets a real browser project a run's next state with no `unsafe-eval` in the CSP.
* **FORBIDDEN**: adding `unsafe-eval` to the CSP, or making the browser path depend on evaluating the slot's text. The `new Function` fallback still in `nn-procedure-core.js` throws under the CSP and is caught, so in a browser it always returns `false`; do not build on it.
* Why it matters: when the slot shipped as `application/json`, browsers never ran it, `available()` returned `false`, and the stepper silently fell back to passive mode, so choosing a decision did not move the diagram (found 2026-11-23, fixed by #830).

### Rule F: A2UI Arrives As Inert Data, Never As A Renderer
* An A2UI-shaped descriptor MAY ride a payload slot: the exporter already embeds export-time view data (`collectViewData`) and JSON data islands sit outside the executable-script set the CSP hashes, so inert JSON costs nothing.
* **FORBIDDEN**: a renderer, a catalog generated from `ui-kit.js`, or a live return channel inside `nn-console.bundle.js`. View scripts must compile as classic scripts, and a `file://` page has no agent to answer on the other side.
* Why it matters: the 2026-11-27 four-provider review kept A2UI as a rendering comparison over a plain JSON descriptor in a host that renders it natively (D4 step 2, D8, D10–D12). The bundle stays offline with zero network calls; a host-side renderer is the only place the idea survives.

### Rule G: The Schema Owns The Shape, The Console Only Presents It
* A knowledge unit's shape is owned by the bluepriNNt and validated through the schema (`fieldDefOf`). The boundary is **authority, not authorship**: a non-authoritative presentation of an edit form is allowed, and an input to the model or its validator is not.
* **FORBIDDEN**: any console surface that becomes an input to the model or to the schema — anything a validator would have to bless. The console reads the schema and records drafts against it; it never defines a field, an option, a constraint or a rule.
* Why it matters: this rule lived only in the 2026-11-27 review, where the next agent does not read it — the backlog item that produced it (`a2ui-d7-authority-boundary`) says exactly that, and a rule an agent cannot find is a rule that gets re-litigated.

### Rule H: An App Is A View Behind Consent, And Its Folders Come From A Resolver
* An app (`apps/<id>/app.json` + `view.js` in a blueprint package) is registered through `registerView` like any view. `nnApps.registrar` only wraps its `mount` with the consent notice and the Authorized access panel, and adds `ctx.app` (`config()`, `saveConfig()`, `connect()`, `folders()`, `folder(id)`, `onFoldersChanged(cb)`).
* **FORBIDDEN**: an app reading a folder path itself, or a second place that decides what a folder value means. `ctx.app.folder(id)` is the only way in, and it only resolves what the panel lists: resolver A (`nnApps.folderSegments` / `resolveFolder`: a path relative to the connected domaiNN folder, no absolute, drive or `..`, never creates a folder) or resolver B (a folder the user picked, kept by `nnApps.createGrantStore`). Anything else is `not-authorized`.
* A `read` declaration receives a read-only handle (list and read, no write); consent is keyed on the permission set, never on the code. Revoking forgets the consent and every picked folder, never the connected domaiNN folder handle.

---

## 2. Canonical Bundle Sources (`scripts/lib/console-bundle.js`)

The console bundle is composed strictly in dependency order:

1. `nn-slug.generated.js` (`nnSlug`) — Slug generation
2. `nn-address.generated.js` (`nnAddress`) — Canonical address parsing
3. `vendor/preact.umd.js` (`preact`) — Preact core
4. `vendor/htm.umd.js` (`htm`) — Hyperscript Tagged Markup
5. `nn-preact-init.js` (`nnPreact`) — Global `html` binding
6. `vendor/chart.umd.min.js` (`Chart`) — Chart.js 4.4.7 (MIT), quantitative chart library
7. `vendor/chartjs-chart-treemap.min.js` (`chartjs-chart-treemap`) — chartjs-chart-treemap 2.3.0 (MIT), hierarchical treemap plugin
8. `visuals.js` (`nnVisuals`) — Colour vocabulary and visual helpers
9. `nn-icons.js` (`nnIcons`) — Inline SVG icon library
10. `ui-kit.js` (`nnUI`) — UI primitives (badges, status tags, accordions)
11. `review.js` (`nnReview`) — Interactive changeset review widgets
12. `studio.js` (`nnStudio`) — Timeline grid calculations, formulas, charts, and studio analytics
13. `nn-fsa.js` (`nnFsa`) — File System Access writer for a connected domaiNN folder
14. `nn-procedure-fold.generated.js` (`nnProcedureFold`) — Generated procedure fold (see Rule E)
15. `nn-procedure-core.js` (`nnProcedureCore`) — Procedure projection over the fold
16. `nn-runtime.js` (`nnConsole`) — Application state, router, and view switcher. Its source is `runtime/*.js`, one fragment per area (identity, query, filter bar, navigator, sources and files, summary, versions and users, map, schema, export, boot, ...), concatenated in the order of `runtime/compose.js` inside one closure. `nn-runtime.js` itself is only the Node entry that compiles that concatenation
17. `render-procedure-stepper.js` (`nnProcedureStepper`) — Interactive step-by-step procedure runner

---

## 3. Workflow & Verification Loop

When modifying any console source file under `iNNfo/specs/bluepriNNts/console/`:

### Step 1: Edit Sources
Make your changes in the individual source files (e.g., `ui-kit.js`, `runtime/20-map.js`), NEVER by editing `nn-console.bundle.js` directly.

### Step 2: Regenerate Bundle
```bash
npm run build:console
```
*(Runs `node scripts/build/build-console-bundle.mjs`)*

### Step 3: Drift Check
```bash
npm run check:console-bundle
```
Verifies that:
- `nn-console.bundle.js` matches fresh composition from sources.
- No `fetch(` calls exist.
- No `type="module"` exists.

### Step 4: Run Console Regression Tests
```bash
node scripts/export-console.test.mjs
```
Ensures metadata injection, HTML compilation, SHA-256 integrity, and model navigation remain green.
