# Skill Shared Rules (canonical source)

Single source of truth for the governance, conversation-lifecycle, citation and
Informative Grace rules that used to be hand-copied into each end-user skill.
Rendered into a `generated:shared-rules` region inside each target `SKILL.md` by
`scripts/build/build-skill-shared-rules.mjs`, and drift-guarded by
`scripts/verify.js` (step `skill-shared-rules`).

Sections are delimited by `## rule: <id>`. Edit a section here, then run
`node scripts/build/build-skill-shared-rules.mjs` to refresh the skills. Do NOT edit
the generated block inside a `SKILL.md` by hand — the drift check will reject it.

## rule: governance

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

## rule: conversation-lifecycle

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

## rule: citation-taxonomy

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

## rule: addressing-and-storage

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

## rule: informative-grace

**Informative Grace**

Safe, standard, reversible actions proceed without a blocking confirmation.
Announce the action in the user's active session language, then continue; the
user may interrupt. Example (English): *"Proceeding with the standard {action}.
If you'd prefer a different location or want to stop, tell me before I begin."*
