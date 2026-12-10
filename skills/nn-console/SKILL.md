---
name: nn-console
description: "Author, scaffold, customize, and regenerate iNNfo domain consoles and custom views. Guides reusable InnfoUI component usage (KuBadge, Table, KpiGrid, ElementCard) for Knowledge Units, DaisyUI styling patterns, the registerView contract, shared draft store mutation, and console compilation. Triggers: console, custom view, add view, new view, domaiNN_console, regenerate console, innfo-ui, triage view"
version: "V_1-0-1"
last_updated: 2026-10-27
empty_sections_mode: "ask-per-section"
license: MIT
metadata:
  source_type: "integrated"
  source: "https://github.com/cogNNitive/cogNNitive/tree/main/skills/nn-console"
  installed_at: "2026-10-17"
bundled_blueprints: []
---

# Skill: nn-console

## 0. Activation Gate
Execute the canonical activation gate defined in `nn-preflight` (session greeting + deterministic preflight integrity check). If already executed by `nn` in the current session, skip duplicate preflight execution.

---

## 1. Scope & Core Principles

This skill governs the lifecycle of **domaiNN consoles** (`domaiNN_console.html`) and specialized **views (tabs)**.

### Core Architecture Rules:
1. **Single-file Artifact**: A domaiNN console is a standalone, offline, self-contained HTML file compiled into `artifacts/<stem>_console/<stem>_console.html` (or `domaiNN_console.html` at domain root).
2. **Views are Modular Tabs**: A custom console is built by adding views. Views are discovered strictly by file-system convention; there is no manifest file.
3. **Write-once & Shared Changeset**: All editable views share the same live draft store and modal. Any proposed change lands in the domain's unified changeset.

---

## 2. UI Copy & Design Rules: Knowledge Units & DaisyUI

### 2a. English UI Copy and Canonical Vocabulary

All user-visible text in a console MUST be in English, including tab titles,
buttons, labels, placeholders, tooltips, errors, empty states, confirmations,
and accessible names. Use the canonical terms `domaiNN`, `bluepriNNt`, and
`kNNowledge`; explain them in plain English when context does not make their
meaning clear. Treat `workspace`, `template`, and `model` as legacy routing
aliases where applicable, not as preferred product labels. Keep API property
names, file paths, and protocol values unchanged unless the task explicitly
changes their contract.

Action labels MUST describe the result of the action. Use “Send” only when the
console sends content to a recipient; use “Download” or “Save” when it creates a
file. Name views for the task they support rather than their layout.

Use the [User Interface Glossary](../../docs/documentation/content/ui-glossary.md)
for the approved user-facing meanings and copy patterns.

### 2b. Knowledge Unit Presentation (Mandatory Component Reuse)
Whenever displaying, citing, or referencing a **Knowledge Unit** (element, concept, field, cell, marker, citation, status), the agent **MUST** reuse canonical `ctx.ui` (`InnfoUI`) components rather than crafting custom markup:
- **Entities & Badges**: Represent entities with `ctx.ui.KuBadge({ kind, id, name, value, ... })` or `ctx.ui.ElementPill(...)`.
- **Tabular Data**: Use `ctx.ui.Table({ columns, rows }, { onEdit, onSelect })`. It automatically renders proper `KuBadge` elements and handles styling.
- **Metrics & KPIs**: Use `ctx.ui.KpiGrid({ items: [...] })`.
- **Card Presentations**: Use `ctx.ui.ElementCard(...)`.
- **Action Triggers**: Use `ctx.ui.KuActions(...)` or `ctx.ui.icon(name, size)`.

### 2c. Custom UI & Styling (DaisyUI First)
When custom UI elements, panels, cards, filters, or layout controls are needed:
1. **Use DaisyUI**: Style elements using the **DaisyUI** component classes and Tailwind utility classes already embedded in `nn-ui.css`:
   - **Buttons**: `btn`, `btn-primary`, `btn-sm`, `btn-outline`, `btn-ghost`.
   - **Containers & Cards**: `card`, `card-body`, `card-title`, `bg-base-100`, `bg-base-200`, `shadow-sm`, `rounded-lg`.
   - **Badges & Tags**: `badge`, `badge-primary`, `badge-outline`.
   - **Alerts & Notices**: `alert`, `alert-info`, `alert-warning`, `alert-error`.
   - **Form Controls**: `input input-bordered input-sm`, `select select-bordered select-sm`, `checkbox`, `textarea`.
   - **Layout & Spacing**: Flexbox and grid utilities (`flex`, `flex-col`, `grid`, `gap-2`, `gap-4`, `p-4`, `items-center`).
2. **No Ad-Hoc Raw CSS**: Avoid inline styles (`style="..."`) or injecting custom `<style>` tags when a DaisyUI or layout utility class accomplishes the design.

---

## 3. View Discovery & File Locations

Views are discovered automatically during console compilation:

| Type | Path Convention | Notes |
|---|---|---|
| **domaiNN View** | `<domainRoot>/consoles/views/<slug>.js` | Most common. Domain-specific (e.g. `triage.js`, `missing-descriptions.js`). |
| **bluepriNNt View** | `<blueprintDir>/assets/console-view-<slug>.js` | Shipped with a reusable blueprint package. Must be flat under `assets/`. |

### Script Constraints (Classic Scripts):
- **NO ES Modules**: Views are classic browser scripts wrapped in an IIFE. **Never** use `import` or `export` keywords (compilation will fail AST verification).
- **Slug Identity**: The view `id` is derived strictly from the filename slug (`/^[a-z0-9]+(-[a-z0-9]+)*$/`).
- **Reserved IDs**: Do not use `explorer`, `matrices`, or `review`.
- **Regeneration via MCP**: When authoring or editing custom views in an agent session, call the `regenerate_console` MCP tool (or CLI `scripts/export-console.mjs <domainRoot> --domain`) to compile views and refresh `domaiNN_console.html`.

---

## 4. Scaffolding CLI

Before manually authoring a view, execute the built-in scaffolding CLI:

```bash
# Domain custom view (default: table template)
node scripts/export-console.mjs <domainRoot> --new-view <slug> --template table --title "<Title>"

# Available templates: table, kpi, blank
node scripts/export-console.mjs <domainRoot> --new-view triage --template blank --title "Source Triage"
```

---

## 5. View Contract (`registerView`)

Every view file must call `registerView(def)`:

```javascript
registerView({
  title: 'Source Triage',    // String visible in tab
  icon: 'filter',             // Icon slug from Lucide/InnfoUI
  order: 40,                  // Numeric tab order (lower appears first)
  kind: 'editable',           // 'editable' (can propose changes) or 'readonly' (isolated)
  mount(ctx) {
    // Render view inside ctx.container
  }
})
```

### The `mount(ctx)` Context:
The `ctx` object provides:
- `ctx.container`: DOM HTMLElement representing the tab panel.
- `ctx.doc`: The DOM `document` object.
- `ctx.ui`: The `InnfoUI` component library.
- `ctx.payload.model`: The active domain knowledge graph (elements, matrices, metadata).
- `ctx.payload.schema`: Active blueprint schemas and concept definitions.
- `ctx.store` *(editable only)*: Shared draft store (`propose()`, `drafts()`, `onChange()`).
- `ctx.modal` *(editable only)*: Shared review and edit modal (`edit()`, `comment()`).
- `ctx.mountHtml(html)` *(readonly only)*: Mounts static HTML into a sandboxed, CSP-hardened iframe.

---

## 6. Proposing Changes from a View

When user interaction in a view should modify domain data, NEVER write directly to disk files. Always propose drafts through `ctx.store.propose`:

```javascript
// Propose a correction on an existing element's field
ctx.store.propose({
  kind: 'correction',
  elementId: el.id,
  field: 'status',
  proposed: 'developing'
});

// Propose a reviewer comment
ctx.store.propose({
  kind: 'comment',
  elementId: el.id,
  comment: 'Identified during visual triage for transcription.'
});
```

Drafts appear immediately in the **Changes** tab of the console and are exported in the unified changeset.

**Handing drafts back.** The header's hand-back menu holds, in order: **Save to changes/** (writes the pending model changes straight into the connected domaiNN's `changes/` folder through File System Access, one sealed changeset per model, so a verdict on one model never travels in another model's file; Chrome or Edge on a whole-domain console, otherwise disabled with the reason), **Send** (writes the console file for `import_console`, and the only path for run requests), **Copy prompt** and **Review what you send**.

**Hard rules for agents asking for a console review:**

1. Always include the clickable link to the console as an absolute `file:///…/domaiNN_console.html` URL, plus the view hash (`#<view-id>`) when known. For a knowledge unit, use the deep-link forms in `nn-navigation` (Navigator first; the URL goes in a fenced code block).
2. Never name a button or menu entry you have not verified exists in this console version; describe the outcome instead.
3. A console the user attaches is read with `import_console`, never by parsing its HTML.

**Save Snapshot** writes the file the console was opened from, so a saved console keeps its path: the first save picks it (the dialog proposes the opened file's own name) and the handle is remembered, so every later save overwrites that same file with no dialog. It writes the drafts and the UI state into the file itself, in the plain JSON slot `<script type="application/json" id="nn-drafts">` (`{ "drafts": [...], "uiState": {...} }`, `{}` in a fresh export), and the model payload stays in `<script id="nn-model">`, compressed with deflate-raw and base64-encoded. An agent that receives the saved HTML does not read those slots by hand: it calls the nn-mcp tool `import_console path=<file>` — or `import_console` with no `path` when the console was saved in place at the domaiNN's own `domaiNN_console.html` — which checks the file belongs to the domaiNN, writes the changeset "Download changes" would have produced and, with `apply=true consume=true`, applies it, consumes its Step Requests through `procedure_record request=<id>` and starts its requested runs.

A request for a new procedure run is a draft of kind `run_start`: `{ "kind": "run_start", "procedure": "<procedure id or domain-relative *_procedures_NN.md path>", "params": { "<slot>": "<value>" }, "run": "<optional lowercase slug>", "path": "<optional scope the id resolves from>" }`. The draft store validates it (`procedure` required, `params` an object, `run` a slug), the changeset export skips it, and `import_console` starts the run through `procedure_start` with the reviewer as actor. A view proposes one with `ctx.store.propose({ kind: 'run_start', procedure, params })`. Importing the same saved file again does not start a second run: a request without a `run` gets an id derived from the draft, and a run that already exists under it is reported as `already_started`.

The person's final choice for a completed run is a draft of kind `run_handoff`: `{ "kind": "run_handoff", "run": "<run slug>", "choice": "administrator" | "agent" }`, one per run (a later choice replaces it in the console). The changeset export skips it; `import_console` with `apply` records it once beside the run (`executions/<run>/handoff.json`, shown by `procedure_state` as `handoff`) and writes nothing to the domaiNN's models. A run that is not completed is refused alone (`RUN_NOT_COMPLETED`), and a run already handed off differently refuses the whole import (`HANDOFF_CONFLICT`).

---

## 7. Compilation & Regeneration Protocol

Whenever a view file is created or updated:

1. **Via MCP Tool (Recommended)**:
   Call `nn-mcp.regenerate_console` with `{ domain: "<domainRoot>", open: true }`.
2. **Via CLI**:
   Run `node scripts/export-console.mjs <domainRoot> --domain`.
3. **Verify Integrity**:
   - Check stderr for size warnings. The default budget is **30 MB warn / 100 MB fail** for the final HTML (`CONSOLE_SIZE_BUDGET`, `console-views.mjs`); a domain may raise or lower it with `console_size_budget_warn` / `console_size_budget_fail` (bytes) in the `domaiNN_NN.md` frontmatter.
   - Ensure AST syntax verification passed (no ES module syntax).
   - Report the generated artifact path to the user.
