---
name: nn-sources
description: "Bootstrap projects, scan raw documents, normalize them into citable sources with mandatory sidecar provenance, and record every artifact through a `produce_artifact` change. Includes document ingestion, format conversion (txt, md, csv, json, docx, pdf, xlsx), source convergence and impact checks. Procedure execution is owned by the canonical protocol in nn-innfo; this skill links to it instead of restating it. Triggers: sources, scan documents, document ingestion, normalize, sidecar, provenance, lineage, markdown conversion, project bootstrap"
version: "V_3-5-7"
last_updated: 2026-11-12
empty_sections_mode: "ask-per-section"
license: MIT
metadata:
  source_type: "integrated"
  source: "https://github.com/cogNNitive/cogNNitive/tree/main/skills/nn-sources"
  installed_at: "2026-08-02"
bundled_blueprints: []
---

# Skill: nn-sources

## 0. Activation Gate
Execute the canonical activation gate defined in `nn-preflight` (session greeting + deterministic preflight integrity check). If already executed by `nn` in the current session, skip duplicate preflight execution.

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
4. **3-title prompt**: on close, present 3 suggested titles plus a manual entry
   option `[m]`, e.g. `[1] user-auth-design`, `[2] api-gateway-refactor`,
   `[3] telemetry-setup`.
5. **Finalize**: rename the file to `conversations/YYYY-MM-DD_<slug>.md`, set the
   frontmatter `title` to the chosen title, `status: completed`, and `ended_at`
   to the ISO 8601 completion timestamp.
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

## Mandatory Canonical Toolchain for Normalization (No Manual Parsing Bypass)

1. **NEVER manually calculate SHA-256 hashes**, handcraft converted markdown tables, or manually edit source frontmatter to bypass layout mismatches.
2. When updating or refreshing a single source file, always use the atomic command: `node scripts/index.js --normalize-file "<source-path>" --src "<project-dir>"`. To cognitivize a file or a whole folder in place, use `node scripts/index.js --cognitivize "<file-or-dir>" --src "<project-dir>"` (recursive; skips sidecars and `staging/`).
3. The canonical toolchain guarantees write-once handling (imports, promotions and generated artifacts never overwrite: changed bytes add a new UTC-suffixed family member, identical bytes are deduplicated), sidecar refresh when a raw file's bytes change, and downstream `[IMPACT WARNING]` audits.

This skill enables the agent to interactively guide the user through document ingestion, normalization, and transformation.

---

## Interaction Flow for Agent Execution

### 1. Project Initialization & Bootstrap

Initialize workspace directories optimistically with Informative Grace:
1. **Source Folder**: Detect or resolve original source files (`sources/import/` or specified source path).
2. **Project Name & Destination**: Standard location (recommend `%USERPROFILE%\Documents\_NN\[project-name]`).
Announce: *"Inicializando estructura de workspace estándar en `[destination]/[project-name]`. Voy a avanzar con esta preparación; si querés cambiar el nombre, ubicación o interrumpir, avisame antes de empezar."*
Proceed directly to create required directories without blocking.

#### Standard Workspace Directory Layout

Every project workspace MUST adhere to the following structure:

```
[project-name]/
├── AGENTS.md             # Workspace agent entrypoint (Session Start -> nn)
├── sources/
│   ├── import/           # The only raw-import location (PDF, DOCX, CSV, TXT, JSON, HTML...). Each raw file is
│   │                     # cognitivized in place: a co-located sidecar sits next to it, e.g.
│   │                     #   sources/import/clientA/report_20261001T101500Z.pdf
│   │                     #   sources/import/clientA/report_20261001T101500Z.pdf_sidecar_NN.md
│   └── conversations/    # Promoted transcripts (<slug>_<UTC stamp>.md, full transcript only) + their sidecars.
├── conversations/        # Workspace root: raw session interaction transcripts (YYYY-MM-DD_<slug>.md).
├── artifacts/            # Every generated output (deliverables, reports, dashboards, curated CSVs). Write-once:
│                         # each output is a new UTC-suffixed family member, e.g. artifacts/curated/prices_20261001T101500Z.csv.
├── staging/              # Scratch (extraction buffers such as Whisper SRTs or raw OCR). Created on demand; never scanned or cited.
├── assets/               # Binary / media attachments referenced by model elements
│                         # (image/file/video/audio fields). Not a copy of sources/.
├── kNNowledge/               # Structured semantic iNNfo Level 3 models (*_NN.md)
└── procedures/           # Reusable transformation procedure specs (*_procedures_NN.md)
```

> [!NOTE]
> **Workspace AGENTS.md Scaffolding**: During workspace initialization (`bootstrapProject`), an `AGENTS.md` file is automatically scaffolded at the workspace root if not already present. It directs AI coding agents (Cursor, Claude Code, OpenCode, Codex, Antigravity) to immediately invoke `nn` at session start. Pre-existing `AGENTS.md` files are preserved intact without destructive overwrite.

> [!NOTE]
> **No root `index.md`**: the workspace root index was retired (#225). The parser never read it as an entrypoint, and the canonical index is the `# NN kNNowledge` block inside `domaiNN_NN.md`. `nn-sources` no longer writes a root `index.md`.


**Cognitivize in place.** Folders are write destinations; a file's role comes from its name. There is no mirror tree: the scanner (`--scan`) walks `sources/import/` and `sources/conversations/` recursively, and for every raw file without an up-to-date sidecar it writes a co-located `<file>.<ext>_sidecar_NN.md` through the one core operation `cognitivize` (the same one behind `--cognitivize <file|dir>` and the MCP `cognitivize` tool). The raw file is never moved, renamed or rewritten. Change detection uses the sha256 of the raw bytes recorded in the sidecar: when the bytes change, `--scan` refreshes the sidecar in place (no snapshot is taken), and the downstream `[IMPACT WARNING]` audit runs. Imports (`--import-url`, `--sync`) and conversation promotion are write-once: they never overwrite, a changed external file lands as a new UTC-suffixed family member (`<stem>_<YYYYMMDDTHHmmssZ>.<ext>`) and identical bytes are deduplicated. Files you drop into `sources/import/` by hand keep their names (unsuffixed family members). Retired layouts (the old normalized mirror, archive, export and original folders) are never read or written by the runtime; an old domaiNN is upgraded with `nn-update` (see §2i). When a raw file disappears from disk, its sidecar is reported as an orphan warning and preserved; nothing is deleted without explicit user consent (`--unlink`, `--gc`), and a non-interactive `--scan` never mutates anything (Zero Unilateral Mutation).

Then run:
```bash
node scripts/index.js --src "<source-folder>" --dest "<destination-parent-folder>" --name "<project-name>"
```

---

### 2. Capability Scan & Source Ingestion Protocol (MANDATORY)

#### 2a-1. Cognitivize `sources/import/` in Place and Raw Media

**Primary raw files live in `sources/import/`. The tool never moves, renames, or deletes anything there; it reads the raw bytes and writes a co-located sidecar next to each file.**

1. **Check if `sources/import/` exists** inside the project directory. If not, ask the user and create it: `mkdir sources/import`
2. **Copy files into `sources/import/`** (preserve originals in-place; DO NOT move or delete user files without consent). The user may organize subfolders freely — sidecars simply sit next to their raw file, so no structure is mirrored anywhere. Files placed by hand keep their names; files brought in by `--import-url`, `--sync` or conversation promotion are written write-once with a UTC suffix.

> **⚠️ Import Guard Rule (`--scan`)**: before a raw file is normalised, `--scan` runs two guards over the incoming source. The **duplicate guard** classifies it against the sources already in the domaiNN: the same raw bytes (or the same normalized body) is an *exact* duplicate, and a text-native subject whose structural similarity reaches `0.5` is a *near* duplicate. The **history guard** searches `conversations/` and `sources/conversations/` for prior handling of the same file name, stem or path. When either one flags the file, **ask before anything is written**:
>
> ```
> Import guard: sources/import/report_q3_copy.md is a duplicate of sources/import/report_q3.md
>   [a] (Recommended) Reuse the existing source (import nothing)
>   [b] Adjust the existing source (normalise this one and reconcile)
>   [c] From scratch (keep this as its own source)
> ```
>
> - **Reuse** writes nothing: the raw file stays where it is and the existing source is cited.
> - **Adjust** normalises the incoming file and reconciles the pair: the shorter path stays canonical and the new member is recorded as its alias when the bytes are identical.
> - **From scratch** normalises the incoming file as an independent source and ignores the prior one.
>
> A non-interactive `--scan` cannot ask, so it applies the deterministic default — *reuse* for an exact duplicate, *adjust* for a near duplicate or a prior handling — and prints the decision per flagged file. An up-to-date source (sidecar sha256 matches the raw bytes) never reaches the guards. `--cognitivize` and `--normalize-file` name one file explicitly, so they do not run the guards: use them to normalise after choosing *adjust* or *from scratch*. There is no editor half to this guard; it lives in the scan path and in this procedure only.

3. **Raw media (audio/video/images)**:
   `.mp3`, `.wav`, `.png`, `.jpg` and similar files are not converted by the scanner: `--scan` reports them as skipped (needs manual action) and `nn-preflight` lists un-transcribed media as informational `raw-media`. To make the content citable, place a transcript or description as a text source (`.txt`, `.md`, `.srt`, `.vtt`...) in `sources/import/` and cognitivize it. Raw media is kept untouched; no automatic same-stem pairing exists.
4. **Sidecar with Origin-Metadata Frontmatter**:
   Every raw file that is cognitivized gets a sidecar `<file>.<ext>_sidecar_NN.md` (`level: 3`, `parent_spec` naming the `sidecar` bluepriNNt). `cognitivize` is the only writer: it owns `source_file`, `sha256` (of the raw bytes), `size_bytes`, `source_format`, `normalized_at` and, when a converter ran, `normalized_by`. A re-run with unchanged bytes writes nothing (`unchanged`); changed bytes rewrite the sidecar in place (`refreshed`). The body is present only for binary sources:

```yaml
---
# 1. Origin metadata (where this Source came from) — owned by `cognitivize`
level: 3
parent_spec:
  name: sidecar
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sidecar/spec_NN.md"
source_file: "sources/import/interview_transcript_20261001T101500Z.pdf"
sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
size_bytes: 1048576
source_format: "pdf"
normalized_at: "2026-10-01T10:15:00Z"
normalized_by: "traNNsform v1.0.0"
# sources: [kNNowledge/x_business_NN.md]   # Optional: upstream of the subject (e.g. a curated CSV declares its raw file here)

# The keys below are optional descriptive metadata carried from the import or a raw .md frontmatter
# 2. Canonical Identity of THIS Document (Self BibTeX & PID)
canonical:
  title: "Strategic Vision and Market Positioning 2026"
  author: "Jane Doe"
  year: 2026
  doi: "10.1145/3290605.3300233"
  bibtex: |
    @misc{doe2026strategic,
      author = {Doe, Jane},
      title = {Strategic Vision and Market Positioning 2026},
      year = {2026}
    }

# 3. External works this Source cites (Primary vs Secondary)
cited_works:
  - id: "porter1985"
    citation: "Porter, M. E. (1985). Competitive Advantage."
    doi: "10.1002/smj.4250060308"
    is_primary: true
---
```

5. **Catalog Registration in `sources_NN.md` (SSOT Separation & Progressive Disclosure)**:
   Whenever a source is ingested or refreshed, the agent registers or updates its catalog entry in `sources_NN.md` conforming to `iNNfo/specs/bluepriNNts/sources/spec_NN.md`:
   ```markdown
   ## NN Source: <Title or Identifier>
   type:: local_file
   origin_uri:: sources/import/<file>
   raw_path:: sources/import/<file>
   format:: <pdf|docx|html|md|json|csv|audio|xlsx|repo>
   summary:: <Mandatory concise 1-2 sentence semantic summary of the source contents>
   tags:: [<tag1>, <tag2>]
   status:: ready
   source_model:: sources/import/<file>_sidecar_NN.md
   ```
   Sidecars maintain SSOT physical and cryptographic metadata (`sha256`, `source_file`, `normalized_at`, `normalized_by`), while semantic metadata and summaries reside in `sources_NN.md` to support Tier 2 zero-I/O querying.

> **⚠️ Partial Extraction Rule (`status:: error`)**: a conversion can produce a body that is not the document's content — an anti-bot / JavaScript wall (`Checking your browser…`, `Client Challenge`, `Enable JavaScript`, `disable any ad blockers`), a body that is empty, or one too short to be the document. The scan reports it as `✅ Processed (Partial)` together with the reason, the sidecar is still written (so the source stays citable), and its catalog entry uses the **existing** `status:: error` value together with the console's `(Partial)` note. There is deliberately **no** `partial` status value: the signal is advisory, never a blocker, and re-ingesting the page normally clears it. A **zero-byte** subject is different: it is refused outright as `⚠️ Skipped` with a `zero-byte subject` reason, and no sidecar is written for it.

> **⚠️ Staging Buffer Rule (`staging/`)**: Intermediate dumps from extraction tools (Whisper SRTs, raw OCR text) live temporarily in a `staging/` folder. Any `staging` path segment is strictly ignored by scanners, `--cognitivize` on a directory, the lineage projection and models, and write-once rules do not apply to it. `staging/` is **NEVER a valid citation target** (a citation into it reports `KU_EXCLUDED_PATH`: scratch, not missing).

> **⚠️ Citation Rule**: There is no `source_id`/`src-NNN` system and **no implicit path prefix**: a citation path is domaiNN-relative, written in full. Downstream Level 3 models reference sources directly by path and `@` anchor via `evidence:: sources/import/<file>.md@## <Heading>` (CSV row/col: `sources/import/<file>.csv@RowID&col`; JSON Pointer: `sources/import/<file>.json@/items/0/name`, RFC 6901, starting with `/`, a literal `&` written `%26`; or file-level citation by model id `<model-id>`; multiple values use list syntax: `evidence:: [sources/import/a.md@## Intro, sources/import/b_20261001T101500Z.pdf_sidecar_NN.md@## Summary]`). Binary raw files cannot be cited directly: cite the binary's sidecar (citing `x.pdf@...` reports `KU_BINARY_TARGET` and suggests `x.pdf_sidecar_NN.md@...`). Line numbers are prohibited; heading text anchors, CSV row keys or JSON Pointers are mandatory.

> **Heading anchors use the human-readable heading text** (`@## Visión`) — the same rule the iNNfo editor and `@cognnitive/nn-core` use.

#### 2a-1b. Cognitivize a File or a Folder (`--cognitivize`)

`--cognitivize` makes any file in the domaiNN citable without moving it:

```bash
node scripts/index.js --cognitivize "<file-or-dir>" --src "<project-dir>"
```

- Accepts a path inside the domaiNN (a file, or a directory processed recursively). Sidecars, other `_NN.md` documents, `staging/` and dot entries are skipped; a path outside the project is rejected.
- Injects the skill's converters (`lib/normalizer.js`) as the normalizer, so binaries (PDF, DOCX, XLSX) get a normalized body in their sidecar. `--scan` runs the same per-file operation over `sources/import/` and `sources/conversations/`, so the two always produce the same sidecar.
- Re-running on unchanged bytes writes nothing; changed bytes refresh the sidecar in place. The raw file is never modified.
- The nn-mcp server exposes the same operation as the `cognitivize` tool for `md`, `csv` and `json` files only; for a binary it returns the non-throwing status `requires-cli` and writes nothing, so run the CLI for those.

#### 2a-2. Dynamic Sources & Impact Checking (`--check-impact` / `--normalize-file`)

When an existing source file is modified in `sources/import/`, its SHA-256 hash changes:
1. **Automatic Sidecar Refresh & Scan Warning**: `--scan` finds the stale sidecar (its `sha256` no longer matches the raw bytes), refreshes it in place (no snapshot, no archive copy), and immediately audits downstream models in `kNNowledge/`. If any model citation (`evidence:: [sources/import/file.md@## Heading]`) points to an altered or removed section, an `[IMPACT WARNING]` is printed to the console. Sources that arrive as a new write-once family member (a re-import) keep the earlier member's bytes and sidecar intact, so citations to it stay valid; the impact checker then advises that a newer member exists.
2. **Atomic Single-Source Refresh Command**:
   To refresh a single file without a whole-workspace scan:
   ```bash
   node scripts/index.js --normalize-file "<source-path>" --src "<project-dir>"
   ```
   - Cognitivizes just that file in place (the same operation as `--scan` and `--cognitivize`), audits downstream citations for `[IMPACT WARNING]` with the updated source entry.
   - There are no layout flags: sidecars are always co-located with their raw file.
3. **On-Demand Audit Command**:
   ```bash
   node scripts/index.js --check-impact --src "<project-dir>"
   ```
   Inspects every Level 3 model in `kNNowledge/`, parses the `evidence` of every applied change, and verifies that the cited file exists (a domaiNN-relative path) AND that the cited anchor (`@## Heading`, `@RowID&col` or a JSON Pointer) is present. Reports errors for drifted or missing anchors along with fuzzy suggestions for closest matching headings. Exits non-zero if drift errors are detected.

#### 2a-3. Synchronizations (`--sync [alias]`)

A domaiNN can keep a local copy of an external file or folder, refreshed only when asked (no daemon, no background process, no session-start scan).

1. **Declare it in the sources catalog `sources/sources_NN.md`** (scaffolded by `init_domain`):
   ```markdown
   ## NN Synchronization: Organization
   alias:: org
   origin_uri:: D:/Shared/Organization
   kind:: folder
   state:: active
   ```
   `alias` is a slug (`SYNC_ALIAS_INVALID` / `SYNC_ALIAS_DUPLICATE` otherwise), `kind` is `file` or `folder`, `state` is `active` or `paused`. An `https://` `origin_uri` is allowed for `kind: file` only.
2. **Refresh on request**:
   ```bash
   node scripts/index.js --sync [alias] --src "<project-dir>"
   ```
   Without an alias every `active` Synchronization is refreshed (a `paused` one is skipped) and mirrors without a declaration are removed. The origin is only read, never written; an origin inside the consumer, or the consumer inside the origin, is refused.
3. **Where things land**:
   - Models (`_NN.md` files the origin itself would discover) are mirrored in place under `sources/sync/<alias>/<origin-relative path>`; a file that vanished at the origin is deleted from the mirror. Never edit a mirror by hand.
   - Every other file of a plain folder or a URL becomes a write-once member under `sources/import/<alias>/<origin-relative dir>/` (`<stem>_<YYYYMMDDTHHmmssZ>.<ext>`), cognitivized in place; its sidecar records `synchronization`, `origin_uri`, `origin_path` and `retrieved_at`. Identical bytes are deduplicated and changed bytes add a new member, so existing citations stay valid. A domaiNN origin (`<origin>/domaiNN_NN.md`) contributes models only.
4. **Record the refresh**: when something changed the CLI prints a ready `propose_changeset` payload (one `comment` change, `target: sources/sync/<alias>`, `evidence: decision`, per-file `path before -> after` sha256). Apply it through `propose_changeset` + `apply_change`; the CLI never writes `changes/`. No difference means no payload. An unreachable origin keeps the existing mirror, prints a warning and exits 1.
5. **Consume a mirrored model** with a `type:: reference` field holding the path form `sources/sync/<alias>/<path>_NN.md@<slug>`; `check_domain` reports `REF_ELEMENT_NOT_FOUND` when the origin renames the target. Freeze element slugs at the origin (`migrate-domain.js --freeze-slugs`, see `nn-update`) so references survive title edits.

#### 2a-4. Curating a CSV for Row-Level Citation

A raw CSV is cognitivized in place as it is (bodyless sidecar, the file itself is the citation target). Row-level evidence (`<path>.csv@<row-id>`) require a unique, non-empty key in the CSV's **first column** (the row-id). When the raw CSV does not satisfy that, curate it:

```bash
node scripts/index.js --curate-csv "<path-to-csv>" --key "<column>" [--dedup] --src "<project-dir>"
```

- Moves the `--key` column to the first position (defaults to the first column), validates it, and writes an RFC-4180 CSV as a write-once artifact, `artifacts/curated/<stem>_<YYYYMMDDTHHmmssZ>.csv`, cognitivized in place (its sidecar declares the raw file as upstream via `sources`). The raw file is never modified, and curating unchanged input twice writes nothing new.
- Without `--dedup` it aborts when the key has empty or duplicate values; with `--dedup` it collapses duplicate-key rows (first wins) and drops empty-key rows, reporting both counts.
- Cite a row as `evidence:: artifacts/curated/<stem>_<YYYYMMDDTHHmmssZ>.csv@<row-id>` (or `@<row-id>&<column>` for one cell); the command prints the exact citation to use. The iNNfo editor highlights the cited row when the source pill is clicked.
- The curated CSV is recorded by a `produce_artifact` change whose `evidence` is the raw file, so the citable artifact is tracked together with its upstream.

#### 2a-5. Source Convergence Strategies (`--converge`)

A timestamped source **family** (the snapshot series sharing a filename stem) can
declare how a new snapshot converges into the model, right in the domaiNN
manifest:

```markdown
## NN Source Family: youtube_analytics_monthly
strategy:: upsert
key:: video_id
concept:: VideoMetric
model:: youtube
```

- `cite-only` (default): no convergence; new snapshots are just citable.
- `upsert`: add new keys, **flag** changed values for review.
- `replace-values`: add new keys, **overwrite** changed values on apply.
- `key`: required unless `cite-only` — one single column/field, unique and
  non-empty across the snapshot. Missing/empty/duplicate key aborts with a
  non-zero exit and no proposal.
- `concept`: optional target Concept, needed to emit an apply plan.
- `model`: optional target model slug (the changeset `target`), needed to emit an apply plan.

Produce a read-only proposal (never writes `sources/` or the model):

```bash
node scripts/index.js --converge <family> [--json] [--src <project-dir>]
```

- Compares the two newest members of the family (`<family>_<UTC stamp>.csv|json`,
  ordered by name) under `sources/` and prints added / changed / removed keys.
- Removed keys are **flag-only** — never deleted.
- Reuses the convergence state in `.cognnitive/watch-digest.json`: an `ignore`d item is not re-proposed.
- **Idempotent**: an already-applied proposal (or identical snapshots) yields an
  empty proposal.

Add `--plan` to emit ONE `nn-mcp_propose_changeset` payload (requires
`concept::` and `model::`): `operations` holds one `add_element` per new key and one
`update_field` per changed value **only for `replace-values`** (`upsert` returns
changed values under `review`), each citing the target snapshot through
`sources`, plus at most one trailing `bump_version` whose `to` names the level
(inside one changeset the `bump_version` replaces the default patch bump, so the
model is bumped once, whereas each bare `apply_change` call is its own changeset).
Removed keys are never an operation.

Apply the proposal through the reviewed mutation path (pass the plan's `operations` to a
single `nn-mcp_propose_changeset`, then `apply_change` on the user's OK and
`validate_knowledge`), then mark it applied so re-running
is a no-op:

```bash
node scripts/index.js --converge-mark <family> --version <V_x-y-z> [--src <project-dir>]
```

#### 2a-bis. Garbage collection of superseded members (`--gc`)

Write-once families (`artifacts/`, `sources/import/`, console exports) only grow.
`--gc` is a dry run that lists the members that are neither the latest of their
family nor cited anywhere (a cited sidecar keeps its subject). It deletes nothing:

```bash
node scripts/index.js --gc [--json] [--src <project-dir>]
node scripts/index.js --gc --apply --yes --paths <path>[,<path>...] [--src <project-dir>]
```

`--apply` deletes only the confirmed `--paths` that are still in a freshly computed
plan (each with its sidecar) and refuses without `--yes` and `--paths`. CI never applies.

#### 2b. Progressive Disclosure & Source Naming Convention

To prevent LLM context degradation (*Lost in the Middle*) and maintain workspace clarity:
1. **Two-Tier Progressive Disclosure Contract**:
   - **Tier 1 (L1 - Executive Overview)**: an optional, agent-authored overview of a large source (500–1,500 words), kept as an ordinary file (not generated by the scanner). High-density semantic overview. Loaded by default for broad reasoning, discovery, and scope.
   - **Tier 2 (L2 - Granular Evidence)**: the cognitivized source itself (the raw `md`/`csv`/`json` file, or the binary's sidecar body with explicit headings). Loaded only on-demand when the agent needs to verify a specific claim or citation anchor.
2. **File Naming (names carry the structure, not folders)**:
   - Raw file: keeps the name it was dropped with, or `<stem>_<YYYYMMDDTHHmmssZ>.<ext>` when imported or promoted (UTC, write-once; a same-second collision adds `-2`, `-3`...). Family order is derived from the names alone.
   - Sidecar: `<file>.<ext>_sidecar_NN.md`, next to its raw file.
   - Knowledge documents (`*_NN.md`): the stem equals the bluepriNNt name or ends with `_<bluepriNNt>` (e.g. `Acme_business_NN.md`); the version is read from the `knowledge_version` frontmatter key, never from the file name.
   - A synthetic or derived source is a regular file cognitivized in place; its upstream lineage is its own `sources:` frontmatter (or its sidecar's `sources` for non-markdown files). No `is_synthetic` flag is stored.

#### 2c. Importing from the Web (URL / online PDF)

When the user pastes a URL in chat and wants it ingested:

1. Confirm the URL and target project with the user (Zero Unilateral Mutation still applies).
2. Run the download step, which saves the resource directly into `sources/import/` (same dropbox as manually-dropped files):
   ```bash
   node scripts/index.js --import-url "<url>" --scan --src "<project-dir>"
   ```
   `--import-url` downloads the resource (content type decides the extension, from the response's `Content-Type` header or the URL as fallback) and saves it under `sources/import/` as a write-once, UTC-suffixed family member (a repeat download of identical bytes is reported as already imported and writes nothing). Chained with `--scan`, it immediately cognitivizes it in place, recording `origin_uri`/`retrieved_at` (and, for HTML pages, best-effort `title`/`description`/`author` scraped from `<title>`, Open Graph tags, meta tags, and JSON-LD) in the sidecar frontmatter. Only `http`/`https` URLs are fetched; link-local (`169.254.0.0/16`, `fe80::/10`) and cloud metadata hosts are refused, the download times out after 30 s, and a body over 50 MB is refused (declared or streamed).
3. Confirm to the user that the file landed in `sources/import/`, then continue with the normal scan/cognitivize flow.
4. Downloaded PDFs go through the same existing `.pdf` handling as a manually dropped PDF (pdf-parse, on-demand install); if pdf-parse's own `info.Title`/`info.Author` are available, they populate the same optional sidecar frontmatter keys.

#### 2d. Computed Lineage (no persisted sync)

Lineage is **computed**, never persisted: `read_lineage` projects the inventory (sources, models, artifacts, changesets) from the filesystem and the edges from the applied changes. There is no record to refresh, so there is nothing to drift.

- **sources** — one entry per cognitivized raw file (the subject of each sidecar), carrying
  `raw_filename`, `raw_hash`, `normalized_content` (the sidecar) and its family version.
- **models** — one entry per knowledge document (`kNNowledge/*_NN.md`) with its
  `knowledge_version` and `model_template`.
- **artifacts** — one entry per generated file that is a UTC-suffixed family member or has a
  `produce_artifact` change.
- **edges** — `evidence`, `target` and `produced`, all derived from the applied changes.

The projection is recomputed on every call; there is no persisted copy and therefore no
idempotent-replace step, no duplicate entries and nothing to drift.

`read_lineage` is paginated. The default call returns `totals` for every section and only
its first page; a large domain holds far more. Page through one section with `section` plus
the `next_cursor` it returned (passed as `cursor`) until `next_cursor` is null, and narrow
with `focus` before paging when you are looking for one file.

- **`# NN Procedures`** is an **append-only run log**. Each scripted pipeline run (`--scan`, `--import-url`) appends one `## NN Procedures:` entry (`command`, `flags`, `run_at`, `inputs`, `outputs`). A section refresh never removes existing procedure entries. The agent should still add `## NN Procedures:` entries by hand for **non-scripted** research/analysis steps it performs itself. This is distinct from the `procedures/` directory, which holds saved, user-authored orchestration specs.

Lineage is computed, never persisted: there is no record to drift. Provenance lives in
the applied changes, and the MCP tools report it (`read_lineage`, `check_domain` with its
`provenance` report, `resolve_sources`). The CLI still validates citations, sidecar hashes
and orphaned sidecars; run `nn-sources --check-impact` for the citation audit.

#### 2e. Binary / Batch Sources Not Covered by Auto-Sync

The filesystem sync (§2d) covers files that went through the standard `nn-sources` scan pipeline (`# NN Sources`) or that exist as real files under `kNNowledge/` / `artifacts/`. Two cases still need EXPLICIT manual registration by the agent:

1. **Formats routed to "skip" in the capability matrix** (§2g, e.g. legacy `.doc`): before skipping, ask the user whether to register a minimal `## NN Sources:` entry anyway (file name, format, and a note that content wasn't extracted) so the file isn't silently untraceable. Do not skip in silence.
2. **Large binary batches processed by a custom procedure outside the standard scan** (e.g. a photo-import workflow using Jimp/LLM Vision instead of `--scan`): once the procedure completes, the agent MUST register the batch in the Lineage record — either as one aggregate `## NN Sources:` entry (folder path, file count, date range, e.g. "79 photos in `sources/import/photos/`, imported 2026-08-12") when per-file entries would be unwieldy, or as individual entries when the batch is small (roughly under 10 files). This registration is the agent's responsibility, NOT automatic — a custom procedure is by definition not covered by the standard scan pipeline in §2d.

#### 2f. Conversation Transcripts & Knowledge Promotion Protocol

Interaction dialogues are first-class source streams. The transcript lifecycle — silent reservation, close triggers, the 3-title prompt, rename, and promotion — is defined in the generated **Conversation Lifecycle** block above (do not restate it). The nn-sources-specific mechanics are:

1. **Author Naming (before promoting on the `[full]` path)**: Before writing the promoted transcript, present an author-naming step for the transcript's participants — human first, agent second. Suggest the human name from `git config user.name` and/or the OS user (`$env:USERNAME`), offer a manual entry and a skip, then confirm the agent's own tool id (e.g. `OpenCode`, `Antigravity`, `ClaudeCode`). The user may confirm or edit each suggestion before the promoted file is written:

   ```
   📋 Author naming (before promoting to sources/conversations/):
   Who is the human participant?
     [a] (Recommended) Architect (from git config user.name)
     [b] architect               (from $env:USERNAME / OS user)
     [c] enter a name manually
     [x] leave unnamed
   > a
   Your tool id (who produced your turns — e.g. OpenCode, Antigravity)?
     author-id: OpenCode   [Enter] confirm · type to edit
   > (confirm)
   ```

   A participant the user declines to name (or skips) renders the deterministic placeholder `unnamed`; promotion still completes — a missing name never blocks or aborts the promotion.
2. **Cognitivize in Place**: Promoted transcripts link to their origin (`origin_transcript: conversations/...`) and render each turn under a `## NN Turn NN: <author-id>` heading (1-based, 2-digit zero-padded: `## NN Turn 01: Architect`, …, `## NN Turn 100: X`). The promoted file is Markdown, so its co-located sidecar (`<slug>_<stamp>.md_sidecar_NN.md`) is bodyless and records `source_type: conversation_transcript`; the transcript itself is the citation target. The sequential number makes every turn heading unique and addressable under the workspace heading rules. Downstream models cite these sources using canonical `@` pointer grammar: `evidence:: [sources/conversations/<session-slug>_<YYYYMMDDTHHmmssZ>.md@## NN Turn 01: Architect]`. Turn headings carry no `author::` key.
3. **CLI Promotion**:
   ```bash
   node scripts/index.js --promote-conv "conversations/YYYY-MM-DD_<slug>.md" --format full
   ```
   The CLI path is a mechanical verbatim copy (no turn headings added); the agent-driven path — naming step + turn-structured body passed as `fullContent` — produces the author-attributed promoted transcript.

#### 2g. Capability Assessment — Decision Matrix

Present the diagnostic panel:

```
╔════════════╦══════════════════════╦══════════════════════════╗
║  Format    ║ Agent-native         ║ Node.js Library          ║
╠════════════╬══════════════════════╬══════════════════════════╣
║ txt        ║ ✅ Direct read       ║ —                        ║
║ md         ║ ✅ Direct read       ║ —                        ║
║ csv/json   ║ ✅ Direct read       ║ —                        ║
║ png/jpg    ║ ✅ Multimodal vision ║ sharp (npm local resize) ║
║ pdf        ║ ⚠️  Model-dependent  ║ pdf-parse (npm)          ║
║ docx       ║ ❌ Not available     ║ mammoth (npm)            ║
║ xlsx       ║ ❌ Not available     ║ xlsx (npm)               ║
║ doc        ║ 🚫 Unsupported       ║ (Legacy — skip to .docx)  ║
╚════════════╩══════════════════════╩══════════════════════════╝
```

Option selection format:

```
Format: PDF (1 file)
  [a] (Recommended) Node.js (pdf-parse) — local processing, reproducible, no extra token cost
  [b] Agent-native — depends on model, variable token cost
  [c] Skip this format

Which route do you prefer for PDF?
(Notice: You can select one option or a combination (e.g. A and B))
```

#### Quick text extraction (no ingestion)

When the agent model cannot read a binary directly (pdf/docx/xlsx) and a full ingestion is not needed, extract the text without running a scan:

```
node scripts/extract.js "<file>"
```

Prints only the extracted plain text to stdout (no frontmatter, no heading noise). The format is detected from the file extension (or forced with `--format pdf|docx|xlsx|doc|txt|md|csv|json|html`). The script lives inside the skill folder, so `pdf-parse`/`mammoth`/`xlsx` resolve against the skill's own `node_modules` — no `NODE_PATH` needed.

#### 2h. Source Unlink (`--unlink`)

When a user requests to remove, delete, or unlink a source completely from the workspace:
1. **Name one source exactly.** The target is either the exact workspace-relative path of a raw file under `sources/import/` or `sources/conversations/`, or a source id (a basename such as `report.pdf`, or a family key such as `report`) that matches exactly one family. Nothing is matched by substring. An empty, unknown or ambiguous target is refused with a message and deletes nothing (an ambiguous id lists the candidate paths). Directories are never removed.
2. **Dry run, then consent.** Without `--yes` the command only lists what it would delete:
   ```bash
   node scripts/index.js --unlink "<path-or-id>" --src "<workspace-dir>"
   ```
   Show that list and request confirmation: `[a] (Recommended) Confirm unlink | [x] Cancel`. To retire only superseded members of a write-once family, prefer the consent-gated `--gc` (§2a-bis).
3. **Delete on confirmation:**
   ```bash
   node scripts/index.js --unlink "<path-or-id>" --src "<workspace-dir>" --yes
   ```
   It removes the raw file, the other members of its write-once family (same folder, key and extension, e.g. `<key>_<YYYYMMDDTHHmmssZ>.<ext>`), and each member's co-located sidecar, so no orphaned sidecar is left behind. Nothing under `assets/` is touched.

#### 2i. Replacing a Domain Created with the Retired Layout

Domains created before cognitivize-in-place used a mirrored normalized tree and a snapshot archive under `sources/`, plus separate `original` and `export` folders (and a root `export/` folder for deliverables). The runtime of this skill never reads or writes those folders. Such a domain is not migrated in place. Create a new domain and import the old one as a Source with `nn-update`:

```bash
node skills/nn-update/scripts/migrate-domain.js --domain-dir "<old-domain>" --import-as-source --new-domain-dir "<new-domain>"
```

- The old tree is copied byte-identically under the new domain's `sources/`; the old directory is never modified, and nothing the user wrote is deleted.
- The new domain's content is then derived from that Source with agent changesets that cite it.

---

### 3. Transformation & Level 3 Modeling (V_0-1-0 Unified Syntax)

#### 3a. Mandatory Citations in Level 3 Models (Bloque 2)

When transforming cognitivized sources into an iNNfo Level 3 Model:
- Frontmatter MUST use lightweight V_0-1-0 format (`level: 3`, `spec_version: "V_0-1-0"`, `parent_spec: { name, url }`).
- Body MUST use unified NN syntax: `# NN <Concept>`, `## NN <Concept>: <Element>`, `key:: value`.
- Every change MUST carry `evidence`: the path and unit it derives from, domaiNN-relative and
  written in full (no implicit `sources/` prefix). Text-native files are cited directly; a
  binary is cited through its sidecar:

```markdown
## NN Change: c-03
op:: update_field
target:: stakeholders@enterprise-clients&relationship_model
to:: B2B Long-term
evidence:: sources/import/interview_transcript.md@## Key Clients
```

The model element itself carries no citation field: its origin and history are read from the
applied changes (`read_lineage`, `resolve_sources`). There is no `src-NNN`/`source_id` system,
and line ranges (`#L1-L10`) are prohibited in favor of stable heading anchors
(`@## Heading Text`), CSV row keys (`@RowID&col`) or JSON Pointers (`data.json@/items/0/name`).

#### 3b. Citation Format Selection

Before generating the document, prompt the user:

```
Select the citation and export format for the deliverable:

  [a] (Recommended) Standard Markdown Footnotes ([^1]) — clean superscript links with bottom references
  [b] Simple — inline attribution (— Source: filename, section)
  [c] APA 7th Edition — (Author, Year) in-text with trailing References
  [d] MLA 9th Edition — (Author, par. X) parenthetical with Works Cited
  [e] Chicago — Notes-Bibliography or Author-Date with Bibliography
  [f] IEEE — [N] numbered references with trailing References
  [g] Vancouver — numeric citation style with trailing References
  [h] BibTeX export — clean document + companion .bib file
  [i] No sources — clean text without citations or lineage markers
  [x] Cancel
```

---

#### 3c. Scored Source-to-Element Matching + Review Queue

When normalized sources must be mapped to Level 3 model elements (as the change `evidence`), score deterministically first and spend LLM attention on doubtful pairs only:

1. **Score outside the hot loop**: run `scorePairs(sources, elements, { threshold })` from `scripts/lib/score-matcher.js` over every normalized source against the candidate elements. Scoring is a pure token-set similarity — zero LLM calls, zero context cost. `DEFAULT_THRESHOLD = 0.7`; change it only with measured fixture evidence showing systematic misclassification.
2. **Link confident pairs automatically**: every pair scoring at or above threshold links immediately; record `{ sourceId, elementId, score }` alongside the element's `evidence::` pointer.
3. **Queue everything else — never silently exclude**: a source scoring below threshold for every element enters the review queue as `{ sourceId, candidates, reason, status: pending }` (`reason` is `below-threshold`, `no-overlap`, or `no-elements`; at most 3 top candidates). An unmatched source is queued, never dropped.
4. **Review doubtful pairs with the user**: present queued pairs top-candidates-first and confirm or reject each one:
   - `[a] (Recommended) Confirm link` — record the link together with the decision.
   - `[b] Reject link` — record the rejection; the source stays traceable, never silently excluded.
   - Undecided pairs stay `pending` across sessions — ending a review session never treats them as excluded.

   (Notice: You can select one option or a combination (e.g. A and B) when several pairs are confirmed in one pass.)
5. **Record the cost**: bulk scoring is deterministic (no LLM call to record); each LLM review turn is recorded as one `match`-intent call via the `usage-counters.js` convention (`scripts/lib/usage-counters.js`, JSONL append, OS temp directory by default). `match` calls MUST NOT carry raw sources — candidates only.

---

### 4. Citation & Lineage Protocol

Derived deliverables are generated in a single pass directly to `artifacts/[Deliverable_Name]_<YYYYMMDDTHHmmssZ>.md` (a new write-once family member: an existing file is never overwritten) without intermediate `_draft.md` files or non-standard `<!-- cite: ... -->` HTML comments:
1. **Direct Formatting**: Apply the citation format selected in §3b directly during generation per rules in `citations.md`.
2. **Source Traceability**: When citations are included (formats `[a]`–`[h]`), resolve claims directly from the applied changes' `evidence` (domaiNN-relative paths such as `sources/import/<path>.md@## Heading`, or a binary's sidecar).
3. **Clean Presentation**: Format `[i]` (No sources) produces presentation-ready deliverables omitting all citation markers and reference lists.

---

### 5. Output Directory Conventions

| Entity Type | Target Directory | Example File Path | Notes |
|------|------|---------|-------|
| **Raw source + sidecar** | `sources/import/` | `sources/import/clientA/doc1_20261001T101500Z.docx` + `doc1_20261001T101500Z.docx_sidecar_NN.md` | Raw file untouched; co-located sidecar carries the origin frontmatter (and the normalized body for binaries) |
| **Model** (`*_NN.md`) | `kNNowledge/` | `kNNowledge/Acme_business_NN.md` | iNNfo Level 3 semantic models whose units trace to applied changes; the stem ends with the bluepriNNt name and the version lives in frontmatter |
| **Deliverable** | `artifacts/` | `artifacts/Executive_Summary_20261001T101500Z.md` | Clean deliverable in user-selected citation format; write-once, UTC-suffixed |
| **Validation Report** | `artifacts/` | `artifacts/Impact_Audit_report_20261001T101500Z.md` | Written by `--check-impact --report`; identical findings write nothing new |
| **Curated CSV** | `artifacts/curated/` | `artifacts/curated/prices_20261001T101500Z.csv` | Citation-ready CSV from `--curate-csv` |
| **Procedure Spec** | `procedures/` | `procedures/Document_Ingest_V_1-0-0_procedures_NN.md` | Procedure spec compliant with `iNNfo/specs/bluepriNNts/procedures/spec_NN.md` |

---

### 6. Procedure Execution (owned elsewhere)

This skill does not execute procedures. Procedure execution follows the canonical
**Procedure Execution Protocol** in `nn-innfo` (§Procedure Execution Protocol);
do not restate it here. `nn-sources` only provides the ingestion and lineage tools
a procedure step may delegate to (e.g. `--scan`, `--cognitivize`, `--import-url`,
`--check-impact`).

---

### 6c. Prose Bodies are Changes, Not Fields

An element's prose body is written by `update_element_text` (`target:: <model>@<element>`,
`from:: <current prose>`, `to:: <new prose>`), never by a `description::` field.
`update_field` on `description` is rejected with `USE_UPDATE_ELEMENT_TEXT`.

### 7. Post-Transformation Closing Protocol

At the end of transformation:
1. Summarize adjustments made.
2. Present options menu with `[a] (Recommended)` prefix.
3. Offer to save the procedure of the session if a new sequence was executed.
4. **Procedure updates**: If an existing procedure was executed and adaptations or improvements were introduced during the conversation, the agent MUST ask the user if they want to modify and update the original procedure file to incorporate these changes.
5. Print **Visual Expectation Checklist** (§12 of `nn-innfo`) when iNNfo models were created/edited.



## Core Rules

1. **Mandatory Scanner Origin Metadata**: Every cognitivized raw file MUST have a co-located `<file>.<ext>_sidecar_NN.md` whose frontmatter records `source_file`, `sha256`, `size_bytes`, `source_format` and `normalized_at` (plus `normalized_by` when a converter ran, and optional `canonical` and `cited_works`). Only `cognitivize` writes sidecars; never handcraft one. No `source_id`/`src-NNN`.
2. **Mandatory Evidence**: every applied change MUST carry `evidence:: sources/import/<path.md>@## Heading` (one citation per change; a change may cite one file and anchor) with a domaiNN-relative path and no implicit prefix; binaries are cited through their sidecar — no `src-NNN` IDs, no line-number ranges, no `evidence::` field.
3. **V_0-1-0 Compliance**: Target iNNfo V_0-1-0 meta-template specification and unified NN syntax (`# NN`, `## NN`, `key:: value`).
4. **Saved Procedure Proactive Check**: When starting `nn-sources` or `nn`, check for existing procedures in `procedures/` and offer them as runnable options to the user before starting standard ingestion.
4a. **Provenance Through Changes**: every produced artifact is recorded with a `produce_artifact` change; element provenance is the applied change's `evidence`. There is no record to refresh.
5. **Prose Description in Level 3 Models**: The description of an element in a Level 3 model must NEVER be formatted as a `description::` property field. It must always be written as free-form Markdown prose below the `key:: value` fields list, separated from them by a blank line.
6. **Scored Matching, Never Silent Exclusion**: normalized sources map to model elements through `scorePairs` (`scripts/lib/score-matcher.js`, threshold 0.7); below-threshold pairs enter the review queue with a recorded decision, and undecided pairs stay queued across sessions.
