---
name: nn-preflight
description: Environment readiness and integrity gate for cogNNitive workflows. Runs Tier 1 checks (Node.js >= 18, nn-mcp availability, workspace layout, source integrity audit across sources/import/ and sources/conversations/ against their co-located sidecars) and optional Tier 2 checks (iNNfo output workspace structure, semantic link validation), plus a Tier 3 workspace template upgrade scan (catalog-backed, read-only, non-blocking). Then reports blockers/warnings/ok. Also provides the canonical skill-location reference used by nn-skills-lifecycle. A request to update or install the cogNNitive profile installation follows https://cognnitive.com/use/manifest.md (see the nn skill: skills-manager.js status first, bootstrap only on consent). Triggers: preflight, readiness, environment check, "run Tier 1".
version: "V_0-2-5"
last_updated: 2026-10-04
metadata:
  source_type: original
license: MIT
compatibility: opencode, claude-code, cursor, any agent supporting skills
bundled_blueprints: []
---

# nn-preflight

## Canonical Activation Gate Protocol (MANDATORY)

Every cogNNitive skill MUST execute this canonical activation gate before answering ANY user question or executing ANY task in the session.

### 1. Session Greeting Banner Protocol
When activated, the agent MUST print as its VERY FIRST output line:
```
🔧 You're using skill: <skill-name> (<emoji>)
```
*(Session-scoped: print once per conversation at the start of interaction).*

For `nn-preflight` itself, use:
```
🔧 You're using skill: nn-preflight (🛡️)
```

### 2. Deterministic Integrity Runner
Execute the deterministic preflight check from the installed skill directory:
```bash
node ~/.agents/skills/nn-preflight/scripts/preflight-check.js --workspace-dir <domaiNN root>
```
**Script paths resolve from the skill, never from the current directory.** A domaiNN folder has no `scripts/`, so a relative `scripts/preflight-check.js` run from a domain CWD fails with `MODULE_NOT_FOUND`. Always spell the skill path: `~/.agents/skills/<skill>/scripts/<file>` (PowerShell: `$HOME/.agents/skills/<skill>/scripts/<file>`). Only inside a cogNNitive repository checkout is `node skills/nn-preflight/scripts/preflight-check.js` valid.

### 3. Exit Code Handling & Consent Gate
Handle the runner process exit code deterministically:

- **Exit code `0` (Success)**: All ecosystem components are installed and up-to-date. Proceed immediately with the skill's intended workflow or menu without user interruption.
- **Exit code `1` (Warnings / Outdated Components / Unnormalized Sources)**: Updates, missing components, or unnormalized/dangling sources were detected.
  **HALT immediately.** Display the report of outdated/missing components or source integrity warnings and prompt the user for confirmation:
  ```markdown
  ⚠️ Updates or missing components were detected in the cogNNitive ecosystem:
  [a] (Recommended) Update components now
  [b] Continue with current version
  ```
  **Consent is mandatory**: Do NOT mutate files or update without explicit user consent. If the user selects `[b]`, proceed with the current version.
- **Exit code `2` (Runtime Blocker)**: Halt and abort execution immediately. Inform the user that Node.js >= 18 is required.

---

## Consumer Skill Delegation

All consumer skills (`nn`, `nn-innfo`, `nn-sources`, `nn-site-generator`, `nn-skills-lifecycle`) MUST delegate their activation gate in §0 to this canonical protocol using exactly:

```markdown
## 0. Activation Gate
Execute the canonical activation gate defined in `nn-preflight` (session greeting + deterministic preflight integrity check).
```

Consumer skills MUST NOT duplicate script execution commands, file paths, or exit code conditional branching logic.

---

## Role

Environment readiness gate for cogNNitive workflows. Runs deterministic checks and reports blockers, warnings, and confirmations. Never fabricates a pass for a check that was not run.

---

## Tier 1 Checks (always run)

1. **Preflight & Integrity Runner**: run `node ~/.agents/skills/nn-preflight/scripts/preflight-check.js` (the skill path, never a bare `scripts/` path from the domaiNN; see §2). When `--workspace-dir <dir>` is passed, audits workspace spec freshness and executes the Universal Source Integrity Audit across `sources/import/` and `sources/conversations/`, checking every raw file against its co-located `<file>_sidecar_NN.md`. Verifies Node.js >= 18, manifest reachability, installed skills vs pinned commits, MCP bundle availability, skill dependencies (`node_modules`), and templates. If exit code is `1`, report outdated/missing components or unnormalized/dangling sources and prompt for confirmation per the Canonical Activation Gate protocol.
2. **Node.js**: require >= 18.
3. **nn-mcp availability**: call `nn-mcp_list_knowledge`; if the MCP tool is unavailable, fall back to checking that the bundle exists at `~/.agents/mcp/nn-mcp.bundle.js` or `.cogNNitive/mcp-bundle.js`.
4. **Skill Dependencies Integrity**: verify installed skills containing `package.json` have `node_modules` present and resolvable.
5. **Workspace layout**: verify the expected directories exist — `sources/` (`sources/import/`, `sources/conversations/`), `conversations/`, `artifacts/`, `kNNowledge/`, `procedures/`, `index.md`. There are no fallbacks to retired folders (the old normalized mirror, snapshot archive and export folders): preflight does not classify or report a domain's layout. A domain still on the retired layout is replaced by a new domain that imports the old one as a Source (`nn-update`).

## Tier 2 Checks (optional — only for iNNfo output workflows)

6. **iNNfo output workspace structure**: for Level 3 model workflows, verify `models/` holds `*_NN.md` files (note that `list_knowledge` recursively scans both the workspace root and the `models/` subdirectory to find all models) and that `index.md` exists with `# NN index` as the entry point.
7. **Semantic link validation (sources)**: parse all Level 3 model files and verify that every file path listed in the `sources:: [...]` metadata array exists physically in the workspace. Report any missing or dangling sources as warnings.
8. **Workspace Source Integrity Audit (`scanWorkspaceSources`)**: when `--workspace-dir` is provided:
   - Discovers raw files across `sources/import/` and `sources/conversations/` (sidecars themselves are not sources; `staging`, `archive` and dot folders are skipped).
   - Raw media binaries (`.mp3`, `.wav`, `.m4a`, `.mp4`, etc.) without a sidecar are classified as informational `raw-media` (pending transcription) and do not flip the exit code to warning.
   - Verifies that every raw file has a co-located sidecar whose `sha256` matches the SHA-256 of the raw bytes. A file with no sidecar (`unnormalized`) or a changed file (`stale`, sidecar hash mismatch) is reported as an actionable warning recommending `node skills/nn-sources/scripts/index.js --scan` (or `--cognitivize <path>`); a sidecar whose raw file is gone is reported as `dangling` and kept (only a consent-gated `--gc` deletes). A domaiNN without `* -text` in its `.gitattributes` gets a `text-policy-missing` warning (it does not change `sources_integrity.ok`), since line-ending conversion can break raw-byte hashes. Emits structured `sources_integrity` payload in `--json` mode.

## Tier 3 Checks (workspace template upgrades — informational)

8. **Workspace template upgrade detection (`scanWorkspaceLineage` via `scripts/lineage-audit.js`)**: when `--workspace-dir` is provided and the workspace contains Level-3 models, fetches the committed Level-2 template catalog (`iNNfo/specs/bluepriNNts/catalog.json`, override with `--template-catalog-url`) and classifies each model's pinned `parent_spec` template against the catalog's `adopted` version — `current`, `upgrade-available` (with `major`/`minor`/`patch` gap), `ahead`, or `unlisted`. Available upgrades are **informational**: they are reported as `template-upgrade` items with `summary.templateUpgrades*` counts and NEVER flip the exit code to a blocker. If the catalog is unreachable, the scan degrades to a non-blocking `offline` notice (`summary.templateCatalogOffline`). Emits `template-upgrade` items in `--json` mode. Migration is handled by the `nn-update` skill, never by preflight.
9. **domaiNN audit (`auditDomain` via `scripts/domain-audit.js`)**: when `--workspace-dir` is provided, runs without the catalog and does not depend on `kNNowledge/`:
   - **Models wherever the domaiNN stores them.** It scans the documents the naming contract recognizes as models, every `path::` the manifest (`domaiNN_NN.md`, `# NN kNNowledge` entries) registers, and every `_NN.md` document in a directory that a distributed concept's `placement::` rule points to. The rule is read from the installed bluepriNNt under `--blueprints-dir`, so a distributed concept's folders (e.g. `shelves/<s>/` and `shelves/<s>/books/<b>/`) count. `summary.blueprintModelsScanned` counts them all. A registered path with no file, or a placed or registered document whose frontmatter is not a Level-3 model (`level: 3`, `parent_spec.name`), is a `domain-model` item with status `invalid` (`summary.domainModelsInvalid`). It sets exit 1 (`ACTION_REQUIRED`).
   - **Engine vs spec drift.** When the documents declare a `blueprint_version` (or a `_V_x-y-z` `parent_spec.name`) newer than the installed engine's `blueprint_version` in `<blueprints-dir>/<name>/spec_NN.md`, it emits a `blueprint-engine` item with status `behind`, plus `installed`, `declared` and the exact `command`: `node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js install --blueprint <name> --yes` (`summary.blueprintEnginesBehind`). It sets exit 1.
   - **Unsynced manifest.** When models exist that `domaiNN_NN.md` does not register, it emits one `domain-manifest` item with status `warning` that lists them (`unregistered`, `summary.domainManifestUnregistered`). This item only warns and does not change the exit code. To fix it, sync the manifest (nn-mcp `sync_domain_manifest`).

---

## Report Format

Present exactly three sections, each a bullet list, followed by the language preference footer:

```markdown
## Blockers
- <blocker, if any>

## Warnings
- <warning, if any>

## OK
- <check that passed>

> 💬 **Idioma actual / Current Language**: English. Si preferís interactuar en otro idioma o cambiarlo, escribí *"habla en español"* (o tu idioma preferido) en cualquier momento. / If you prefer another language, type *"habla en español"* or your language of choice.
```

- A check that was not run MUST NOT be listed as OK.
- If a blocker exists, the invoking skill asks the user before continuing.

---

## Reference

`reference/skill-locations.md` — canonical locations of installed skills and MCP bundles, plus a manual-only PowerShell reference for Junction/Symlink detection and creation (not used by any automated flow). `nn-skills-lifecycle`'s automated install/update/sync comes from the bootstrap manifest instead — see its own SKILL.md. Consuming skills MUST NOT hardcode paths.

---

## Core Rules

1. **Never fabricate a pass**: a check that was not executed is reported as a warning, never as OK.
2. **Consent first**: never mutate the environment during a preflight; it only inspects and reports.
3. **Canonical reference**: path and link conventions live in `reference/skill-locations.md` — update them there, not in consuming skills.
4. **Windows Network Resilience**: Do NOT execute bare `curl` in PowerShell (which aliases to `Invoke-WebRequest` and fails SSL handshakes). Use `curl.exe` explicitly, Node.js native fetch (`node -e "fetch(...)"`), or git.
5. **Zero Workspace Pollution**: Temporary checkouts or network cache files MUST be written to system temp (`$env:TEMP` / `~/.agents/tmp/`) and deleted immediately after use. Never clone git repositories into the user's workspace root.

