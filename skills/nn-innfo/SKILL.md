---
name: nn-innfo
version: "V_0-6-0"
last_updated: 2026-11-19
metadata:
  source_type: "original"
  mcp: "nn-mcp"
license: MIT
bundled_blueprints: []
description: |
  Domain skill for creating, editing, validating, scaffolding, or discussing iNNfo documents, bluepriNNts, and specifications. Includes a knowledge-document creation guide and architecture assistant. Recognizes legacy terms such as model, template, and workspace for routing; use canonical vocabulary in new user-facing copy. Triggers: innfo, iNNfo, info, /nn-innfo, model, modelo, template, plantilla, spec, wizard, *_NN.md.
  This includes but is not limited to:
  - Creating a new model step-by-step using apps (Business, Procedures, Organization, Metrics, Blank)
  - Creating or editing any file matching *_NN.md
  - Authoring or modifying business models, procedure models, or any model following an iNNfo app
  - Creating, editing, or modifying apps or specializations under docs/bluepriNNts/
  - Discussing the iNNfo specification, meta-templates, primitives, matrices, or naming conventions
  - Any conversation about how iNNfo works, how to use it, or how to structure iNNfo files
  - Executing procedures declared in a model
---

# iNNfo Skill

## 0. Activation Gate

1. **Activation Gate**: Execute the canonical activation gate defined in `nn-preflight` (session greeting + deterministic preflight integrity check). If already executed by `nn` in the current session, skip duplicate preflight execution.

<!-- generated:shared-rules (source: scripts/skill-shared-rules.md; run node scripts/build-skill-shared-rules.mjs) -->
### Shared Rules (generated — do not edit)

**System Governance & UX Protocol (MANDATORY)**

1. **Zero Unilateral Mutation (Consent First)**: NEVER move, rename, delete, or
   restructure user files without prior explicit confirmation.
2. **Recommended Option First**: In every decision menu, the computed default
   option carries the `(Recommended)` tag and is presented first (option `[a]`
   or `[1]`). When the choices are non-exclusive, also include the notice:
   *"You can select one option or a combination (e.g. A and B)"*.
3. **Conversations as Reference & Source (Zero Discard)**: Allocate the session
   transcript in `conversations/` silently at session start (`status: in_progress`)
   and auto-promote it at close (the user may opt out with `[none]`). All sessions
   are retained unconditionally.
4. **Optimistic Execution & Reversibility**: Proceed immediately on safe,
   standard, reversible actions (e.g. creating the standard directory layout,
   cognitivizing documents in place) without redundant blocking confirmations.
   Reserve explicit confirmation for destructive mutations only.

**Conversation Lifecycle & Closing UX**

1. **Silent reservation**: at session start, silently allocate
   `conversations/YYYY-MM-DD_HHmmss.md` with `status: in_progress`.
2. **Close triggers**: conclude the session on natural-language triggers such as
   `/close`, `cerrar`, `terminar sesión`, `listo por hoy`, or `done`.
3. **Zero Discard**: transcripts are retained unconditionally.
4. **Automatic title, no prompt**: on close, read the whole transcript and title
   it yourself in one pass, then apply that title immediately. Never present
   candidate titles and never ask which one to keep; the user is told the title
   only after it is applied (step 6). The announcement names the title and the
   `conversations/` file it was kept in, and is the only title message of the session:
   nothing about a title is said when the session starts or during it.
5. **Finalize**: rename the file to `conversations/YYYY-MM-DD_<slug>.md`, set the
   frontmatter `title` to the title you derived, `status: completed`, and
   `ended_at` to the ISO 8601 completion timestamp.
6. **Promote**: auto-promote the transcript to `sources/conversations/` (announce
   it; `[none]` opts out).

**Canonical Source Taxonomy & Citation Contract**

1. **Primary Source**: the immutable, original evidence files under
   `sources/import/` or kept in sync with an external origin through a `## NN Synchronization:` element (`nn-sources --sync`).
2. **Normalized / Secondary Source**: cognitivized in place — a co-located sidecar
   `<file>.<ext>_sidecar_NN.md` carries origin metadata (`source_file`, `sha256`,
   `size_bytes`, `source_format`, `normalized_at`); binary sources also carry the
   normalized Markdown body. Text-native files (`md`, `csv`, `json`) are cited
   directly; binaries are cited through their sidecar.
3. **Synthetic Source**: derived deliverables under `artifacts/`, cognitivized in
   place; their upstream is the `sources` they declare.
4. **User Input Source**: in-line interactive input (`source_file: "inline:..."`),
   exempt from physical disk file existence.

A unit's provenance is the `evidence` of the applied change that set it: a
domaiNN-relative `path@unit`, written in full (no implicit prefix), or a bracketed
list when one change cites several units. A `<unit>` is `@## Heading` (Markdown),
`@RowID&col` (CSV), or `@/items/0/name` (JSON Pointer, RFC 6901). No `src-NNN` IDs,
no line-number ranges, and never a `staging/` target.

**Unified Addressing and Storage**

1. **One grammar.** A kNNowledge unit is addressed `<hierarchical-id>[@<slug>[&<field>]]`,
   plus the unchanged `@concept:<slug>`, `@matrix:<slug>` and `@<matrix>&<row>&<col>`
   forms. A typed `reference` or `knowledge` field holds that address; a
   same-document reference is relative (`@slug`).
2. **Titles are display-only.** Never resolve or write a title as a target.
   `[[Name]]`, `[[Title :: Name]]`, a bare stem, a path and `doc.md@## Heading`
   are removed forms and are rejected (`ADDRESS_MALFORMED`,
   `MODEL_CITED_BY_PATH`, `NN_DOCUMENT_CITED_BY_HEADING`). Prose and index
   wikilinks are display text and stay untouched.
3. **Storage is declared per concept.** `compact` instances are elements of one
   document; `distributed` instances are one instance model each, at the
   declared `placement`. A folder alone never makes a concept distributed.
4. **One bluepriNNt version per bluepriNNt.** A domaiNN that pins a bluepriNNt at
   several versions fails `check_domain` with `BLUEPRINT_VERSION_SKEW`. Fix it
   with `nn-update`, whose unit is the whole bluepriNNt group: it repins and
   re-validates every member, or none.
5. **Instance lifecycle.** Create with `add_model` and an explicit `concept::`
   (container first); rename or move with `move_model`, retargeting every
   referrer in the same changeset; convert a compact element with
   `extract_instance`. Removing an instance model is NOT supported: no operation
   deletes one, and a hand-deleted file is reported as `MODEL_WITHOUT_FILE`.

**Informative Grace**

Safe, standard, reversible actions proceed without a blocking confirmation.
Announce the action in the user's active session language, then continue; the
user may interrupt. Example (English): *"Proceeding with the standard {action}.
If you'd prefer a different location or want to stop, tell me before I begin."*
<!-- /generated:shared-rules -->

---

## Activation Contract

### User-facing terminology

Use `kNNowledge` as an uncountable product term and “knowledge document” for a
concrete document. Use `bluepriNNt` for the schema that defines concepts and
fields, and `domaiNN` for the container. Recognize “model,” “template,” and
“workspace” when they appear in legacy requests or technical identifiers, but
prefer the canonical terms in menus and explanations. Keep API names, file paths,
and serialized values unchanged when they are compatibility-sensitive.

All interface copy and skill menus MUST be in English. Follow the [User Interface
Glossary](../../docs/documentation/content/ui-glossary.md) for definitions and
copy guidance.

Activates when the user invokes `/nn-innfo`, mentions domain keywords `innfo`, `iNNfo`, `model`, `template`, references files matching `*_NN.md`, or explicitly asks to:
- Create a new model step-by-step using apps (Business, Procedures, Organization, Metrics, Blank).
- Create or edit any file matching `*_NN.md`.
- Author or modify business models, procedure models, or any model following an iNNfo app.
- Create, edit, or modify apps or specializations under `docs/bluepriNNts/`.
- Discuss the iNNfo specification, meta-templates, primitives, matrices, or naming conventions.
- Execute procedures declared in a model.

This skill guides LLMs and agents in authoring, creating from scratch (wizard), editing, auditing, and validating **iNNfo-compliant files** (Meta-template specification with unified `NN` syntax: `# NN`, `## NN`, and `key:: value`).

**Resolution, validation, and mutation are delegated to the `nn-mcp` server** — a deterministic engine wrapping `@cognnitive/nn-core`. The agent does NOT hand-resolve spec chains, hand-validate models, or guess syntax when the MCP is available. See §1 (MCP Operating Model) and §7 (Delegation Contract).

> 🛡️ **Single Source of Truth & Zero Workspace Pollution**:
> 1. The `iNNfo` repository is the **Single Source of Truth** for all apps and specs. Do NOT duplicate app files across repositories.
> 2. When resolving apps/specs without MCP: if a git fallback clone is required, the agent MUST clone into the system temporary directory (`$env:TEMP/innfo_tmp` or `~/.agents/tmp/`), read the required file, and **immediately delete the temporary folder**. The agent MUST NEVER clone git repositories or leave checkouts inside the user's workspace directory.
> 3. **Windows Network Resilience**: In Windows environments, do NOT execute bare `curl` in PowerShell (which aliases to `Invoke-WebRequest` and fails SSL handshakes). Use `curl.exe` explicitly, Node.js native fetch (`node -e "fetch(...)"`), or git archive.
> 4. **Web GUI & Preview Integration**: When asked to preview a model or element in Web GUI environments, prefer generating structured Markdown cards that point to the domaiNN console (see section 12) or inline SVG diagrams instead of un-sanitizable `<iframe>` tags.

---

## 3-Tier Progressive Disclosure Protocol for Skills

To minimize token usage and unnecessary file I/O operations across large workspaces, all agent interactions MUST adhere to the 3-Tier Progressive Disclosure Protocol:

- **Tier 1 (Root Discovery)**:
  Read `domaiNN_NN.md` (or query `nn-core` DAG topology) to discover workspace dimensions, directory conventions, and top-level catalog references (`models`, `sources`, `procedures`, `artifacts`).
- **Tier 2 (Catalog Query)**:
  Read `sources_NN.md`, `procedures_NN.md`, or `artifacts_NN.md` to scan `summary`, `format`, `status`, `category`, and `tags` of all registered entities with zero additional file I/O. Make routing, indexing, and citation decisions based entirely on these indexed catalog summaries.
- **Tier 3 (Targeted Inspection)**:
  Read specific leaf models (`source_knowledge`, `procedure_model`, `artifact_knowledge`) on-demand ONLY when deep element editing, section-level inspection, or granular verification is required.

---

## 3. Entry Menu & Conversational Model Creation Wizard

### 3a. Intent-First Execution & Entry Menu

#### 1. Intent-First Execution (MANDATORY)
If the user's message already expresses an explicit, actionable intent (e.g. "run preflight", "check for new sources", "validate the model", "scaffold business model", "show uncited sources", "fix matrix error"):
- **EXECUTE IMMEDIATELY**: Process the requested workflow directly without rendering the root options menu (`[a]`, `[b]`, `[c]`, `[d]`, `[x]`, `[w]`, `[y]`).
- **Contextual Follow-up**: Upon completing the requested sub-task, summarize the findings and ask a focused, single follow-up question relevant to the result (e.g. *"I detected 3 uncited sources. Would you like to map them to model elements now?"*).
- **Menu Suppression**: DO NOT regurgitate the global entry menu after targeted actions unless the user explicitly asks for the menu, options, or help.

#### 2. Entry Menu (Undecided / Open-Ended Invocations)
When the user invokes the skill without an explicit intent (e.g., bare `/nn-innfo`, "hola", "qué podés hacer?", or open-ended browsing), present the entry menu:

- **[a] (Recommended)** Create a knowledge document (guided setup)
- **[b]** Edit or extend a knowledge document
- **[c]** Audit and validate a knowledge document
- **[d]** Export / update console artifacts (domaiNN console)
- **[x]** Run a procedure — delegate selection and execution to the canonical Procedure Run Protocol (§16-bis), which discovers procedures from `## NN Procedure:` sections, bluepriNNt frontmatter, and the domaiNN root `procedures/` folder
- **[w]** View & consult documentation — browse iNNfo specs, primitives, and guides
- **[y]** Cancel / help

*Notice: You can select one option or a combination (e.g. A and B).*

### 0a-bis. Active Model Context & Selection Gate (MANDATORY for [b], [c], [d], [x])

Before executing options **[b]**, **[c]**, **[d]**, or **[x]**, the agent MUST ensure there is an active model in context (`active_model_path`).

1. **Verify Session Context:** Check if a model is currently being edited/active in the session.
2. **Dynamic Discovery:** If no model is active, call `nn-mcp_list_knowledge` to scan the workspace:
   - **If 0 models found:** Inform the user that no models exist in `kNNowledge/` and suggest creating one (redirecting to option **[a]**).
   - **If 1 model found (Auto-Bind with Informative Grace):** Bind it automatically as the active model (`active_model_path`) without asking. Announce it in the user's active session language — e.g. (English) *"Binding `kNNowledge/{ModelName}_NN.md` (the only model detected in the workspace). Proceeding with this model; tell me if you want to use another or create a new one before I start."* Proceed immediately.
   - **If multiple models found:** Present a numbered list of all models found and ask the user to select one: *"Multiple models detected. Please select which one you want to work with:"*. Set the selected file as `active_model_path` and proceed.
3. **Session Persistence:** Once a model is selected or created, save its path in context. Subsequent actions (validation, edits, audits, console exports) MUST default to this active model. To switch models, the user can explicitly ask to "switch model" or select the change option in the quick actions menu.

### 0a-ter. Step 0 Schema Integrity Gate (MANDATORY before downstream repairs)

Before attempting to diagnose or repair child reference warnings, matrix mismatches, or element field inconsistencies in a Level 3 model, the agent MUST verify that the model's `parent_spec` resolves cleanly to a valid Level 2 template.

1. **Gate Verification**: Inspect the output of `nn-mcp_validate_knowledge` (or `nn-mcp_get_blueprint`) for `PARENT_RESOLUTION_FAILED` or `CRITICAL_BLOCKER` diagnostics.
2. **Fail-Fast Policy**: If `parent_spec` cannot be resolved:
   - **HALT**: The agent MUST halt all downstream field, matrix, or reference remediation immediately.
   - **NO MUTATION**: The agent MUST NOT attempt to edit child elements or add missing fields while the parent schema is unreachable.
   - **Report to User**: Report the unresolved parent template to the user, displaying the searched paths `(searched: ...)` and offering concrete remediation options:
     - `BLUEPRINT_NOT_HYDRATED`: the domaiNN does not carry the bluepriNNt. Hydrate it with `nn-mcp_hydrate_blueprint` (the error names the call); a domaiNN never resolves from the global store, the network or a built-in registry.
     - Otherwise correct `parent_spec` to a bluepriNNt the domaiNN carries under `specs/`.
     - Check the MCP root: `INNFO_DOMAIN_DIR`, else the nearest domaiNN root above the server's cwd, else the cwd.
3. **Execution Condition**: Only after the schema resolution gate passes (`parent_spec` successfully resolved) SHALL the agent proceed to Phase 3/4 content, matrix, and reference remediation.

---

### 0b. Proactive Discovery (Option A)

If the user wants to create a model but is unsure which app fits best:

1. Ask 2-3 brief diagnostic questions:
   - Is the goal to structure a business model / value proposition, a step-by-step operational process, an organizational / team structure, or a quantified metrics / projections model?
   - Do you have source documents in `sources/import/` (cognitivized, so they carry sidecars) to extract information from, or are we starting from scratch?
2. Recommend the optimal app with a 1-sentence technical justification and mark option `[a]` with `(Recommended)`.

---

### 0c. Model Creation Wizard: Phase A (App) + Phase B (Model)

When the user asks to "create a new model", "start a model from scratch", or selects option [a]:

Creating **any** model — with a canonical app, custom app, or without an app — always follows two separate phases. First, the **App (Level 2)** is designed and approved (Phase A), then the **Model (Level 3)** is designed and approved (Phase B). No file is written until the user confirms the plan for the corresponding phase.

#### Phase A — App Design (Level 2)

**A0. Domain Language Auto-Alignment (MANDATORY):**
If the user's conversational prompt is in language $L$ (e.g. Spanish) or the primary sources to be ingested are in language $L$, the proposed Concepts, Field names, and Matrix titles MUST be authored in language $L$ by default. Never propose an English schema to a non-English domain without explicit prior confirmation.

**A1. Base Selection:**
- **[a] (Recommended)** Business Model 🏢
- **[b]** Procedures Model 📋
- **[c]** Organization Model 👥
- **[d]** Metrics Model 📊
- **[e]** Blank / 100% custom design from scratch
- **[x]** Cancel
*(Notice: You can select one option or a combination (e.g. A and B))*.

**A2a. If a canonical app was selected ([a]/[b]/[c]/[d]) (Optimistic Execution with Informative Grace):**
Resolve the app with `nn-mcp_get_blueprint` and display an informative summary of the Concepts, Fields, and Matrices it already defines. Then discover its procedures with `nn-mcp_list_blueprint_procedures`: if the app declares an explicit empty procedures block, announce it — *"This app declares no executable procedures yet."* — instead of silently presenting an app with nothing executable. The listing also returns shadowed procedures (an `id` clash lost to a nearer definition): present only the entries whose `status` is `selected`.

**Do NOT block on an intermediate customization menu.** By default, canonical apps are used as-is. Announce with Informative Grace in the user's active session language — e.g. (English): *"Using the standard {App} blueprint. Proceeding with the model's element design; tell me before I start if you'd prefer to customize the blueprint or create a specialization."*
Proceed directly to **Phase B (Model Design)**. Only branch to customization if the user explicitly asks to customize or interrupts.

**A2b. If [e] Blank was selected, or the user confirmed customization in A2a [b]:**
Design from scratch, in this order, consulting `nn-mcp_get_spec` for the exact grammar of each primitive (never invent it):

1. **Concepts**: which Concepts the app will have (the root categories of the model) — apply the **Entity-vs-Field Heuristic** (below) before turning a 1:1 relation into a Concept.
2. **Fields per Concept**, with their `type::` — apply the **Type Heuristic** (below) before assigning `string` to any field.
3. **Matrices**: which relationships between Concepts warrant a matrix — apply the **Matrix Heuristic** (below). Each Matrix Definition can declare `values::` (set of allowed cell values), `widget::` (`boolean` | `cycle` | `scale` | `set` | `text`), and `widget_config::` (JSON object: `scale`→`{min,max,step}`, `cycle`→`{order}`, `set`→`{max_selections}`, `text`→`{max_length}`). `widget:: scale` without `min`/`max` in `widget_config` is a validation ERROR.
4. **`includes` (additive composition, optional)**: if the app should reuse Concepts/Fields/Matrices from other *peer* apps, declare them in frontmatter as `includes:` with entries `{ name, url }`. This is horizontal composition (app ∪ app), additive: NOTHING is overridden or deleted, and a name collision between two sources is an ERROR. This is a different axis from `parent_spec` (vertical chain to L1). See §9.

##### Entity-vs-Field Heuristic (Concept vs. Field)

Before creating a Concept for something another Concept relates to, ask: **does this thing need an identity of its own?**
- 1:1 relation with no independent lifecycle → a field on the owning Concept (or the Element body, for prose), never a Concept.
- A repeating many-side, or cross-attributes on the relation → matrix.
- Create a Concept only when the related thing needs its own identity: its own fields, its own crossings, or a referenceable / approvable state of its own.
- Never create an entity to hold history: every Level-3 mutation is a sealed changeset that records `from::` and `to::` (`update_element_text` for the Element body), so the change log already carries the field history (§4). An entity is justified only when one *specific version* must be citable, crossable or approvable as an object of its own.

##### Type Heuristic (String vs. Reference)

Before assigning `type:: string` to a field, ask: **does the value of this field identify or point to another Element or Concept in the model (existing or to be created)?**
- If yes → `type:: reference`, never `string`.
- Red flag in field name: `owner::`, `client::`, `lead::`, `category::`, `location::`, `vendor::`, `assigned_to::`, and similar — names that point to an entity, rather than describing an inherent attribute of the Element itself.
- If the referenced entity is not yet a modeled Concept/Element, do not hide it as `string`: propose creating the corresponding Concept/Element before typing the field.

##### Matrix Heuristic (Matrix vs. Reference)

- 1:N relationship with no cross-attributes → a `reference` field suffices.
- N:M relationship (both sides repeat) → matrix.
- Any relationship where each cross-point needs its own state/type/attribute (e.g. `X` / `-` / `primary`) → matrix, typically with `values::`.
- Quick test: if you can count the same Element more than once on each side of the relationship, it is a strong signal for a matrix.

**A3. Consolidated App Plan (mandatory gate):**
Before writing the app file, present EVERYTHING together in a single block — Concepts, Fields with types, Matrices — and ask if anything needs adjustment:

```markdown
📋 Proposed App Plan:
- Concepts: Stakeholders, Segments, Offerings
- Fields:
  - Stakeholders: name (string), owner (reference), budget (string)
  - Offerings: name (string), category (reference), price (string)
- Matrices: Stakeholders × Offerings (N:M, values: interested/buyer/dismissed)

Confirm this design, or would you like to adjust anything before creating the app?
- [a] (Recommended) Confirm and create app
- [b] Adjust Concepts/Fields/Matrices
- [x] Cancel
```

Only upon confirming [a] is the app file written: `<Template>_spec_NN.md` if completely new, or `<Model>_<Template>_spec_NN.md` if specializing an existing base (see §9). The version lives in the `spec_version` frontmatter key, not in the file name.

---

#### Phase B — Model Design (Level 3)

Once the Phase A app is approved (or confirmed as-is):

**Never present "overwrite vs. versioned entity" as a user choice.** Writing a field is already a recorded, reversible change: a sealed changeset carries `from::` and `to::` (§4), so overwriting loses no history and is no reason to add a Concept.

**B1. Elements and Crossings Plan (mandatory gate):**
Present what Elements will be created for each Concept, and what matrix crossings will be populated, BEFORE writing content:

```markdown
📋 Proposed Model Plan:
- Stakeholders: Enterprise Customer, Pilot Customer
- Offerings: Basic Plan, Premium Plan
- Matrix Stakeholders × Offerings: Enterprise Customer↔Premium Plan (buyer), Pilot Customer↔Basic Plan (interested)

Confirm this structure, or would you like to adjust any Element or crossing?
- [a] (Recommended) Confirm and continue
- [b] Adjust Elements or crossings
- [x] Cancel
```

**B2. Co-creation Mode (Incremental vs Batch)**:
With structure approved, offer the drafting mode:
- **[a] (Recommended) Step-by-Step Co-creation:** We interact concept by concept, Element by Element.
- **[b] Full Generation:** The agent drafts the complete draft in a single file for subsequent audit, following the plan approved in B1.

**B3. Model Naming & Scaffolding**:
Prompt for `{ModelName}` and create `{ModelName}_{Template}_NN.md` (the stem ends with the bluepriNNt name; the version lives in the `knowledge_version` frontmatter key, not in the file name) with workspace structure (`kNNowledge/`, `sources/import/`, `procedures/`, `artifacts/`, `index.md`). When creating a new workspace, emit `workspace_id: "<folder-slug>"` in the entrypoint's frontmatter (a stable slug derived from the workspace folder name, so the workspace keeps a correlatable identity across renames/moves). This field is optional and unvalidated — omit it for existing workspaces rather than retrofitting one.

**B4. Validation & Visual Checklist**:
Validate via `nn-mcp_validate_knowledge` and output the Visual Expectation Checklist (§12).

---

### 0d. Documentation Consultation (Option W)

When the user selects option `[w]` (View & consult documentation):
1. Present available iNNfo documentation categories and guides:
   - **Level 1 Core Specification**: the iNNfo specification, fetched with `nn-mcp_get_spec` (Primitives: Concepts, Fields, Matrices).
   - **Level 2 Canonical Templates**: Business, Procedures, Organization, Metrics, Projects, Innovation, Analysis, Documentation.
   - **Syntactic & Structural Rules**: Heading conventions (`# NN`, `## NN`), typing heuristics, reference-field address syntax (`@<slug>`, `<hierarchical-id>@<slug>`), prose WikiLink display text (`[[...]]`), and evidence grammar (`evidence:: <path>@<unit>`).
   - **Artifact & Console Architecture**: Console shell, slot payloads, and interactive console runtimes.
2. **Read-only consultation**: This workflow is purely informational and performs **zero workspace filesystem mutations**.

---

## Greeting Protocol (MANDATORY)

When this skill is activated, the agent MUST print exactly:

```
🔧 You're using skill: nn-innfo (🧠)
```

as its very first output — before any questions, analysis, or tool calls. Session-scoped: only once per conversation. After the greeting, proceed with the capabilities relevant to the current request.

---

## Core Concepts & Single Source of Truth

> [!NOTE]
> **The MCP server (`nn-mcp`) and the canonical specifications are the ONLY source of truth (SSOT) for syntax and data types.** The agent does NOT reproduce grammar rules from memory; it queries them dynamically via MCP (`nn-mcp_get_spec` / `nn-mcp_get_blueprint`).

### iNNfo Level Summary

| Level | Role | Canonical Term | Syntax & Structure |
|---|---|---|---|
| **0** | Meta-specification | `defiNNition` | Defines the meta-rules for specifications. |
| **1** | Concrete Specification | `iNNfo` / `meta-bluepriNNt` | Level 1 meta-template. Defines the 3 root primitives (`Concept Definition`, `Field Definition`, `Matrix Definition`). |
| **2** | Domain Schema | `bluepriNNt` | An iNNfo document with lightweight frontmatter (`level: 2`). The body instantiates the 3 root primitives as Markdown elements. **FORBIDDEN to put `concepts: []` or `fields: []` in the YAML frontmatter.** |
| **3** | Domain Data Model | `kNNowledge` | Instantiates the concepts and fields defined by its parent bluepriNNt (`parent_spec`). |

---

## 1. MCP Operating Model

The `nn-mcp` server exposes a deterministic tool set built on `@cognnitive/nn-core`.

<!-- generated:mcp-tools (source: nn-mcp TOOL_REGISTRY; run node scripts/generate-docs-facts.mjs) -->
**33** tools

| Tool | Description |
|------|-------------|
| `list_knowledge` | Scan the knowledge directory and list every iNNfo knowledge document with its id, path, version, blueprint and storage. Pass `collection` to list one concept's members instead (it spans distributed instances and compact copies; each item then carries its placement finding, if any). The result always states the resolved `root`; when that root holds no domaiNN_NN.md or no model document the call returns ok=false with code NO_DOMAIN_ROOT or NO_MODELS instead of a bare empty list, so an empty answer never silently reads as 'the model does not exist' |
| `read_knowledge` | Parse and return an iNNfo knowledge document's full structure by its id. For surgical work prefer bounded slices: pass concept (+ element) with max_lines (default 150); slices over the cap truncate with truncated=true unless override_reason records a manual override |
| `get_spec` | Resolve the iNNfo specification (level-1) from an explicit url or from a loaded knowledge document. Provide either url or knowledge_id — the URL is never taken from an internal constant |
| `get_blueprint` | Resolve an iNNfo blueprint (level-2) from an explicit url or from a loaded knowledge document. Provide either url or knowledge_id — blueprint names/URLs are never hardcoded |
| `validate_knowledge` | Validate an iNNfo knowledge document against its blueprint. Provide id (file on disk) or content (raw text). The blueprint is resolved from the knowledge parent_spec.url, or from an optional blueprint_url |
| `apply_change` | Apply an intent-level change or changeset to knowledge documents and re-validate. Supports two-phase execution (validate, then persist atomically) from changes/ documents or bare intent operations. Every operation that mutates a Level-3 kNNowledge model (including freeze_slugs and bump_version) is synthesized into a sealed, recorded changeset; only generate_index and the Level-2 bluepriNNt authoring operations (add_concept, add_field, bump_version on a bluepriNNt) write directly. After an applied or partially applied changeset the domain console is regenerated (pass open: true to also open it in a browser tab). The result carries console (the regeneration outcome) and next_steps: you MUST relay next_steps.notice to the user. |
| `regenerate_console` | Regenerate the domain console (or one model-scoped console); pass open: true to also open it in a browser tab. Idempotent: an up-to-date console is reported as unchanged. Also the retry path after an apply whose console regeneration failed. The result carries console and next_steps: you MUST relay next_steps.notice to the user. console.origin names the copy of the domaiNN the console on disk was exported from (root, worktree primary or linked, branch, head, dirty); an unchanged console reports the stamp it already holds. |
| `propose_changeset` | Write a sealed changeset with status proposed under changes/ from a structured list of operations, then regenerate the domain console so the user can review it (pass open: true to also open it in a browser tab). It never applies the changeset. You derive the operations (update_field, set_fields, add_element, remove_element, rename_element, rename_concept, update_matrix_cell, update_concept_text, update_concept_field, remove_matrix, add_matrix, comment, add_model, move_model, move_source, remove_model, extract_instance, freeze_slugs, bump_version, update_element_text, produce_artifact, repin_blueprint, rename_field, set_field_default, close_model, accept_warnings); each one is specified by the changes bluepriNNt, which is the source of truth for its arguments and preconditions. The tool does not interpret conversations. Validation runs before any write: an unknown model, an add_model on an existing model, or an operation missing required keys returns errors and writes nothing. An add_model of a bluepriNNt that declares a distributed concept must name it with concept (the model is then the instance of that concept alone); without it the change is refused with MIXED_INSTANCE_MODEL or DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL rather than writing a model that mixes distributed concepts. The result carries changeset, console and next_steps: you MUST relay next_steps.notice to the user. When the user replies OK, call apply_change with next_steps.approve.changeset. |
| `init_domain` | Create an empty, conformant domaiNN container in a new directory: the canonical folders (kNNowledge/, sources/import/, sources/conversations/, conversations/, artifacts/, procedures/, staging/, changes/), a .gitattributes with * -text and a domaiNN_NN.md manifest listing no models. It hydrates the core bluepriNNts (domaiNN, changes, sources, sidecar, artifacts, procedures, runs, blank) from the global store into specs/bluepriNNts/, each with a domaiNN lock entry, so the domain resolves with no global store and no network. If one is not installed it refuses with BLUEPRINT_NOT_INSTALLED before writing anything and names the skills-manager.js install command. Refuses a directory that exists and is not empty. It is not a changeset; add models afterwards with an add_model changeset (propose_changeset) applied by apply_change. Migration recipe: init_domain for a NEW domain, import the old domain as a source (migrate-domain.js --import-as-source), derive add_model/add_element changes whose evidence cites it, propose_changeset, review, apply_change. |
| `validate_knowledge_url` | Validate an iNNfo knowledge document fetched from a URL without writing to disk. Accepts a knowledge URL and optional blueprint_url. Returns validation results. Only http and https are fetched; a link-local or metadata host (URL_HOST_REFUSED), another scheme (URL_SCHEME_REFUSED), more than three redirects (URL_REDIRECTS) or a body over 5 MB (URL_TOO_LARGE) is reported as an error with that code, and the fetch times out after 15 s. |
| `validate_blueprint` | Validate a Level 2 blueprint against its Level 1 parent spec with frontmatter level-2 auto-detection and parent resolution failure diagnostics |
| `list_blueprints` | List all available Level 2 spec blueprints across local domain, global environment, and installed skills. The result always states the resolved `root`; when the listing is empty and that root holds no domaiNN_NN.md the call returns ok=false with code NO_DOMAIN_ROOT instead of a bare empty list, so an empty answer never silently reads as "there is no such blueprint" |
| `hydrate_blueprint` | Copy a Level 2 blueprint package already installed by the skills-manager (global or skill store) into the flat domaiNN folder specs/bluepriNNts/<name>/ (spec_NN.md at its top) and record it in the domaiNN lock specs/bluepriNNts/.blueprint-lock.json (version, tag, commit or archive digest, distribution URL, source, per-file digests). It also writes under specs/ the meta-spec chain the blueprint pins (iNNfo_V_x, defiNNition) that the domaiNN does not carry yet, keeping any it already carries; a pinned meta-spec this installation does not ship returns ANCESTOR_NOT_AVAILABLE and writes nothing. Hydrating the version already carried changes nothing; a newer installed version replaces the folder and the lock entry, unless the copy differs from its recorded digests (BLUEPRINT_LOCALLY_MODIFIED, listing the changed files). A folder with no lock entry is owned and returns NOT_INSTALLED_COPY. Never downloads: an uninstalled blueprint returns BLUEPRINT_NOT_INSTALLED with the exact skills-manager install command. A blueprint_name that is not one plain name (a path segment, `.` or `..`) or a target_dir outside the domain root returns UNSAFE_PATH and writes nothing. |
| `sync_domain_manifest` | Reconcile the domain manifest against the documents the domain is made of. The ## NN kNNowledge section (legacy ## NN Models) is an inventory: additively appends new entries, archives entries whose file disappeared, and reactivates tool-owned entries whose file returned. The # NN Sources, # NN Procedures and # NN Artifacts sections are single pointers: appends a tool-owned path:: entry for a discovered catalog document, never adds a status:: field, never creates a section the manifest does not declare, and reports a pointer whose catalog document is missing as missing-target without editing it. Never touches hand-authored entries lacking the <!-- nn:auto --> ownership marker. Defaults to a dry run. |
| `check_domain` | Run one consolidated domain integrity pass over every Level-3 knowledge document: validate each against its blueprint and traceability, resolve each model blueprint package from the domaiNN only (a missing one is reported, never downloaded or written), report hydration state (hydration: BLUEPRINT_NOT_HYDRATED errors for blueprints models use that the domaiNN does not carry; BLUEPRINT_UPDATE_AVAILABLE information when the global store holds a newer version of a hydrated blueprint), classify each pinned blueprint version against the published catalog, check provenance (evidence warnings, drift between the applied changes and the files, and ARTIFACT_WITHOUT_RECORD; read-only), and return one report with a per-knowledge status and a domain aggregate. Non-blocking and informational - validation failures never fail the tool. |
| `query_units` | Run a read-only content query over one workspace file and return matching knowledge-unit URIs: "path?filter=value[&filter...][&projection]". Filters use exact match (trimmed, case-insensitive); a trailing bare segment projects one column/field over the matches. Capped at 100 results with truncated=true. Pass max_values_chars to cap projected value characters for slice-only surgical reads. Never writes files. |
| `cognitivize` | Create or refresh the sidecar (`<file>_sidecar_NN.md`) of one raw file in place, so it can be cited. Markdown, CSV, and JSON files are handled directly; binary formats (PDF, DOCX, XLSX, images) are converted when the environment has converter adapters available. Paths outside the workspace, sidecars, and NN documents are rejected. |
| `read_lineage` | Read-only computed lineage view of the domain: {sources, models, artifacts, changes, edges, diagnostics}. Inventory comes from the filesystem; edges come from the applied changes (evidence: cited file -> model/artifact, target: unit -> owner, produced: artifact -> changeset). `scope` selects live evidence (the last applied change of each unit, default) or all-time evidence; `focus` narrows every section to refs containing it. A non-regenerable artifact with no produce_artifact change is ARTIFACT_WITHOUT_RECORD. Paginated: without `section` it returns `totals` for every section, the first page of each (`limit`, default 25) and `next_cursor` per section (null when that page holds the rest). To read more, call again with `section` and the `next_cursor` of that section as `cursor` (`limit` default 200, max 1000) until `next_cursor` is null. A page also stops early at a byte budget, so it can hold fewer than `limit` items. Order is deterministic, so cursors are stable while the domain is unchanged. Never writes files. |
| `resolve_sources` | Read-only: resolve an element's citation-typed field(s) to their underlying file, anchor, and content. Returns one entry per citation reference: {path, anchor, exists, field, origin, author?, excerpt?, sha256?, version?, error?}. `origin` classifies who produced the cited content ("agent" \| "human" \| "document"), resolved from the `author::` of the `## NN Change:` block the citation anchors to. Omit fieldName to resolve across every citation-typed field on the element (name-based sources/source plus any schema-declared type:: citation field). Never writes files. |
| `list_blueprint_procedures` | List all procedures defined in a blueprint and its transitively included blueprints up to depth 10. A procedure that loses a name clash is returned with status shadowed (shadowed_by names the winner), never dropped. With path (a document or scope directory) the listing is scope-aware: the procedures visible from that scope, selected and shadowed (model > nearest scope > ... > root procedures/ > the bluepriNNt package), each with its source, slots, fork record and warnings; a path outside any domaiNN returns NO_DOMAIN_ROOT with the directories searched. The scoped listing is bound to the server domain root: path cannot be combined with domain (INVALID_ARGUMENT), and path must be a non-empty string. |
| `list_blueprint_skills` | List all agent skills defined in a blueprint and its transitively included blueprints up to depth 10. Skills shipped inside a package under skills/<name>/SKILL.md are returned with embedded: true and a resolved absolute path. |
| `resolve_effective` | Read-only: the effective value of a key at a document (or at one scope element of it), folded over the scope chain with a merge strategy, plus the trace that explains it. Strategies: override (nearest declaration wins), union (named entries accumulate, nearer shadows farther) and none (only the target node supplies the value; ancestors and the bluepriNNt floor are reported under notInherited, never inherited). The floor is the single document under the defaults/ folder of the bluepriNNt package named by the innermost scope document. Returns {present, value, winner, trace}, or a structured error (NO_DOMAIN_ROOT, PATH_OUTSIDE_SCOPE, UNSUPPORTED_STRATEGY, UNKNOWN_ELEMENT, ...). Never writes files. |
| `explain` | Read-only: why a key resolves the way it does at a document (or at one scope element of it). Takes the same inputs as resolve_effective and returns the same trace, plus the chain of scopes it was computed over (node ids and kinds, outermost first) and the floor supplier. Never writes files. |
| `procedure_start` | Start a run of a procedure. Resolves the procedure with the list_blueprint_procedures precedence (an id visible from path, or a domain-relative *_procedures_NN.md path), applies slot defaults to params and refuses a missing required slot (MISSING_REQUIRED_SLOT) or an unknown procedure (PROCEDURE_NOT_FOUND), and refuses a procedure that declares no steps (PROCEDURE_NOT_IMPLEMENTED). A run always walks a whole procedure document. Creates the run as a runs instance model (runs/<run>/) with its header (procedure, def_rev pinned to the procedure knowledge_version, params) and its started event, in ONE changeset applied through apply_change. Other codes: RUN_EXISTS, RUNS_NOT_INSTALLED (the domaiNN does not carry specs/bluepriNNts/runs/spec_NN.md; install it with hydrate_blueprint blueprint_name=runs), LEGACY_EXECUTIONS_DOMAIN, LEGACY_WORK_STEP, INVALID_ARGUMENT, APPLY_FAILED. Returns the run id and its folded state. The result carries banner (one line: ▶ <Procedure title> · run <run-id> · step <n>/<total> <Step name> · <status>, with the step part dropped once the run is closed) and console_url (a file:// link that opens the run at its current step in the domain console). While a run is active, show banner and console_url at the top of EVERY reply to the person, verbatim. procedure_start and procedure_record do not wait for the domain console: they ask a background worker to regenerate it after the write (bursts of calls coalesce into one regeneration) and return at once with console_regenerating: true, so console_url may open the previous state for a few seconds, or minutes on a domaiNN with large sources. procedure_state reports console_fresh (true once the console on disk covers the run's current seq); until then, tell the person the console is refreshing and to reload it. When the regeneration cannot start or fails, the result or the next procedure_state carries console_warning and the write still stands (call regenerate_console to retry). |
| `procedure_state` | Read-only: the state of a procedure run, folded from its recorded events (nothing is stored). Returns the run header, the RunState (status, current step, path, steps, artifacts, stale, drift, crashed, canComplete), the graph diagnostics, what the current step needs (executor, decision question and command with slots substituted, input and output artifacts), the allowed next transitions with their guards, and the procedure_record actions allowed now. state.attempts lists every attempt of every step, oldest first, rebuilt from the change log of the run model: its number, the input revisions it consumed, its failure and its actor (procedure_record responses leave it empty). When a person chose what to do with a completed run (import_console records it), "handoff" carries the choice, who recorded it and when. The actions are exactly the ones procedure_record accepts: a drifted run advertises only rebase, input, pause or resume, cancel and finish, because drift refuses step and artifact facts until rebase. An active engine step is reported as crashed when its holder pid on this host is gone or outlived the longest step timeout, or, for another host, when claimed_at + timeout_ms + grace has passed. Never writes files. Codes: RUN_NOT_FOUND, PROCEDURE_NOT_FOUND, INVALID_ARGUMENT. The result carries banner (one line: ▶ <Procedure title> · run <run-id> · step <n>/<total> <Step name> · <status>, with the step part dropped once the run is closed) and console_url (a file:// link that opens the run at its current step in the domain console). While a run is active, show banner and console_url at the top of EVERY reply to the person, verbatim. procedure_start and procedure_record do not wait for the domain console: they ask a background worker to regenerate it after the write (bursts of calls coalesce into one regeneration) and return at once with console_regenerating: true, so console_url may open the previous state for a few seconds, or minutes on a domaiNN with large sources. procedure_state reports console_fresh (true once the console on disk covers the run's current seq); until then, tell the person the console is refreshing and to reload it. When the regeneration cannot start or fails, the result or the next procedure_state carries console_warning and the write still stands (call regenerate_console to retry). |
| `procedure_record` | Record one fact of a procedure run as ONE changeset applied through apply_change (author_kind agent; engine for action run). Actions: start (step_started, attempt and frozen input revs computed), wait (value; only from a started step), complete (outcome; next is taken when one transition holds, else AMBIGUOUS_TRANSITION with the allowed transitions; a current step that is pending, failed or reopened is claimed first, with the same checks and claim facts as start, in the same changeset), fail (value), artifact (fact produced\|validated\|rejected, field = artifact slug, value, rev; only from a step that already started), input (field, value, rev), pause, resume, rebase (accept the current definition revision), cancel, finish (outcome completed, only when the walk can complete, or failed), and run (execute the engine step command with slots substituted, verify its file: artifacts by sha256, record the exit code). Every changeset guards the run header seq, so two callers that fold the same state cannot both apply: the second is refused with RUN_BUSY (also returned while another apply holds the domain write lock) and writes nothing. action=run claims the step before it spawns the command, so concurrent runs spawn it once; the claim names this server until the child exists, then the child pid. A Step Request a person recorded in the console (see procedure_pending) is consumed by giving its id as request instead of an action: the request names the action, step, outcome or value, and the same changeset that records the action marks it done. A complete request may carry requested_outputs, the same map as the outputs argument; outputs given together with a request are refused (INVALID_ARGUMENT), since the deliverable of a request is the one the person attached. A request made at an older base_seq whose step moved since is marked stale, and one the planner refuses is marked rejected with the reason; both marks are their own changeset and record nothing else. A complete may carry outputs, the private deliverables of the step: { "<artifact slug>": { "name"?: string, "text": string } }, as an object or its JSON text. Every slug must be a file output of the step being completed and every text a string of at most 256 KiB of UTF-8 (a binary output, base64 with binary: true, 1 MiB; INNFO_MAX_OUTPUT_BYTES and INNFO_MAX_BINARY_OUTPUT_BYTES in the server environment raise them), else INVALID_OUTPUT, whose detail tells the person how to go on, checked before anything is written. Each text is written to runs/<run>/outputs/<slug>/<name> (name reduced to a basename of A-Z a-z 0-9 . _ -, default <slug>.md) right before the commit and removed if it does not apply, and the same atomic changeset records the artifact validated with that path as value, its sha256 as rev and the step, so the MISSING_OUTPUT gate counts it. Nothing is written outside runs/<run>/ and changes/. Compact form (recommended): a run needs no separate start, artifact or finish call. complete claims a step that was not started; complete may carry artifacts, an array of { fact, field, value?, rev?, step? } planned exactly as action artifact (UNKNOWN_ARTIFACT, INVALID_ARGUMENT, STEP_NOT_STARTED and the rest refuse the whole call) and recorded before the completion so MISSING_OUTPUT sees them; and the last complete may carry finish (true or completed, or failed), which closes the run in the same changeset and refuses the whole call with CANNOT_COMPLETE or MISSING_OUTPUT when that completion does not leave the run closable. artifacts and finish travel only with a direct complete (INVALID_ARGUMENT with any other action or a request). A review run is then procedure_start, complete(draft, artifacts), complete(review, outcome), complete(publish, finish): four changesets. The separate start, artifact and finish calls keep working unchanged. A terminal event and close_model go in the same changeset. Refusals write nothing: INVALID_ACTION, INVALID_ARGUMENT, RUN_NOT_FOUND, REQUEST_NOT_FOUND, REQUEST_NOT_PENDING, REQUEST_STALE, RUN_BUSY, RUN_CLOSED, RUN_DRIFTED, RUN_PAUSED, NOT_PAUSED, NOT_DRIFTED, UNKNOWN_STEP, STEP_NOT_CURRENT, STEP_NOT_STARTED, STEP_ALREADY_STARTED, UNKNOWN_ARTIFACT, INVALID_TRANSITION, AMBIGUOUS_TRANSITION, CANNOT_COMPLETE, MISSING_OUTPUT, INVALID_OUTPUT, NOT_ENGINE_STEP; APPLY_FAILED reports an apply refusal. Returns what was recorded and the new state. The result carries banner (one line: ▶ <Procedure title> · run <run-id> · step <n>/<total> <Step name> · <status>, with the step part dropped once the run is closed) and console_url (a file:// link that opens the run at its current step in the domain console). While a run is active, show banner and console_url at the top of EVERY reply to the person, verbatim. procedure_start and procedure_record do not wait for the domain console: they ask a background worker to regenerate it after the write (bursts of calls coalesce into one regeneration) and return at once with console_regenerating: true, so console_url may open the previous state for a few seconds, or minutes on a domaiNN with large sources. procedure_state reports console_fresh (true once the console on disk covers the run's current seq); until then, tell the person the console is refreshing and to reload it. When the regeneration cannot start or fails, the result or the next procedure_state carries console_warning and the write still stands (call regenerate_console to retry). |
| `procedure_pending` | Read-only: the queue of Step Request rows a person recorded in the console (runs spec, "Requests, not writes"). A request is intent, never state: it names an action (start, wait, complete or fail), the step, the run seq it was asked at (base_seq) and an optional outcome or value. Only procedure_record consumes one, and it marks it done, stale or rejected. Without a run id it lists every run of the domaiNN. Returns each request with its id, run, step, action, base_seq, status and reason, plus how many are still pending. Never writes files. Codes: INVALID_ARGUMENT, RUN_NOT_FOUND, LEGACY_EXECUTIONS_DOMAIN. |
| `render_template` | Render the template a run names against the instance it was started on, write the bytes to the run's private output, and record the result as the Run Artifact the step declares, all in ONE changeset applied through apply_change, so a failed commit leaves no file behind. This is a step tip, not a shell: it never spawns a command, because an engine step would refuse a template path and a DOCX is binary. The step names the file output the render lands in. Returns the run, step and artifact, the private path, the artifact rev, the context revision the render consumed, the byte count and the changeset path. The run must be open (RUN_CLOSED refuses a closed one). Codes: INVALID_ARGUMENT, RUN_NOT_FOUND, RUN_CLOSED, UNKNOWN_STEP, TEMPLATE_NOT_FOUND, APPLY_FAILED. |
| `publish_render` | Publish the render a CLOSED run had approved: copy the private file its review froze to the Artifact's `at` under the next `_V_x-y-z` name, and record it with a produce_artifact change whose evidence cites the run and the template. Approval alone copies nothing; publish is the explicit action. A closed run is the citable record: it freezes the instance address, the render sha256 and the approval, while the instance stays editable. Returns the run, artifact, published path, version and changeset. The run must be closed first (RUN_OPEN refuses an open one). Codes: INVALID_ARGUMENT, RUN_NOT_FOUND, RUN_OPEN, ARTIFACT_NOT_FOUND, APPLY_FAILED. |
| `import_console` | Import a console HTML a person sent with the console "Send" action into this domaiNN. Sending writes the console file the person opened, in place, so the path the conversation already knows stays valid; without a path this reads the domaiNN's own domaiNN_console.html, and a console saved anywhere else (for example an e-mail attachment) still passes its path. Importing is repeatable: a Step Request the run already holds with the same content is reported as duplicate and not written again (a pending one that nobody consumed yet is consumed now), a name that exists with other content refuses the whole import with REQUEST_CONFLICT, and a run_start draft without a run id derives one from the draft, so the same saved file starts its run once (reported as already_started). Drafts of kind run_handoff ({ kind: "run_handoff", run, choice: "administrator" \| "agent" }) are the final choice of the person for a COMPLETED run: with apply the choice is recorded once beside the run (runs/<run>/handoff.json, read back by procedure_state as handoff) and nothing is added to the models of the domaiNN; a run that is not completed or does not exist is refused alone (RUN_NOT_COMPLETED, RUN_NOT_FOUND), and a run already handed off differently refuses the whole import with HANDOFF_CONFLICT. Reads its nn-drafts slot and turns the drafts into the changeset the console runtime composes for one file (the bytes match the review dialog's change document) and writes it to changes/. Without apply it writes only that changeset and reports the runs the person asked for (drafts of kind run_start: { kind: "run_start", procedure, params, run?, path? }). With apply it applies the changeset through apply_change, starts each requested run through procedure_start with the reviewer as actor, and with consume it also consumes every Step Request the changeset added through procedure_record request=, reporting each as done, stale, rejected or failed. A complete request carrying requested_outputs (the deliverable a person wrote for a file output of the step) writes it privately to runs/<run>/outputs/<slug>/ and records it with the completion; a deliverable for a slug the step does not produce, a non-file output or a text over 256 KiB marks the request rejected with INVALID_OUTPUT. Duplicate detection compares requested_outputs too. The domain console is regenerated once at the end. The file must be a console of THIS domaiNN (its meta.domainId). Refusals write nothing: INVALID_ARGUMENT, CONSOLE_NOT_FOUND, NOT_A_CONSOLE, DOMAIN_MISMATCH, REVIEWER_REQUIRED (the file names no reviewer and no author was given), INVALID_DRAFT, REQUEST_CONFLICT, HANDOFF_CONFLICT, EXPORT_REFUSED, CHANGESET_EXISTS, CONSOLE_ASSETS_NOT_FOUND; APPLY_FAILED reports an apply refusal of the written changeset. Closing a run is never a request: ready_to_finish names each run the consumed requests brought to its end, for the agent to record procedure_record action=finish before its person can choose the handoff. Returns the changeset path, applied count, duplicates, requests consumed, runs started, handoffs, ready_to_finish and next_steps. |
| `validate_procedure` | Read-only: validate a Level-3 procedures document against both its procedures blueprint and the procedure engine graph (single Procedure header, nested Step steps, explicit slugs, transitions, cycles, start/terminal steps, and declared slots). Provide path, id, or content. |
| `withdraw_changeset` | Transition a proposed or conflict changeset to status withdrawn without mutating any model. Refuses applied, partially_applied, rejected, withdrawn, or superseded changesets (CHANGESET_NOT_RETRACTABLE). |
| `supersede_changeset` | Transition a proposed or conflict changeset to status superseded pointing at a replacement changeset (`by` path, or a newly proposed replacement from `operations`) without mutating models. Refuses applied, partially_applied, rejected, withdrawn, or superseded changesets. |
<!-- /generated:mcp-tools -->

**Golden Rule:** The specification/app URL always comes from `parent_spec.url` or from the user. Never hardcode or invent URLs.

---

## 2. Canonical Specification Reference

Do NOT hardcode specification URLs or versions in this skill: spec file names and versions change between releases. Resolve specs at runtime:

- **iNNfo (Level 1) and any Level 2 blueprint:** `nn-mcp_get_spec` / `nn-mcp_get_blueprint` (list available ones with `nn-mcp_list_blueprints`).
- **A model's own parent:** the `parent_spec.url` declared in its frontmatter.

### The `parent_spec.url` Rule for Level 3 Models

1. A Level 3 model's `parent_spec.url` must be a **STABLE (http/https)** URL pointing at the Level 2 app, or a **workspace-relative path** (e.g. `specs/MyBlueprint_spec_NN.md`). The version lives in that file's `spec_version` frontmatter key, not in the path.
2. **FORBIDDEN: absolute Windows paths** (e.g. `C:/Users/.../MyTemplate_spec_NN.md`): they break resolution in the Modeler (fetch over a local path) and in the MCP. The `nn-mcp` resolver (`resolver-node.ts`) looks for the app only under the workspace's `specs/` (recursively); the canonical form is the stable http URL.
3. After setting `parent_spec.url`, ALWAYS verify resolution (see §5, parent-chain pre-check) before declaring the model done.
4. **Relative paths resolve against the MCP server's root** (resolved as `INNFO_DOMAIN_DIR`, else the nearest domaiNN root above the process cwd, else the cwd), NOT against the model file's own folder. Therefore, to validate a workspace with relative paths, the MCP root MUST be the workspace root; `domain` overrides only apply where the tool accepts them (`validate_knowledge` with `domain`, `get_spec`/`get_blueprint` with `url`).
5. **The resolver AUTO-CACHES every resolved parent** (local or remote) into `<workspace>/specs/`, under the document's own canonical versioned file name (write-once: if a file with that name already exists, it is never overwritten). There is no separate cache directory — `specs/` is the only local lookup, recursive, relative to the MCP server's `root`. (Note: `.spec-cache/` and `.specs/` are scanned only by the in-browser editor, as an extra heuristic for a version notice — they are not part of the MCP's real resolution; do not copy files there expecting the MCP to use them.) If a resolution fails, check that the MCP `root` points at the workspace root so relative paths resolve correctly. NEVER copy files into `specs/` by hand — let the resolver sync them.

---

## 4. Provenance Protocol (evidence on the applied change)

A kNNowledge unit carries **no citation syntax of its own**. Its provenance is the
`evidence` of the applied change that set it: origin, history and drift are derived from
the change log (`read_lineage`, `resolve_sources`, `check_domain.provenance`).

1. **The reserved source field is banned on Level 3.** That property is rejected
   (`SOURCES_FIELD_BANNED`), and so is a `type:: citation` field
   (`CITATION_FIELD_BANNED`). The ONE allowed citation is `changes.evidence`, and
   the ban holds whatever L1 the document's bluepriNNt pins (A14: it is
   version-independent). A document that still carries the banned field is repaired
   through the change log, not by hand:
   `update_field` on `model@element&sources` with `to:: ""` (an empty `to` clears the
   field line; `null` or `undefined` are not values and are refused).
2. **Every change that derives from something carries `evidence::`.** One citation per
   change, in the `<path>@<unit>` grammar, domaiNN-relative and written in full:

   ```markdown
   ## NN Change: c-01
   op:: update_field
   target:: strategy@vision&statement
   from:: "Initial draft"
   to:: "Accelerate renewable adoption"
   evidence:: sources/import/client_interview_transcript.md@## Key Feedback
   ```

   The grammar: `<ref> ::= <relative-path>@<unit>(&<subunit>)*`, where `<unit>` is a
   Markdown heading (`@## Section`), a CSV row id (`@104`) or a JSON Pointer
   (`@/items/0/name`), and `<subunit>` names a field or column. Text files are cited
   directly; a binary is cited through its sidecar (`x.pdf` reports `KU_BINARY_TARGET`
   and suggests `x.pdf_sidecar_NN.md@...`). Line ranges (`#L1-L10`) are prohibited; a
   retrieval query (`path?filter=value`) is never a citation — run the query, then cite
   the resulting unit.
3. **`decision` and `unknown` are valid single values.** `evidence:: decision` records a
   choice made without a source; `evidence:: unknown` is the honest placeholder and is
   surfaced as an `EVIDENCE_UNKNOWN` warning. A keyword is never mixed in a list.
4. **Staging is never a target.** Any `staging/` path is a transient extraction buffer
   (OCR, Whisper) and is refused (`KU_EXCLUDED_PATH`).
5. **No duplicate or empty citations.** Two evidence items must differ; with no real
   source, use `decision` or `unknown` rather than a placeholder path.
6. **The prose body is a change, not a field.** Write it with `update_element_text`
   (`target:: <model>@<element>`, `from::` the current prose, `to::` the new prose).
   `update_field` on `description` is refused with `USE_UPDATE_ELEMENT_TEXT`.
7. **Artifacts are `produce_artifact` changes.** A producer prints a ready
   `propose_changeset` payload; apply it. Without that record the projection reports
   `ARTIFACT_WITHOUT_RECORD`.
8. **Conversational instruction.** When the domain has cognitivized sources, cite them
   through the change's `evidence`; for a greenfield model, `decision` is honest and
   sufficient. Never invent a `<ref>` or content that is not verifiably present.

---

## 5. Operating Instructions & MCP Flow

1. Get the app with `nn-mcp_get_blueprint({ url })`.
2. Present concepts to the user using the format with `[a] (Recommended)`.
3. Draft the body using the unified syntax `# NN <Concept>`, `## NN <Concept>: <Element>`, `key:: value`.
4. Validate the model with `nn-mcp_validate_knowledge({ content })`.
5. **Parent-chain pre-check (MANDATORY before reporting done):** resolve the parent chain with `nn-mcp_get_blueprint({ knowledge_id })` (or `{ url }`) BEFORE declaring the model done. If the app does NOT resolve (`Template could not be resolved` / `PARENT_RESOLUTION_FAILED`):
   - Do NOT report the model as done.
   - Warn that the app is unresolved, showing the problematic `parent_spec.url`.
   - Read the new actionable `(searched: ...)` diagnostic returned by `validate_knowledge` / `get_blueprint`: it lists the directories the resolver searched for the parent. If the searched directories look wrong (e.g. they don't point at the workspace root), the problem is the **MCP root** (`INNFO_DOMAIN_DIR` or the server cwd), not the model: fix the root/URL and re-validate (see §2, rule 4).
   - Offer to fix it: a stable http/https URL or a workspace-relative path (never an absolute Windows path — see §2).
6. When finished, show the **Visual Expectation Checklist (§12)** and the **Contextual Navigation Shortcuts (§13)** section.

#### Canonical `.md` write path (MANDATORY)

Every skill-driven `.md` write (new model, app, specialization, or full-file rewrite) MUST go through a single canonical path so files validate cleanly:

1. **Preferred:** propose the model with `nn-mcp_propose_changeset` (`add_model`), naming the concept with `concept` when the blueprint stores it as its own instance model, then apply it with `nn-mcp_apply_change`. Then change content through a changeset: `nn-mcp_propose_changeset` for reviewed changes, `nn-mcp_apply_change` for direct operations. There is no other file-write path (a changeset file may also be authored by hand for large batches — see *Authoring a changeset by hand*).
2. **Encoding:** UTF-8 without BOM, LF line endings, exactly one trailing newline.
3. **FORBIDDEN:** shell `echo` / `printf` redirection for file writes — they mangle encodings, join lines, and drop trailing newlines.
4. **Verify:** accented characters MUST round-trip byte-identical; re-validate with `nn-mcp_validate_knowledge` — no encoding or line-joining diagnostics may appear.

#### Review-and-approve flow (changesets)

Every content change a user should review goes through a changeset, never a direct file edit:

1. `nn-mcp_propose_changeset({ operations })` writes a sealed changeset with `status: proposed` under `changes/`. You derive the operations (`update_field`, `add_element`, `remove_element`, `rename_element`, `rename_concept`, `update_matrix_cell`, `comment`, `add_model`); the tool does not interpret conversations. It validates before writing and never applies.
2. The tool regenerates the domain console (`artifacts/<stem>_console/<stem>_console.html`, a stable file overwritten in place) and opens it in a browser tab. `nn-mcp_regenerate_console` does the same on demand and is the retry path when a regeneration failed.
3. The user reviews the proposal in the console, can add drafts there (edit a field, comment, or **New element**), and hands them back: **Save to changes/** writes them straight into the domaiNN's `changes/` folder (one changeset per model; Chrome or Edge), and **Send** writes the console file for `import_console`.
4. The user replies **OK** and you call `nn-mcp_apply_change({ changeset })`. After an applied or partially applied changeset the console is regenerated again so it shows the result.

The result of `propose_changeset`, `apply_change` and `regenerate_console` carries `next_steps`. You MUST relay `next_steps.notice` to the user verbatim: it lists the numbered steps above, the console path when the browser could not be opened, and the OK shortcut ("simply reply OK to apply them"). The console is static HTML and cannot call the MCP, so approval always comes back through you.

#### Console hand-back rules (HARD)

1. **Always link the console.** Whenever you ask the user to review or approve anything in the console, include the clickable link to the console file as an absolute `file:///` URL (for example `file:///D:/work/my-domain/domaiNN_console.html`), plus the view hash when you know it (`#<view-id>`). Never say "open the console" without the link.
2. **Never cite a control you have not verified.** Name a button or menu entry only when this console version has it. The hand-back menu holds **Save to changes/**, **Send**, **Copy prompt** and **Review what you send**; anything else, check the console first or describe the outcome instead of the control.
3. **An attached console is imported, never parsed.** When the user attaches or names an exported `domaiNN_console.html` (or any saved console), call `nn-mcp_import_console({ path })` (no `path` for the domaiNN's own console). Never regex-parse its HTML: the model slot is compressed, and only `import_console` checks the domaiNN, composes the changeset and reports its `provenance`.
4. **Never write a human decision yourself.** A changeset with `origin: console` / `author_kind: human` comes only from the console. `import_console` reports `provenance: unverified` for one the domaiNN's console secret (`.cognnitive/console-secret`) did not seal; relay that to the user, never work around a gate by writing the verdict. The one exception is a delegated confirmation: when the domaiNN lists another origin in `review_origins` (for example `review_origins:: [console, chat]`) and the user explicitly approves that gate in the conversation, you may write the verdict for them with `author_kind: human`, `origin: chat` and `reviewer: chat:<their name>`, carrying the `reviewed_hash` of what they reviewed. `apply_change` refuses an origin the domaiNN does not list (`GATE_ORIGIN_NOT_ALLOWED`; unset means console only), a reviewer without the `<origin>:` prefix (`GATE_REVIEWER_REQUIRED`), and any `author_kind` other than `human` (`GATE_NOT_HUMAN`).

#### Authoring a changeset by hand (bulk or agent-generated)

`propose_changeset` is for operations you derive interactively. For large, mechanical batches (for example thousands of `update_field` operations across a whole model), you MAY author the changeset file yourself under `changes/` and apply it with `nn-mcp_apply_change({ changeset })`. This is a supported path, not a workaround:

- Write `changes/<prefix>_<author>_<stamp>_changes_NN.md`: the frontmatter (`spec_version`, `level: 3`, `parent_spec` → changes, `blueprint_version`, `status: proposed`, `title`, `author`) followed by one `## NN Change: <id>` block per operation (`op::`, `target::`, `to::`, optional `from::`).
- **Omit `proposal_sha`.** At intake the runtime seals the document itself (`proposal_sha = sha256(changes)`). Include it only if you compute the exact hash; a present but non-matching value is rejected with `PROPOSAL_TAMPERED` ("...or clear `frontmatter.proposal_sha` so it is re-sealed at intake").
- Every operation is validated and applied in a single atomic pass; each touched model version bumps once.
- It stays auditable: it is a normal changeset in `changes/`, cited by the mutated elements, and kept as part of the audit trail.

Prefer `propose_changeset` for interactive, review-driven changes; hand-author when the batch is large and mechanical.

#### Canonical 2-Hop Traceability Contract (MANDATORY)

In the cogNNitive architecture, Level-3 model elements do NOT cite raw source files directly.
Every change is audited through an immutable changeset:
```
[Element] ← change.evidence → [Changeset] ← evidence → [Primary Source]
```
- `apply_change` records the change; the element has no provenance field to stamp. The log keeps the change id, its author and its `evidence`.
- To cite a primary source, declare it on the changeset operation as `sources`, a single citation STRING (not an array): `sources: "sources/import/<file>.md@## <Heading>"`. The change's `sources` is the evidence; it is sealed with the proposal and is not copied onto the element.
- Never attempt to hand-write provenance into a model: the validator rejects the reserved field, and the log is the audit trail.

#### New domain and migration

- `nn-mcp_init_domain({ dir, name })` creates an empty, conformant domaiNN in a new directory (canonical folders, `changes/`, `.gitattributes` with `* -text`, a manifest listing no models). It refuses a non-empty directory and is not a changeset.
- Add models afterwards with an `add_model` change (alone or together with `add_element` changes in the same changeset) via `propose_changeset`.
- Migration recipe: `init_domain` for a NEW domain, import the old domain as a source (`node ~/.agents/skills/nn-update/scripts/migrate-domain.js --import-as-source`), derive `add_model` / `add_element` changes whose `evidence` cites it, `propose_changeset`, review in the console, reply OK, `apply_change`.

#### Version bump

To raise the version of a Level 3 model, use the MCP's `bump_version` operation — do NOT edit the frontmatter by hand. It is a changeset operation: a bare call is synthesized into a sealed, recorded, applied changeset (or put a `bump_version` change in a proposal, with the level in `to`):

```
nn-mcp_apply_change({
  id: "<model_id>",
  op: "bump_version",
  args: { bump: "minor" } // "patch" (default) | "minor" | "major"
})
```

- **Behavior**:
  1. Raises `knowledge_version` by the requested level. The model is bumped exactly once per changeset: a `bump_version` change replaces the default patch bump of `apply_change`, it never adds to it. A higher level resets the lower ones.
  2. A version bump never renames the model file or its folder; only `move_model` changes an instance model's path and id.
  3. An explicit `version` is refused (`INVALID_BUMP_LEVEL`); so is the unversioned provenance log.
  4. `freeze_slugs` follows the same rule: on a Level 3 model it is a changeset operation.
- **Level 2 bluepriNNts**: `bump_version` on a bluepriNNt sets `blueprint_version` in place and writes directly (`{ bump }` or `{ version }`). `add_concept`, `add_field` and `set_marker` also stay direct on a bluepriNNt and are refused on a Level 3 model (`SCHEMA_OP_ON_LEVEL3`).
- **Remaining manual checklist**: none; a bluepriNNt bump is traced by git, so commit it.

---

## 6. Rename Safety & Referential Integrity

When a Concept or Element must be renamed:
* **Delegate to the MCP:** The agent does NOT perform blind manual find-and-replace. It uses `nn-mcp_apply_change` with the matching rename operation (`rename_concept` or `rename_element`) to guarantee deterministic updates of typed reference addresses, matrices, and prose WikiLinks.
* **Instance models have a move, not a rename.** To change an instance's slug or container, use `move_model` (never edit the folder by hand): it changes the hierarchical id, relocates the instance root folder, and rejects the move unless every referrer is retargeted in the same changeset (`MOVE_LEAVES_DANGLING_REFERENCES`). A version bump never renames a file; only `move_model` changes an instance model's path and id.

---

## 7. Delegation & Fallback Contract

* **With MCP available:** NEVER resolve specifications by hand or validate manually. Delegate to `nn-mcp_get_spec`, `nn-mcp_validate_knowledge`, and `nn-mcp_apply_change`.
* **Fallback mode (no MCP):** Inspect local files on disk and check that the `# NN`, `## NN`, `key:: value` syntax and the lightweight Level 3 YAML frontmatter are respected.

---

## 8. Field Creation & Change-Preview Protocol

Every field must declare an explicit `type` (`string`, `select`, `reference`, `markdown_inline`, `markdown_file`, `image`, `file`, `video`, `audio`, `model`).

> 💡 **Submodel Fields (`type:: model`)**: When you need a field to reference or contain another iNNfo model document (`*_NN.md`) with app enforcement (e.g. `target_blueprint:: business`), use `type:: model`. Never claim that `type:: model` or submodel composition does not exist — it is a fully supported normative primitive in iNNfo (V_0-2-1+).

> ⚠️ **List syntax — NEVER use quotes without brackets.** For any field with multiple values (`reference`, `evidence`, or any other list type), the only valid format is `[a, b, c]` — no quotes around each value. The format `"a", "b"` (individual quotes, no enclosing brackets) **corrupts parsing silently**: the validator treats it as a single unreadable string instead of a list, and ends up reporting a generic dangling reference without explaining the real cause. If you see that error and the field has loose quotes with no `[...]`, this is almost certainly the cause.

### Change Preview with Diff
Before running any change or mutation on the model, the agent MUST present a short natural-language summary of the proposed change:

```markdown
📋 Proposed Change Preview:
- Target concept: Stakeholders
- New field: budget (type: string)
- Rationale: Store the annually allocated budget

Shall we proceed with this modification?
- [a] (Recommended) Confirm and apply change
- [b] Modify data type or configuration
- [x] Cancel
```

Once the user confirms, run the mutation via `nn-mcp_apply_change` and re-validate with `nn-mcp_validate_knowledge`.

#### Applying a Source-Convergence Proposal

When a source family declares a convergence strategy (`## NN Source Family:` in the domaiNN manifest), a new snapshot produces a **read-only convergence proposal** via `node ~/.agents/skills/nn-sources/scripts/index.js --converge <family>`. Apply it through this same reviewed loop — never hand-edit the source (sources are immutable citation targets):

1. Present the proposal as a Change Preview with Diff: the added keys, the changed values (`key.field: from -> to`), and the flagged removed keys.
2. Run `--converge <family> --plan` to get ONE `propose_changeset` payload (it requires the family to declare `concept::` and `model::`). Submit the plan's `operations` as a single `nn-mcp_propose_changeset`, relay `next_steps.notice`, and on the user's OK call `nn-mcp_apply_change`, then re-validate with `nn-mcp_validate_knowledge`. `upsert` plans never overwrite a changed value — those arrive under `review` for an explicit user decision.
3. The plan ends in **one** `bump_version` change (`to` names the level) for the affected model; inside the single changeset it replaces the default patch bump, so the model is bumped once.
4. Mark the family applied so re-running `--converge` is a no-op: `node ~/.agents/skills/nn-sources/scripts/index.js --converge-mark <family> --version <model-version>`.

Removed keys are flag-only: never delete or archive a model element from a convergence proposal without an explicit user decision.

---

## 8b. Asset & Image Field Protocol

* **Explicit type:** Always use `type:: image` for image paths or URLs (never `string`).
* **Specification rules:** The primary image resolution rule (Rule 1) and the grammar of the free companion field `<field>_metadata` with single-line CSL-JSON citations are officially defined in the Level 1 Specification (`iNNfo_NN.md`).
* **Agent interaction:** If the user includes images or assets with attribution information, the agent suggests adding the `<field>_metadata` field with the matching CSL-JSON citation.

---

## 8c. Audit, Validation & Architecture Assistant Mode (Option C)

When the user picks option `[c]` (Audit & validate model), the agent executes deterministic syntactic validation (`nn-mcp_validate_knowledge`) and takes the role of **Architecture Assistant**:

1. Load the model (`read_knowledge`) and its app (`get_blueprint`).
2. Run MCP syntactic validation (`nn-mcp_validate_knowledge`) and report any formal grammar or schema errors.
3. Evaluate the 4 architectural layers: **Formal Correctness**, **Logical Coherence**, **Semantic Coherence**, and **Solidity/Robustness**.
4. **Presentation with Functional Impact (Assistant Mode):**
   Do not just list technical errors; explain the **business/functional risk** and offer the **1-click fix**:

```markdown
🧠 Architecture Assistant Diagnosis:

1. ⚠️ [Logical Coherence] Broken Reference
   - Finding: Element `Enterprise Customer` references `CommercialDirector`, which does not exist.
   - Functional impact: It will break the navigation-tree links in the domaiNN console.
   - Suggested fix: Create the `CommercialDirector` element or correct the name.

Would you like me to apply the recommended fix automatically?
- [a] (Recommended) Apply suggested fix
- [b] View details of other findings
- [x] Ignore for now
```

---

## 8d. Relationship Protocol & Address Syntax in Reference Fields

There are **4 formal relationship forms** in iNNfo (`hierarchy`, `evaluable_matrix`, `graph_edge`, `sequence`) and two cross-linking mechanisms (`reference` fields and contextual mentions):

1. **Taxonomic hierarchy (`hierarchy`)**: Declared **only** via nested WikiLink lists in the `# NN index` (`* [[Parent]]` -> `  * [[Child]]`).
2. **Reference fields (`reference`)**: A `type:: reference` field holds an **address**, never a title and never a bare name. Same document: `@<slug>` (e.g. `location:: @dining-room`); cross-model: `<hierarchical-id>@<slug>` (e.g. `fiction/dune@opening`). The removed forms `[[Name]]` and `[[Title :: Name]]` are rejected with `ADDRESS_MALFORMED`.
3. **Evaluable N-to-M relationships (`evaluable_matrix`)**: Expressed in `# NN matrices:` blocks for complex or scored relationships between concepts.
4. **Contextual mentions**: WikiLinks `[[Element]]` inside prose are display text, not addressing, and stay.

**Wizard / co-creation instruction**: During model creation or editing, the agent MUST guide or ask the user how they want to structure relationships (hierarchy in `# NN index`, a reference field holding an address, or an N-to-M matrix).

---

## 8e. Free-form Tag Protocol (`tags::`)

1. **`tags` is an ordinary Field.** At Level 3 an Element may carry a `tags:: [...]` value only when the Level 2 app declares a Field named `tags` (canonically `concept:: *`, `type:: select`, `multiple:: true`, `options:: []` for an open vocabulary). There is no reserved `tags` property and no Marker Definition: `tags` is a normal Field like any other.
2. **List syntax**: Written as an inline list `tags:: [urgent, sprint-1, vip-client]` (or `tags:: urgent` for a single value). For multiple values, the bracketed `[...]` syntax is mandatory.
3. **Agent use**: When the user asks to "filter or act only on elements with tag X", the agent inspects the `tags` Field of each Element/Concept to restrict its scope. In the console the filter token is `tags:<x>` (exact membership; `tags:a|b` is any-of).
4. **Concept-level tags**: a Concept row may declare `tags:: [core]`; elements without their own `tags` inherit those values.
5. **Valued fields replace valued markers**: if a value needs a widget, bounds, or participation in a matrix, declare a normal Field (`type::`, `widget::`, `multiple::`) instead of a marker.

---

## 8e-bis. Recipe: MARKERS_REMOVED

An older document that still contains a `# NN Marker Definition` section or an `item-markers matrix` fails validation with the diagnostic `MARKERS_REMOVED` (its `promptHint` is *"nn-innfo recipe MARKERS_REMOVED"*). Never rewrite the offending file directly: turn the diagnostic into a reviewable changeset.

1. **Run validation and read `meta`**: call `validate_knowledge` / `validate_blueprint` and read `MARKERS_REMOVED`'s message plus `meta.markers`, `meta.matrixColumns` and `meta.unexpressibleCells` (every valued cell no field carries yet: `{ concept, element, column, value }`). Both a Marker Definition and an `item-markers matrix` produce exactly ONE diagnostic per document.
2. **Classify each marker**:
   - **Flag markers** (symbol-only, or cells carrying `X` / `-`): become **a tag** — a value of the `tags` Field (`update_field`). Confirm the tag name mapping with the user before proposing.
   - **Valued markers** (a score, state or type per cell): become **a declared Field** (`concept:: *` or a list, with `type`/`widget`). Each cell becomes a `field:: value` line; a Concept row becomes a **concept-level value** (`update_concept_field`).
3. **Build ONE changeset**: `update_field` per element (own `tags` arrays and valued fields), `update_concept_field { conceptName, fieldName, value }` for concept rows, and `remove_matrix { matrixName }` for the `item-markers matrix`. **State explicitly which numeric scores were dropped**: a score whose semantics have no declared Field is dropped, not silently remapped. The engine enforces it: `remove_matrix` is refused with `DATA_LOSS_REFUSED` (naming every cell) while `meta.unexpressibleCells` is non-empty, unless the user agreed to the loss and the `remove_matrix` change carries `to:` = the reason (direct call: `allowDataLoss: "<reason>"`).
4. **Level-2 vs Level-3**: changesets target Level-3 documents only, and no operation removes a Marker Definition section. For a **shipped bluepriNNt**, upgrade it with the Flow B template upgrade. For a **custom Level-2**, propose a direct edit and wait for consent — the Level-3 documents that depend on it stay invalid until that edit lands.
5. **Propose with `propose_changeset`**: seal the changeset and open the console so the user reviews and approves it. Do not apply it yourself before review.

`nn-update` links here when its impact analysis finds a marker-bearing model; it does not ask mapping questions.

---


## 8f. Console Artifact Export & Inspection (Option D)

When the user selects option `[d]` (Export / update console artifacts):
1. Verify active model context via the Active Model Selection Gate (§0a-bis).
2. Execute console compilation for the active model:
   - Run `node <path-to>/export-console.mjs . <model_name>` (or `--stale` / `--all` depending on user intent). The CLI ships in the cogNNitive repo at `scripts/export-console.mjs`; run it from a checkout, or from the copy installed under `~/.agents/console/` once console assets are distributed.
   - The CLI resolves its console assets from `$INNFO_CONSOLE_DIR`, then the repo's `iNNfo/specs/bluepriNNts/console/`, then `~/.agents/console/`. The installed set is `export-console.mjs`, `console-views.mjs`, `artifact_shell.html`, `nn-console.bundle.js`, `nn-ui.css` and `console-payload.generated.cjs`, all flat in one folder; `--domain` needs every one of them. Set `INNFO_CONSOLE_DIR` when running outside a checkout.
   - After upgrading, run `skills-manager install` (or `update`, which also adds the console files a newer release introduced) so the set is complete; `--domain` fails with a clear error when `console-views.mjs` or `nn-ui.css` is missing.
   - `--domain` also reads bluepriNNt console views from the installed bluepriNNt packages in `$INNFO_BLUEPRINTS_DIR`, defaulting to `~/.agents/bluepriNNts/`, and warns on stderr when a model's bluepriNNt package cannot be found there.
   - `--domain` adds a **Versions** tab, computed at export time because the console never goes online. Each bluepriNNt the models and the changesets follow is checked against a catalog: `$INNFO_CATALOG` when set, else the domaiNN's own `specs/bluepriNNts/catalog.json`, else the `catalog.json` beside the installed bluepriNNt packages. What is installed comes from the skills-manager state: `$INNFO_STATE_FILE` when set, else the domaiNN's `.agents/bootstrap-state.json`, else `~/.agents/bootstrap-state.json`. Newer skill, MCP and console versions need `skills-manager status`, which goes online.
   - `--view <id>` writes one console holding only that custom view, for the whole domain, to `artifacts/<id>_view/`. It cannot be combined with `--domain`, `--all`, `--stale`, `--filter` or a model name (exit 2), and it needs the same assets as `--domain`. Its drafts are kept apart from the domain console's.
   - `--domain` and `--view` print a size breakdown and warn on stderr above **30 MB** / fail above **100 MB** by default (`CONSOLE_SIZE_BUDGET`, `console-views.mjs`). A domain may override both with `console_size_budget_warn` / `console_size_budget_fail` (bytes) in its `domaiNN_NN.md` frontmatter; above the fail threshold the export degrades before aborting, dropping resolved citations and then per-element provenance.
   - If the user requests inspection or status, invoke with `--status` or `--tree` (read-only mode).
3. Present the compiled artifact path (the latest member of the write-once family, e.g. `artifacts/<stem>_console/<stem>_console_<UTC stamp>.html`; earlier exports are never overwritten) with instructions for opening offline or in browser.

---

## 9. Specialization Strategy

When a model needs custom concepts or fields beyond the base app:
1. **NEVER modify** specifications published under `specs/`.
2. Create a specialization app file `<Model>_<Template>_V_x-y-z_spec_NN.md` with `level: 2`.
3. Point the Level 3 model's `parent_spec.url` at the specialization file.
4. **The workspace `index.md` lists ONLY Level 3 models.** A `_spec_NN.md` file (Level 2 app / specialization) MUST NOT be listed as a model in `index.md`: it is resolved as an app via `parent_spec.url` and rendered as a `spec:` node, never as a model in the navigation tree.

> **Note — 100% new app (no base to specialize):** When Phase A (§0c) results in a from-scratch design, with no canonical app as a base, the file is named `<Template>_spec_NN.md` (without the `<Model>_` prefix, because there is no base to specialize). The rest of the flow — the Level 3 model's `parent_spec.url`, `index.md` listing only Level 3 models — applies the same.

### 9-bis. `includes` vs. specialization

They are distinct mechanisms:

| | `includes` (composition) | Specialization (`parent_spec` pointing at a `_spec_NN.md`) |
|---|---|---|
| What it does | Additively unions Definitions from *peer* apps | The model points at its own app that replaces the canonical one |
| Override | Forbidden (name collision = ERROR) | The specialization redefines the whole body |
| When | You need to combine several canonical apps as-is | You need to change/extend a specific app for one model |

A **composite** app (the one that declares `includes`) is the one the model names in its `parent_spec`; the included ones are standalone apps used as ingredients, not a lower category. `includes` is valid only at Level 2 — a Level 3 model composes through *its* app's `includes`, never its own. Combining `projects` + `organization` via `includes` is an ERROR while both declare the Concept `Roles` (you must rename on one side).

---

## 10. Post-Edit Validation & Versioning

After editing a model:
1. Run `nn-mcp_validate_knowledge()`.
2. Present result and version menu:
   - **[a] (Recommended)** Bump Patch (`V_x-y-z+1`)
   - **[b]** Keep current version (`V_x-y-z`)
   - **[c]** Bump Minor (`V_x-y+1-0`)
   - **[x]** Cancel
3. Update links in `index.md` if the physical file name changes.

---

## 11. Architecture Scaling Decision (1 to N Models)

When the project scales to multiple sub-models, present the **4 Architectural Alternatives**:

```markdown
💡 Architecture Scaling Selection (1 to N Models):

  [a] (Recommended) Option 4: Hybrid Master Aggregator with `file_ref::` references
      - Files: `kNNowledge/Master_NN.md` and `kNNowledge/subsystems/`
      - iNNfo code: The main model references subsystems via `file_ref:: ./subsystems/auth_NN.md`

  [b] Option 1: Single Monolithic Model
      - File: `kNNowledge/System_NN.md`

  [c] Option 2: Independent Models in the same directory
      - Files: `kNNowledge/DomainA_NN.md`, `kNNowledge/DomainB_NN.md`

  [d] Option 3: Multi-Folder Hybrid per Project
      - Files: `projects/domainA/kNNowledge/index.md`, `projects/domainB/kNNowledge/index.md`

  [x] Cancel

*(Notice: You can select one option or a combination (e.g. A and B))*
```

---

## 12. Visual Expectation Checklist (Console Verification)

Upon completing the creation or modification of a model, the agent MUST print the Visual Checklist pointing to the domaiNN console, the single review surface. Print its file path, never a web link.

### Console location
- Regenerate the console first (option `[d]`, `apply_change` regeneration) so it reflects the change. Print the path of the generated `domaiNN_console.html` (under `artifacts/<stem>_console/`) and tell the user to open it in a browser; it is self-contained and works offline.
- Name the model to look for (`<model_id>`), not a URL: the console lists every model in the domaiNN.

### Review is a file

The console is a static file the MCP regenerates. Relay `next_steps.notice` (it carries the console path) and let the user open the file. To change the model the user prompts the agent, or drafts changes in the console and exports a changeset.

When the user hands you a saved console HTML instead of a changeset (for example an e-mail attachment saved with "Save Snapshot"), import it with one call: `import_console path=<the file>`. A console the person saved in place keeps its path, so `import_console` with no `path` reads the domaiNN's own `domaiNN_console.html`; pass `path` only for a file saved somewhere else, an e-mail attachment included. It refuses a console of another domaiNN (`DOMAIN_MISMATCH`), writes to `changes/` the changeset the console's "Download changes" would have produced, and reports the runs the person asked for. Relay its `next_steps.notice`; when the user replies OK, call `import_console path=<the file> apply=true consume=true`: it applies the changeset, consumes every Step Request it added (each reported as `done`, `stale`, `rejected` or `failed`) and starts each requested run. Pass `author` when the file names no reviewer (`REVIEWER_REQUIRED`). Never read the `nn-drafts` slot by hand to rebuild the changes.

Example of dynamic checklist to generate:
```markdown
📋 Visual Expectation Checklist in the domaiNN console (open `<console path>` in a browser):

- [ ] 🌳 **Navigation tree** — `<model_id>`: hierarchical structure based on `# NN index`, with concepts and elements.
- [ ] 📋 **Concept field panels** (e.g. <Concept>): each `key:: value` (properties, types and references) rendered per concept.
- [ ] 🎴 **Element cards** (e.g. <Element>): one card per `## NN <Concept>: <Element>` block with its metadata and description.
- [ ] 📊 **Comparative matrix tables**: N-to-M relationship tables rendered with interactive cells (`X` / `-`).
```

---

## 13. Contextual Navigation Shortcuts / Quick Actions (Option E)

Upon concluding the generation or editing of a model, the agent MUST include logical shortcuts based on current context. When finishing a new model, the first option MUST be guided review:

```markdown
📌 Suggested next steps:
- [a] (Recommended) Guided review of generated concepts and elements
- [b] Run Architecture Assistant audit ([c])
- [c] Export / update console artifacts ([d])
- [m] Switch active model (select another model)
```

**Dynamic Procedure Listing:**
* **Only if** the active model actually contains declared procedures (e.g. sections `## NN Procedure: ...`), append the following block:
```markdown
📌 Available procedures in model:
- [p1] Execute: <Procedure 1>
- [pn] ... (if the model declares a console procedure, it will appear here as "Generate <Template> Console")
```
* If the model does not declare any procedures, omit the "Available procedures in model" block completely to avoid broken shortcuts or noise.

---

## 14. Workspace Manifest Reconciliation (Self-Registration)

The workspace manifest (`domaiNN_NN.md`, section `# NN kNNowledge`) can drift out of sync with the filesystem: a new Level 3 model is created and nobody adds its entry, or a file is deleted and the manifest entry keeps pointing at a model that no longer exists. The MCP's `sync_domain_manifest` tool reconciles this additively, never destructively:

- Adds a `## NN kNNowledge: <name>` entry (marked with `<!-- nn:auto -->`) for every discovered Level 3 model not yet listed, always at the end of the `# NN kNNowledge` section — never reordering or regrouping existing entries.
- Sets `status:: archived` on an entry the tool itself created (identifiable by `<!-- nn:auto -->`) when its file no longer exists on disk — never deleting it.
- Reactivates (`status:: active`) a previously archived tool-owned entry if its file reappears.
- **Never modifies an entry without the `<!-- nn:auto -->` marker**, leaving it completely intact whether or not its file exists. Every hand-authored entry is untouchable by design.
- Excludes from discovery the manifest itself, any model whose app is `cogNNitive` or `workspace` (in any version — those are provenance logs, not navigation references), and anything outside the reconciliation scope (`backups/`, `archive/`, `specs/`).

**Invocation protocol (mandatory — same pattern as the Change Preview with Diff, §8):**
1. Run first with `dry_run: true` (the default) and inspect `changes` and `diff` in the response.
2. Present the user a natural-language summary of the proposed changes (how many entries would be added, which would be archived/reactivated) before writing anything.
3. Only after the user's explicit confirmation, call again with `dry_run: false` to persist the changes to disk.

```typescript
nn-mcp_sync_domain_manifest({ dry_run: true })
// review result.changes / result.diff with the user before continuing
nn-mcp_sync_domain_manifest({ dry_run: false }) // only after explicit confirmation
```

This is the headless / CLI-equivalent path for actioNN — there is no separate `nn` binary; reconciliation always goes through the existing MCP bridge (`nn-mcp`), like every other tool in this skill.

---

## 15. Synchronizations & Pre-Authoring Refresh

A **Synchronization** is a `## NN Synchronization: <name>` element in `sources/sources_NN.md` that keeps a local copy of an external file or folder (another domaiNN, a shared drive, an `https://` file). It is refreshed only on request: there is no daemon and no session-start scan. This section covers the pre-authoring check and how to author against a mirrored model; the refresh command itself is owned by `nn-sources`.

When authoring or auditing models that rely on a synchronized origin (e.g. an Organization domaiNN mirrored into a Procedures domaiNN):
1. **Detect declarations**: Check whether `sources/sources_NN.md` declares Synchronization elements (`alias`, `origin_uri`, `kind`, `status`).
2. **Pre-authoring refresh check**: Before writing a model that points into a mirror, offer to refresh it:
   > *"This workspace synchronizes an external origin. Would you like to refresh it before authoring?"*
3. **Execution**: Invoke `node ~/.agents/skills/nn-sources/scripts/index.js --sync [alias]`. It lands the origin and prints a ready `propose_changeset` payload (one `comment` change, per-file before/after sha256); apply it through `propose_changeset` + `apply_change`. Nothing is applied by the CLI.
4. **Point at a mirrored element with a `reference` field** whose value is the path form `sources/sync/<alias>/<path>_NN.md@<slug>` (for example `sources/sync/org/organization_NN.md@gerente`). `check_domain` resolves it and reports `REF_ELEMENT_NOT_FOUND` / `REF_MODEL_NOT_FOUND` when the origin renamed or dropped the target. Never edit files under `sources/sync/`; the next refresh replaces them.

---

## 16. Model Procedure & Skill Discovery

Executable procedures and agent skills are content declared dynamically in models and apps (not a fixed catalog in the skill). They are discovered by calling the MCP tools `list_blueprint_procedures` and `list_blueprint_skills`, which transitively walk the `parent_spec` hierarchy and the `includes` composition tree to a depth of 10 levels, reporting a procedure that loses an `id` clash as `shadowed` (never dropped) and deduplicating skills by `name`. With a `path` (a document or scope directory) `list_blueprint_procedures` lists what is visible from that scope: selected and shadowed procedures from the scope chain, the domaiNN root `procedures/` and the bluepriNNt package, each with its slots, fork record and warnings. A skill shipped inside a package under `skills/<name>/SKILL.md` is discovered from disk and returned with `embedded: true` and an absolute `path`; it wins over a same-name frontmatter `skills:` entry.

Additionally, procedures are discovered by reading the `## NN Procedure: ...` sections of the active model and the workspace's `procedures/` folder (predicate: Level 3 documents whose `parent_spec` resolves to the procedures bluepriNNt).

The template console procedure (historically referred to as "master.html", "showroom", or "gallery") generates the canonical interactive console for a model (e.g. `business_console.html`, `procedures_console.html`). A domaiNN console aggregates every model and registered view into one self-contained `domaiNN_console.html` (see `console-architecture`). If the user asks for a "console", "master", "showroom", "gallery", or "visual framework", offer to generate the corresponding canonical console.

---

## 16-bis. Procedure Run Protocol

Canonical owner protocol for discovering and running a procedure. Every other
skill that runs a procedure links here and MUST NOT restate these steps.

### 16-bis.1 Trigger

Run a procedure when the user selects a discovered procedure or names one. If no
source declares the named procedure, report it as unknown — never invent one.
"Run/ejecuta <procedure>" means start a run with `procedure_start` (§16-bis.3):
never execute the steps free-form, from memory or from the document, without a run.

### 16-bis.2 Discovery

Discover candidate procedures from every source: (a) the active model's
`## NN Procedure:` sections, (b) bluepriNNt `procedures:` frontmatter (also via
MCP `list_blueprint_procedures`), and (c) the domaiNN root `procedures/*_NN.md` files.
Discovery does not require an executor tool. List each result with its id and
source; if none is found, say so. When the same name appears in more than one
source, resolve it by precedence: model > nearest scope > ... > root (the domaiNN
root `procedures/`) > bluepriNNt. The bluepriNNt is the floor; the domaiNN root is
more specific. A procedure that loses a clash is reported as shadowed, naming the
winner, never dropped silently. MCP `list_blueprint_procedures` with a `path`
implements this order. The listing returns shadowed entries too: a picker MUST
offer only the entries whose `status` is `selected` (show the `shadowed` ones only
as the explanation of what was replaced).

The `scope::` element field of the procedures bluepriNNt (for example `scope:: internal`)
is unrelated to the `scope: true` frontmatter flag that marks a scope document and to
`fork_of.scope`, the scope path of a forked original. The names coincide; the meanings do not.

### 16-bis.3 Run with the runner tools

A run is recorded by the MCP runner, never walked by hand. Do not derive the step
order, the current step or the next step yourself: the runner folds them from the
run's recorded events.

1. **Start.** Call `procedure_start` with the procedure (an id visible from the
   scope or its `*_procedures_NN.md` path), its `params` (the procedure's `slots`)
   and the `actor`. A missing required slot is refused (`MISSING_REQUIRED_SLOT`):
   ask the user for it. The run is created under `runs/<run>/` and pins
   the procedure's `knowledge_version`.
2. **Read the state.** Call `procedure_state` before every step. It returns the
   current step, what it needs (executor, decision question, command with slots
   substituted, input and output artifacts), the allowed transitions and the
   `procedure_record` actions allowed now. It writes nothing. The built-in `{run}`
   slot always reads as the run id, in the state, an engine `command` and an
   artifact `verify`; never pass it as a parameter.
3. **Record each step in one call** with `procedure_record`: do the work, then
   `complete` the step with its `outcome` (a decision step's answer) and its
   artifact facts in `artifacts` (`[{ fact: validated, field: <artifact slug>,
   value, rev }]`; `produced` and `rejected` too). A `complete` of a step that was
   not started claims it in the same changeset, so no separate `start` is needed.
   Record `input` values read as their own facts. The separate calls (`start`, then
   `artifact`, then `complete`) still work and are equivalent, one changeset each. When several transitions are allowed, the runner
   refuses `AMBIGUOUS_TRANSITION` and lists them: ask the user and pass `next`.
   Use `wait` when the step waits on a person (`start` the step first: `wait` needs
   a started step), `fail` when it fails, `pause`/`resume`
   when the user stops and returns, `cancel` to abandon the run.
   **Loops.** A decision may send the run back (a redraft that returns to its
   review): completing a step whose `next` is a step already walked reopens that
   step and every step after it on the path, in one changeset. They read `pending`
   again with their attempts kept, their outputs read `stale`, and the state's
   current step is the one the loop returned to: start it again (its attempt counts
   on). A loop is bounded by its target's `max_attempts` (3 by default): past it,
   `complete` refuses `LOOP_LIMIT` and writes nothing, already at the decision that
   would send the run back. Tell the user, then take another outcome or `fail` the
   step; never retry the same back-edge. Each pass of a step that declares a required
   output records that output again (`MISSING_OUTPUT` otherwise), even when an
   earlier step already validated it.
4. **Console requests.** A person acting from the console never writes the run: they
   record a Step Request (`start`, `wait`, `complete` or `fail` a step) or a
   `run_start` draft (a new run). A saved console arrives through `import_console`
   (§12), which consumes them for you with `consume=true`. To consume one request by
   hand, list the queue with `procedure_pending` and call
   `procedure_record run=<run> request=<id>` with no `action`: the request names the
   action, and the runner marks it `done`, or `stale` when its step moved since it was
   made, or `rejected` with the reason.
5. **Engine steps** (`executor: engine`) are run with `procedure_record action=run`,
   which executes the step's `command` and records its exit code and file revisions.
   Run one only after the user confirms the command.
6. **Finish.** Pass `finish: completed` on the `complete` of the last step: the same
   changeset closes the run (`close_model`), after which the run is citable evidence
   (`<run>@<event>`). When that completion does not leave the run closable the whole
   call is refused (`CANNOT_COMPLETE`) and nothing is written. A separate
   `procedure_record` `finish` once the state reports `canComplete` still works.
   A review run recorded this way is four changesets: `procedure_start`, then
   `complete` of draft (with its artifact), review (with its outcome) and publish
   (with `finish`).

A refusal writes nothing; read its code, fix the cause and call again. If the
procedure changed after the run started, the run is `drifted`: tell the user and
continue only after `rebase`. Graph diagnostics in the state (a missing slug, an
unknown `next` target, a loop with no guarded branch reported as `CYCLE`) are
reported to the user, never patched around.

### 16-bis.4 Output routing

Write each step's output to the destination the procedure declares (write-once
under `artifacts/`); when none is declared, ask the user before writing. Record it
as an `artifact` fact on the run, and append the `produce_artifact` change that
records the artifact in the domaiNN.

### 16-bis.5 Delegation

When a step declares an NN Tool or an embedded skill, load that skill and let it
run the step (e.g. CLI ingestion → `nn-sources`); do not inline another skill's
commands.

### 16-bis.6 Adaptation

When execution deviates from the declared procedure, capture the deviation and
offer to update the procedure spec.

### 16-bis.7 Active-run banner and record discipline

While a run is active, EVERY reply you send starts with the `banner` field and the
`console_url` deep link returned by the last `procedure_start`, `procedure_record` or
`procedure_state` call, before anything else you say. Put the URL in a fenced code block:
T3 clients drop the `#fragment` of a markdown file link, so a link written as markdown
opens the wrong view. Why: the maintainer may have several runs open, and the banner is the
only thing that tells them which run you are working on. A reply that cannot show the banner
(you have not called the runner yet this turn) calls `procedure_state` first.

Never claim that an action happened in the domaiNN (a step started or completed, an artifact
produced or validated, a field filled, a file written) without the `procedure_record` call
that records it. Why: a run is derived from its recorded events, so an unrecorded action did
not happen as far as the run, the console and the next agent are concerned. If a call was
refused, say so and fix the cause; never describe the step as done.

---

## 16-ter. Designing a Procedure

Canonical owner of how to design a procedure. Other skills and blueprints link here and MUST
NOT restate these rules. They apply to every domaiNN, whatever its subject. Each rule gives
its reason and a tiny example; `validate_procedure` backs most of them with a lint.

1. **Build or update a data object across steps as an `element` artifact filled with
   `fills::`.** A profile, a config or a record that several steps complete is a kNNowledge
   element whose concept declares the fields; each step lists the fields it completes. Never
   a JSON `kind:: file` that several steps edit: the maintainer cannot edit a file in the
   console, and an element is edited field by field. Private data is fine in the domaiNN
   when its repository is private.

   ```
   ### NN Step: Configure the channel
   slug:: configure
   output:: @channel-profile
   fills:: @channel-profile.account, @channel-profile.query
   ```

2. **Every decision with more than one successor labels its branches on itself.**
   `next:: [new → @configure, existing → @export]` (`->` is accepted). The guard lives on the
   edge, never on the target step: `condition::` no longer exists. A precondition is
   `input:: @artifact`, which the runner enforces (`INPUT_NOT_VALIDATED`), never a prose
   guard. A one-line prose precondition that no artifact can express is a `Precondition:`
   sentence in the body.

3. **A one-time setup and a recurring run are two procedures.** A short entry procedure
   chooses and calls the right one with `call::`. Why: a combined procedure makes every
   recurring run walk, or skip by prose, the setup it no longer needs. Selecting among
   existing instances is a decision whose `fills::` sets the reference.

   ```
   select-channel:  pick → (existing | new)  →  call:: export-channel | call:: setup-channel
   ```

4. **Every input artifact is produced on every path that reaches the step.** Otherwise the
   step can start with nothing to read (`INPUT_NOT_ALWAYS_PRODUCED`). A step that lists the
   artifact among its own outputs is exempt; an optional input is `required:: false`.

5. **Run `validate_procedure` after every edit and fix errors AND warnings before handing
   over.** A warning is a design defect the runner will not stop. Codes:

   | Code | Severity | Meaning |
   |---|---|---|
   | `CONDITION_REMOVED` | error | The step still carries `condition::`; move it to an edge label, an `input::` or a `Precondition:` sentence |
   | `UNLABELLED_BRANCH` | error | A step with several successors has an edge with no label |
   | `INVALID_EDGE_LABEL` | error | A label is neither an outcome token nor `@artifact validated` |
   | `UNPRODUCIBLE_LABEL` | error / warning | An artifact label no step produces, or `waiting`/`failed` on an engine step (errors); a token no exit code of an engine step maps to (warning) |
   | `INPUT_NOT_ALWAYS_PRODUCED` | error | An internal input is not produced on every path that reaches the step |
   | `INVALID_FILLS` | error | A `fills::` entry is malformed or names an artifact that is not an `element` output of the step |
   | `EVENT_IS_TASK` | error | An `event` step carries work (`executor`, `command`, `output`, `call`); make it a task |
   | `DUPLICATE_FIELD` | warning | A step repeats a `key::` line; the parser keeps the last one |
   | `FILE_ARTIFACT_MANY_WRITERS` | warning | A `kind:: file` artifact is an output of three or more steps; model it as an element and use `fills::` |
   | `AMBIGUOUS_BRANCH` | warning | Two edges of one step carry the same outcome token; the runner refuses more than one |

   Runtime refusals to expect while running: `INPUT_NOT_VALIDATED` (a step starts before an
   internal input is validated) and `FILLS_INCOMPLETE` (`complete` while a `fills::` field is
   empty).

---

## 17. Context Efficiency: Intent, Slices, Budgets

Every automated call declares its context budget and intent class. Nothing travels "just in case". Diagnostic codes are defined by `validator-robustness` (referenced, not re-specified).

### 17a. Intent declaration (`intent:`) — RESERVED, NOT ENFORCED

> **Status (2026-09-22): not implemented.** `intent` is accepted by `read_knowledge`,
> `validate_knowledge` and `query_units` and is then ignored — no handler reads it,
> so a declared intent does not change what the server returns. The companion
> `override_intent` parameter was removed from the tool schemas entirely; because
> the schemas do not set `additionalProperties: false`, passing it is silently
> dropped rather than rejected. Do not rely on either to change server behaviour.

A call MAY declare one intent — `coach`, `surgical`, `verify`, or `match` — to
record the caller's purpose for humans and for future enforcement:

```yaml
intent: surgical   # coach | surgical | match | verify; advisory only today
```

1. An undeclared intent MUST default to current behavior — omission never breaks
   a call. This holds trivially today, since a declared intent is also a no-op.
2. Work spanning two intents SHOULD declare the broader (more expensive) intent,
   so the recorded purpose stays honest once enforcement lands.
3. Context discipline is therefore the CALLER's responsibility right now: the
   budgets and slice rules in 17b-17c are real obligations on how you build
   requests, not something the server enforces on your behalf.

### 17b. Slice-first reads for surgical work

Surgical work (few elements of one concept) MUST read bounded slices through existing query units and MUST NOT include whole files. No included unit SHALL exceed 150 lines without an explicit slice or recorded override:

1. Assemble surgical context as one concept slice plus schema excerpt: `read_knowledge` with `concept` + `element` + `max_lines` (default 150), and `query_units` with capped projections. A unit over 150 lines included whole, without slice or override, is a caller violation — not a server error.
2. When the needed context spans the cap, record a manual `override_reason` alongside the call; the wider unit MAY then be included.
3. Honor the `truncated` flag: when set, the slice is partial — narrow the query instead of widening the read.

### 17c. Differential verify prompts

`verify` prompts MUST carry only outcome data and MUST NOT embed full logs or rendered artifacts; full logs remain on disk by path reference:

1. Build the prompt from `validate_knowledge(baseline_path)` as `{ exit, new_errors, verdict, log_path }` — exit status plus errors new against the baseline only.
2. A clean run carries the verdict only; historical errors are never re-explained.

### 17d. Per-intent budgets and measurement

| Intent | Budget rule |
|---|---|
| `coach` | SHALL be few calls but MAY consume up to half the session budget |
| `surgical` / `verify` | SHALL form the majority of calls at a fraction of the cost each |
| `match` | MUST NOT carry raw sources |

---

## Core Rules

1. **Strict Meta-template:** Level 2 apps define primitives in the body (`# NN Concept Definition`). NEVER put `concepts: [...]` or `fields: [...]` in the Level 2 YAML frontmatter.
2. **Unified NN syntax:** Use `# NN <Concept>`, `## NN <Concept>: <Element>`, `key:: value`. Do not use obsolete `_NN` bullets or ````yaml` code blocks.
3. **Up-to-date Evidence:** every derived change carries `evidence::` with a domaiNN-relative path written in full (binaries through their sidecar), anchored to a knowledge unit (`@<unit>`); no `src-xxx` IDs, no `#L...` line ranges, no `staging/` buffer.
4. **Change Preview with Diff:** Show a natural-language summary before applying any MCP mutation.
5. **Architecture Assistant Mode:** In the `[c]` audit, explain business/functional risks and offer 1-click fixes.
6. **Contextual Shortcuts:** End every response by offering 2-3 suggested next actions (Quick Actions).
7. **Full MCP Delegation:** Query types, schemas, and validation from the `nn-mcp` server; do not guess or duplicate the grammar.
8. **Index Block Scope (`# NN index`):** The `# NN index` is reserved exclusively for workspace manifest documents (`domaiNN_NN.md` / `index.md`) and Level 2 templates (defining the taxonomy hierarchy of Concepts). Level 3 domain data models (`kNNowledge/*_NN.md`) MUST NOT contain a root `# NN index` block; navigation in Level 3 models is derived dynamically from Concept and Element headings.
9. **Address syntax in references:** In every reference field (`type:: reference`), the value MUST be an address: `@<slug>` for a same-document target, or `<hierarchical-id>@<slug>` across models. Titles, bare names and the removed `[[Element]]` form are forbidden there; prose WikiLinks remain display text.
10. **Element descriptions in prose:** The description/explanation of an element in a Level 3 model must NEVER be written as a `description::` field. It must always be free-form Markdown prose below the `key:: value` field list, separated by a blank line.
11. **Active Model Selection Gate:** Never perform editing, validation, audits, console export, or model procedure execution without a validated active model in context. Run workspace discovery first if none is set.
12. **Dynamic Quick Actions:** Only list procedure shortcuts in next steps if the model contains declared procedures.
13. **Free-form Tags (`tags::`)**: When the Level 2 app declares a Field named `tags`, any Element or Concept may carry `tags:: [tag1, tag2]` for free-form categorization without a Marker Definition. Multi-value syntax requires brackets `[...]`. Agents use this Field to filter and scope actions (console token `tags:<x>`).
14. **Step 0 Schema Integrity Gate (MANDATORY)**: Always verify that `parent_spec` resolves cleanly before diagnosing or repairing child element fields, matrices, or references. If unresolved, halt and resolve schema reachability first.
15. **Mechanical Linting & BOM Encoding Sanitization**: Always enforce UTF-8 without BOM (`\uFEFF`), detect and disambiguate heading/slug collisions, and enforce clean frontmatter.

---

## Mechanical Linting & Upgrade Playbook

Deterministic instructions for identifying and mechanically repairing legacy syntax, corrupted encodings, and obsolete structural patterns:

1. **BOM Encoding Sanitization**:
   - Detect files containing UTF-8 Byte Order Marks (`\uFEFF` / `0xFEFF`).
   - Strip leading BOM characters upon reading and saving, strictly enforcing UTF-8 without BOM.
2. **Obsolete Level 3 `# NN index` Removal**:
   - The `# NN index` heading is reserved exclusively for workspace manifest documents (`domaiNN_NN.md` / `index.md`) and Level 2 templates, NOT Level 3 domain data models (`kNNowledge/*_NN.md`).
   - When linting or refactoring Level 3 models, remove any root `# NN index` navigation blocks. Navigation in Level 3 models is derived dynamically from Concept headings (`# NN <Concept>`) and Element headings (`## NN <Concept>: <Element>`).
3. **Heading and Slug Collision Detection**:
   - Detect duplicate `## NN <Concept>: <Element>` headings within a model file that yield identical slugs (e.g. `## NN Person: Alice` and another `## NN Person: Alice`).
   - Prompt the user for disambiguation or rename duplicate elements deterministically using `nn-mcp_apply_change` (`rename_element`).
4. **Frontmatter Standardization**:
   - Ensure Level 3 frontmatter contains only valid metadata: `knowledge_version`, `parent_spec: { name, url }`, `title`, and optional workspace/lineage tags.
   - Remove forbidden legacy frontmatter structures such as `concepts: []` or `fields: []` embedded in YAML frontmatter.

---

## Generating the Index Block (Level 2 Templates & Workspace Manifests)

### Fundamental Rule

The `# NN index` defines the **navigation** hierarchy between Concepts in Level 2 templates or between Models in workspace manifests. Elements do NOT
appear in the index — they are discovered by expanding a Concept in the sidebar tree.

### Correct Format (Level 2 Template)

```markdown
# NN index
* [[Market]]
  * [[Stakeholders]]
  * [[Segments]]
* [[Solutions]]
  * [[Offerings]]
  * [[Features]]
* [[Finance]]
  * [[Revenue]]
  * [[Costs]]
```

### INCORRECT Format (mixes Concepts and Elements)

```markdown
# NN index
* [[Market]]
  * [[Stakeholders]]    ← Element, does NOT belong in the index
    * [[John Doe]]       ← Element of Stakeholders, does NOT belong in the index
  * [[Segments]]        ← Element, does NOT belong in the index
```

### Automatic Generation (Level 2)

When creating or editing a template, the agent must:

1. **Read the template** (`get_blueprint`) to obtain the defined Concepts
2. **Identify root Concepts** (first level of the index)
3. **Identify sub-Concepts** (if the app has hierarchies)
4. **Generate the index** listing ONLY Concepts, NOT Elements
5. **Validate** with `validate_blueprint` that the index contains no Elements

### Elements↔Concepts Relationship

In Level 3 data models, Elements relate to their Concepts by:

1. **Section structure:** `## NN <Concept>: <Element>` declares that Element belongs to that Concept
2. **Reference fields:** `location:: @dining-room` (a same-document address, `<hierarchical-id>@<slug>` across models) establishes relationships between Elements
3. **Matrices:** Matrices cross Elements from different Concepts

NEVER by hierarchy in a Level 3 index.
