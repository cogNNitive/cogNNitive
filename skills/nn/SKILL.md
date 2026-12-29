---
name: nn
description: Primary Front Controller, ecosystem entry point, job loop menu ([s] Sources, [k] kNNowledge, [r] Review/Artifacts, [p] Procedures, [h] Help, [x] Cancel), system governance, and preflight readiness gate. Also the entry point for updating or installing the cogNNitive installation itself (profile install, skills-manager.js status first). Triggers: /nn, NN, nn, cognnitive, cognitive, start, router, update cognnitive, install cognnitive, "I want to use https://blueprints.cognnitive.com/<name>".
disable-model-invocation: false
version: "V_3-5-0"
last_updated: 2026-12-17
license: MIT
compatibility: opencode, claude-code, cursor, any agent supporting skills
metadata:
  source_type: original
bundled_blueprints: []
---

# nn Front Controller

The primary interactive entry point and front controller for the cogNNitive ecosystem.

---

## 0. Activation Contract

Activates whenever the user types `/nn`, `/start`, mentions `cognnitive`, `cogNNitive`, or begins an interactive session in a cogNNitive domain workspace.

---

## 1. Environment Readiness (Domain State Probe Gate)

Upon activation, `nn` executes the fast local domain probe as the **sole gate owner** for the session:
```bash
node skills/nn-preflight/scripts/domain-probe.js --workspace-dir . --json
```

The probe deterministically returns:
- **Preflight status**: Checks node version, MCP server availability, and workspace integrity. Exit code 1 indicates non-blocking actionable warnings (surfaced to user without halting the session).
- **Domain state counts**:
  - `sources.pending_count`: unnormalized raw files in `sources/import/`
  - `knowledge.count`: compact kNNowledge documents in the canonical `kNNowledge/` folder
  - `procedures.domain_count` & `procedures.blueprint_count`: available executable procedures
  - `runs`: the run radar, read from files (a hint; `procedure_state` is the authority) —
    `open_count`, `paused_count`, `waiting_count` (open runs with a step waiting on a person),
    `pending_requests` (Step Requests nobody consumed), `filed_run_requests` (run starts and
    handoffs a person filed under `changes/`) and `items` (one entry per open or paused run)

### Catch up before the menu

When `runs.pending_requests > 0` or `runs.filed_run_requests > 0`, a person worked in the
console without you. Say so in one line and offer to catch up first (`nn-procedures` §2.1:
`import_console`, then `procedure_state` for each open run) before showing the menu.

---

## 2. Job Loop Navigation Menu

`nn` organizes workspace operations into a continuous, job-oriented loop:

```
[s] Sources  ───►  [k] kNNowledge  ───►  [r] Review/Deliverables  ───►  [p] Procedures
```

### Recommendation Logic
The `(Recommended)` tag is dynamically assigned to the first actionable stage based on the probe results:
1. If `runs.open_count > 0` and (`runs.waiting_count > 0` or `runs.pending_requests > 0`) → `[p] (Recommended)`: a run is waiting for you or has requests to consume.
2. Else if `sources.pending_count > 0` → `[s] (Recommended)`
3. Else if `knowledge.count > 0` → `[k] (Recommended)`
4. Else (empty workspace) → `[s] (Recommended)`

### Menu Structure
```text
[s] (Recommended) Sources — Ingest, scan, normalize, or refresh sources (<N> pending)
[k] kNNowledge — Create, author, validate, or audit kNNowledge (<N> documents)
[r] Review & Deliverables — Generate/preview dashboards, sites, consoles, reports
[p] Procedures — Discover and execute domain & blueprint SOP procedures (<N> available, <N> runs open)
[h] Help & Documentation — Explore blueprints catalog, specs, guides, and the capabilities catalog
[x] Cancel / Exit
```

### Help Capabilities Catalog
`[h] Help` lists the platform capabilities, including **Synchronizations** - keep a local mirror of an external file or folder up to date with an explicit `node skills/nn-sources/scripts/index.js --sync [alias]` (no daemons, no background process, no session-start scan). See `nn-sources` for the instruction.

---

## 3. Unified Procedure Catalog (Multi-Scope Execution)

When the user selects `[p]` or requests procedure execution, `nn` aggregates available procedures across three distinct scopes:

1. **Model Scope** (`[model]`): Procedures declared inline or attached to active kNNowledge documents.
2. **Blueprint Scope** (`[blueprint]`): Attached SOPs declared in the parent blueprint's `procedures/` folder (discovered via MCP `list_blueprint_procedures` or local `specs/bluepriNNts/<name>/procedures/`).
3. **Domain Scope** (`[domain]`): Global workspace procedures located in `procedures/`.

### Precedence & Disambiguation
If duplicate procedure names exist across scopes, precedence is:
$$\text{Model Scope} > \text{Domain Scope} > \text{Blueprint Scope}$$
The bluepriNNt is the floor: the domaiNN root `procedures/` (Domain Scope) outranks it, and any nearer scope outranks the root, so the full order is model > nearest scope > ... > root > bluepriNNt. A procedure that loses a clash is shown as shadowed, never dropped (see the Procedure Run Protocol in `nn-procedures`). `list_blueprint_procedures` returns shadowed entries too, so the picker offers only the entries whose `status` is `selected`.
Each option displays its origin badge (e.g. `[p1] Extract Key Risks [blueprint:business]`).

### Open runs first
Before the catalog, list the runs the probe reports as open or paused (`runs.items`), with the
step waiting on a person, and offer to resume one: `procedure_state`, then continue.

### Menu actions run as procedures
When a menu action matches a shipped procedure, start it with `procedure_start` instead of
walking the work in prose, so the action is recorded, shows the run banner and links to the
console. The intent-to-procedure table lives in `nn-procedures` §3 (for example `[s]` ingestion
→ `ingest-document-sources`, `[k]` create a model → `create-knowledge-model`). A workflow
no procedure covers stays a conversation.

### Execution Owner
Once a procedure is selected, execution follows the canonical Procedure Run Protocol in
`nn-procedures` §5; `nn` routes the intent to that owner and does not execute steps from its
own text. Do not restate the protocol here.

---

## Updating the cogNNitive installation

When the user asks to update or install cogNNitive itself (skills, bluepriNNts, nn-mcp,
console assets), the target is the profile installation under `~/.agents/`, and the
manifest `https://cognnitive.com/use/manifest.md` is the source of truth for what it should
hold. A git clone of the cogNNitive repository is a development checkout, not the installation:
updating it changes nothing the agent runs.

1. Run `node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js status` (read-only)
   and report pinned vs installed.
2. Only after the user gives consent, run
   `node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js bootstrap --yes`.
3. Re-run `status` to confirm.

The full flow (install, update, external skills) lives in `/nn-skills-lifecycle`, which the user
invokes; it is not model-invocable.

## Using a published bluepriNNt

When the user says `I want to use https://blueprints.cognnitive.com/<name>`, fetch
`https://blueprints.cognnitive.com/<name>/use.md` and follow its steps in order: check the
installation with `skills-manager.js status`, follow https://cognnitive.com/use first if cogNNitive
is missing, install the package with consent with the command `use.md` gives (`install --blueprint
<name>` for a curated package, `install --blueprint-url <address>` otherwise), pick a new or
existing domaiNN, run `hydrate_blueprint`, and open the console.

---

## 4. System Governance & UX Protocol (MANDATORY)

<!-- generated:shared-rules (source: scripts/skill-shared-rules.md; run node scripts/build/build-skill-shared-rules.mjs) -->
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
<!-- /generated:shared-rules -->

### Provenance Capabilities (change-based)

A unit carries no provenance of its own: its origin, history and drift are derived from the
applied changes. Surface these capabilities when the user asks where a value came from or what
produced an artifact:

- `read_lineage` — the computed lineage view (`sources`, `models`, `artifacts`, `changes`,
  `edges`, `diagnostics`); read-only, `focus`/`scope` narrow it. It is paginated: the default
  call returns `totals` and the first page of each section, never the whole view. Read
  `totals` first; to read more of one section, call again with `section` and that section's
  `next_cursor` as `cursor` until `next_cursor` is null. Never conclude an item is absent
  from a first page alone.
- `resolve_sources` — the evidence of the last applied change of a unit (field, body or cell),
  each entry carrying its `changeId`.
- `produce_artifact` — the change that records an artifact a producer wrote (`curate-csv` and
  `converge` print a ready payload); without it the projection reports
  `ARTIFACT_WITHOUT_RECORD`.
- `update_element_text` — the only writer of an element's prose body (`from::` the current
  prose, `to::` the new one); `update_field` on `description` is refused.

Both the persisted record and the reserved source-field authoring syntax were removed
in favour of the applied changes.

### nn-specific additions

5. **Session Language Coherence**:
   - Maintain the user's active conversation language across all prompts, responses, and menus throughout the session.
6. **Business User Abstraction Guard**:
   - Suppress internal engine plumbing (e.g. AST roles `catalog` vs `knowledge`, raw SHA-256 hashes, LF/CRLF warnings, or non-blocking provenance warnings) when interacting with business or domain users.
   - Communicate progress in terms of domain value: number of concepts modeled, key elements extracted, matrices crossed, and links to the generated HTML console.
7. **End-to-End Optimistic Execution**:
   - For standard greenfield setups (e.g. "I want to use cogNNitive in this folder and model from document X"), proceed through the standard setup pipeline optimistically (bootstrap -> import -> scaffold -> model -> render console) without interrupting the user with single-letter menus at every sub-step.
8. **Console Links (MANDATORY)**:
   - Whenever you name the console or refer to any knowledge unit (element, kNNowledge document, concept, field, procedure, run, source, view), include a console link with a deep link to that unit in the same reply, every time, as a URL in a fenced code block (a markdown `file:` link loses its `#…` in some clients). Load `nn-navigation` for the link forms, how to get a unit's id, and how the domaiNN and its console are structured.
