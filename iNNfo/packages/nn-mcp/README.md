# @cognnitive/nn-mcp

Model Context Protocol (MCP) server wrapping `@cognnitive/nn-core` for the `cogNNitive` ecosystem. Exposes deterministic tools over stdio transport for knowledge parsing, validation, multi-tier blueprint resolution, transitive asset discovery, safe reachability pruning, and intent-level mutations.

---

## Tool Reference

### Knowledge & Spec Tools

- **`list_knowledge`**: Scans the domaiNN `kNNowledge/` directory for valid iNNfo knowledge documents.
- **`read_knowledge`**: Parses an iNNfo knowledge document by ID into structured AST/JSON.
- **`get_spec`**: Resolves the Level-1 iNNfo specification from an explicit URL or knowledge `parent_spec.url`.
- **`get_blueprint`**: Resolves a Level-2 blueprint document from a URL or knowledge parent chain.
- **`validate_knowledge`**: Validates a Level-3 knowledge document against its blueprint schema, returning diagnostics.
- **`validate_knowledge_url`**: Validates a knowledge document fetched directly from a URL without local disk writes.
- **`validate_blueprint`**: Validates a Level-2 blueprint against its Level-1 spec.
- **`propose_changeset`**: Writes a sealed changeset with `status: proposed` under `changes/` from a list of operations (`update_field`, `add_element`, `remove_element`, `rename_element`, `rename_concept`, `update_matrix_cell`, `comment`, `add_model`), then regenerates and opens the domain console. Validates before writing and never applies.
- **`apply_change`**: Applies a changeset (or a deterministic direct operation such as `bump_version`). After an applied or partially applied changeset it asks a background worker to regenerate the domain console and answers at once (`console_regenerating: true`, or `console_warning`); it never opens a browser tab.
- **`regenerate_console`**: Regenerates the domain console (or one model-scoped console) as a stable file under `artifacts/<stem>_console/` and opens it. Idempotent; also the retry path after a failed regeneration.
- **`query_units`**: Queries atomic knowledge units and citations across the domain.
- **`cognitivize`**: Creates or refreshes the sidecar of one raw markdown, CSV, or JSON file in place; binaries return `requires-cli`.
- **`resolve_sources`**: Resolves raw source provenance links and citations.
- **`resolve_effective`**: Read-only. The effective value of a key at a document, or at one scope element of it (`target: { concept, slug }`), folded over the scope chain with `override`, `union` or `none`; the bluepriNNt `defaults/` document is the floor. Returns `{ present, value, winner, trace }` or a structured error.
- **`explain`**: Read-only. Same inputs as `resolve_effective`; returns the same trace plus the chain of scopes it was computed over.

### Blueprint Package & Discovery Tools

- **`list_blueprints`**: Scans and lists all Level-2 spec blueprints available across 4 local tiers (workspace package, workspace flat, global cache, installed skills).
- **`hydrate_blueprint`**: Copies an installed Level-2 bluepriNNt package from the global or skill store into the flat domaiNN folder `specs/bluepriNNts/<name>/` and records it (version, provenance, per-file digests) in `specs/bluepriNNts/.blueprint-lock.json`. It writes the meta-spec chain the bluepriNNt pins (`iNNfo_V_x`, `defiNNition`) under `specs/` when the domaiNN does not carry it yet (`ANCESTOR_NOT_AVAILABLE` when this installation does not ship it). The same version changes nothing; a newer one replaces the folder unless the copy was edited (`BLUEPRINT_LOCALLY_MODIFIED`); a folder with no lock entry is owned (`NOT_INSTALLED_COPY`); an uninstalled one returns `BLUEPRINT_NOT_INSTALLED` with the install command. A `blueprint_name` with a path segment or a `target_dir` outside the domain root is refused with `UNSAFE_PATH`.
- **`list_blueprint_procedures`**: Discovers procedures defined in a blueprint and its transitively included blueprints up to depth 10, reporting a procedure that loses an `id` clash as `shadowed` (with `shadowed_by`) instead of dropping it.
  - With `path` (a document or scope directory) it lists the procedures visible from that scope, selected and shadowed (model > nearest scope > ... > root `procedures/` > the bluepriNNt package), with slots, fork record and warnings; a path outside any domaiNN returns `NO_DOMAIN_ROOT` with `searched`.
  - Arguments: `path`, `knowledge_id`, `blueprint_name`, `version`, `url`, `domain` (not with `path`).
- **`list_blueprint_skills`**: Discovers agent skills defined in a blueprint and its transitively included blueprints up to depth 10, deduplicating by skill `name`.
  - Arguments: `knowledge_id`, `blueprint_name`, `version`, `url`, `domain`.

### Domain Management Tools

- **`sync_domain_manifest`**: Synchronizes domaiNN manifest entries with on-disk `kNNowledge/` documents.
- **`check_domain`**: Validates domaiNN structure, entrypoint `domaiNN_NN.md`, and integrity.
- **`init_domain`**: Creates an empty, conformant domaiNN in a new directory (canonical folders, `changes/`, `.gitattributes` with `* -text`, a manifest listing no models), and hydrates the core bluepriNNts (`domaiNN`, `changes`, `sources`, `sidecar`, `artifacts`, `procedures`, `runs`, `blank`) from the global store into `specs/bluepriNNts/`, each with a domaiNN lock entry, so the new domaiNN resolves offline. Refuses a non-empty directory, and refuses with `BLUEPRINT_NOT_INSTALLED` before writing anything when a core bluepriNNt is not installed.

---

## Review-and-approve flow

`propose_changeset`, `apply_change` and `regenerate_console` return `next_steps`, and the calling agent MUST relay `next_steps.notice` to the user:

1. `propose_changeset` writes the sealed proposed changeset under `changes/`.
2. The domain console is regenerated and opened in a browser tab (the notice carries the file path when it could not be opened).
3. The user reviews the proposed changes in the console. The console is a static file and cannot call the server.
4. The user replies **OK** and the agent calls `apply_change` with `next_steps.approve.changeset`. The console is regenerated again to show the result.

New models enter through an `add_model` change. Migration recipe: `init_domain` for a new domain, import the old domain as a source (`skills/nn-update/scripts/migrate-domain.js --import-as-source`), derive `add_model` / `add_element` changes that cite it through `sources::`, `propose_changeset`, review, `apply_change`.

The console directory is resolved from `INNFO_CONSOLE_DIR`, then the repository checkout, then `~/.agents/console`; when no asset set is found the result carries `console.status: failed` with `CONSOLE_ASSETS_NOT_FOUND` and the change itself is unaffected.

---

## Versioned Tool Envelopes

Every successful tool result is a **versioned machine envelope**. The payload keys are preserved at the top level alongside a `version` field of the form `innfo-<tool>@<major>`:

```json
{
  "version": "innfo-validate-knowledge@1",
  "valid": true,
  "errors": [],
  "warnings": []
}
```

Tools returning a list wrap it under a named key:

```json
{
  "version": "innfo-list-knowledge@1",
  "knowledge": [ { "id": "Ghostbusters_procedures" } ]
}
```

Consumers MUST check `version` before parsing a result. Optional fields may be added within a major version; a breaking shape or meaning change requires a new major (bumping the envelope contract in `@cognnitive/nn-core`, `src/envelope.ts`). Helpers: `envelope(contract, payload)`, `envelopeList(contract, key, items)`, `envelopeVersion(contract, major)`.

---

## Frontmatter Composition & `alias` Syntax

When a Level-2 blueprint composes peer blueprints via `includes`, explicit frontmatter `alias` maps resolve naming collisions prior to schema merging:

```yaml
---
level: 2
blueprint_version: "V_0-2-0"
title: "Composite Domain Blueprint"
parent_spec:
  name: "iNNfo_V_0-3-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-3-0_NN.md"
includes:
  - name: "sales"
    url: "https://example.org/bluepriNNts/sales/spec_NN.md"
    alias:
      concepts:
        "Task": "SalesTask"
      fields:
        "Item.status": "Item.sales_status"
  - name: "delivery"
    url: "https://example.org/bluepriNNts/delivery/spec_NN.md"
    alias:
      concepts:
        "Task": "DeliveryTask"
procedures:
  - id: "domain-audit"
    name: "Domain Audit"
    path: "procedures/audit_NN.md"
skills:
  - name: "nn-domain-agent"
    repo: "cogNNitive/actioNN"
    path: "skills/nn-domain-agent"
---
```

---

## Resolution reads only the domaiNN

A model's bluepriNNt resolves from the domaiNN alone:

1. **The flat package** `specs/bluepriNNts/<name>/spec_NN.md` (a versioned folder `specs/bluepriNNts/<name>/V_x-y-z/` is never read).
2. **A flat spec under `specs/`**: the ancestor meta-specs (`iNNfo_V_x`, `defiNNition_V_x`) that hydration writes there.

The global store, the installed skills, a temporary cache, the network and the canonical registry are never read, and a `parent_spec` URL is never fetched. A bluepriNNt the domaiNN does not carry fails with `BLUEPRINT_NOT_HYDRATED`, naming the `hydrate_blueprint` call. `hydrate_blueprint` is the one reader of the installed stores (`~/.agents/bluepriNNts/`, `~/.agents/skills/*/bluepriNNts/`).

## Size of a run's outputs

A step's private output is limited to 256 KiB of text, or 1 MiB of decoded bytes for a binary
output (a rendered docx). A larger output is refused with `INVALID_OUTPUT` and the run waits on that
step; the error tells the agent to explain it to the person and offer the ways out: a smaller
file, or a higher limit. Set `INNFO_MAX_OUTPUT_BYTES` or `INNFO_MAX_BINARY_OUTPUT_BYTES` (a
positive number of bytes) in the environment of the nn-mcp server, in its MCP configuration, and
restart it. A value that is not a positive integer is ignored.

## Local caches

The changeset index lives under `defaultCacheDir()`: `<os temp>/innfo-specs`, or `$INNFO_CACHE_DIR`
when it is set (tests point it at a temp folder). Nothing is written inside the domaiNN.

- **Changeset index** (`changeset-index/<root hash>-<format>.json`, one file per domaiNN
  and index format): the parsed `*_changes_NN.md` documents, each keyed by file size, mtime
  and ctime. Every read lists the folders it reads and stats each changeset; only new or
  changed files are parsed, and entries of deleted files are dropped. A missing,
  corrupt or older-format index is rebuilt silently. It is derived data: delete the file or
  the folder whenever you like and the next tool call returns the same results.

## The changeset lock is a contract, not a file

A filesystem lock (`changes/.lock`, `changes/.lock.procedure-<run>`) is the whole
single-writer guarantee of a read-decide-write window. Two properties are load-bearing, and
both were got wrong by copy-paste in the procedure runner:

- the payload carries an owner token and release compares it before unlinking. Unlinking
  by path lets a holder that was robbed while still running delete its successor's lock,
  and a third caller then walks in on a run nobody is serializing;
- every caller-supplied timeout is bounded below the window the lock calls stale. With an
  unbounded `timeout_ms` (and `0`, which means "no timeout"), a legitimate slow step is
  indistinguishable from a crash, so it gets robbed mid-write.

Age is not liveness. Probe the holder, and treat a payload that cannot name its holder as
broken rather than as a permanent `RUN_BUSY`.
