---
name: nn-update
description: Guided, consent-gated update of user domaiNN workspaces. Reconciles Level-3 models to newer Level-2 bluepriNNts (Blueprint Lineage Reconciliation), freezes unfrozen element slugs (--freeze-slugs), and points an old or broken domain at the new-domain recipe (create a new domain and import the old one as a Source). There is no in-place migration of an old domain. Triggers: template update, update templates, workspace update, lineage update, blueprint reconciliation, domain migration, migrate domain, migrar workspace, migrar dominio, actualizar plantillas.
version: "V_0-5-0"
last_updated: 2026-11-04
metadata:
  source_type: original
license: MIT
compatibility: opencode, claude-code, cursor, any agent supporting skills
bundled_blueprints: []
---

# nn-update

## Canonical Activation Gate Protocol (MANDATORY)

Every cogNNitive skill MUST execute the canonical activation gate defined in `nn-preflight`
(session greeting banner + deterministic preflight integrity check). Do NOT duplicate the
script execution commands or the exit-code conditional branching here — delegate:

```markdown
## 0. Activation Gate
Execute the canonical activation gate defined in `nn-preflight` (session greeting + deterministic preflight integrity check).
```

## Role

Guided domaiNN update engine. Owns **consent-gated updates** detected by `nn-preflight`
(consent, backup, plan validation, recovery).

This skill does NOT migrate an old domain in place. An old or broken domain is replaced by a
new domain: create a new domain and import the old one as a Source. The old tree is kept
byte-identical under `sources/` and nothing in it is rewritten or deleted.

The skill ships two things:
1. **Blueprint Lineage Reconciliation — bluepriNNt Version Update** (`update-available` detected): updates bluepriNNt
   versions for adopted models within a current domaiNN.
2. **The new-domain pointer** (an old or broken domain): the recipe below.

It also exposes one maintenance option, `--freeze-slugs`, the remedy named by the console's
`UNFROZEN_MODEL` error.

---

## Glossary

- **Dry run:** a read-only execution that produces a plan report plus a deterministic
  `planHash` and writes nothing. Always run first; show the report before asking consent.
- **planHash:** SHA over the normalized plan, printed as the `planHash` line of the plan
  report. The CLI re-derives the plan inside the same run, so it does not detect a change made
  between your review and the apply. Compare the `planHash` of the dry run and of the apply
  run yourself; if they differ, stop.
- **Backup:** a timestamped copy of the whole domaiNN written **outside** the workspace, with
  a SHA-256 manifest (`manifest.sha256`). Required before the first write.
- **Rehydration (Blueprint Lineage Reconciliation):** materializing the adopted (current catalog) bluepriNNt locally so
  `parent_spec` can be repointed and the model re-validated. The CLI does not hydrate or
  re-validate; both are manual steps in Phase B4.
- **Never half-update:** a failure the CLI catches restores the pre-update state in memory.
  Any other failure (a write error, an interrupted run) needs a manual restore from the
  backup; see *What the CLI does not guarantee*.

---

## Blueprint Lineage Reconciliation: bluepriNNt Version Update

### Phase B0 — Detect
Run the Lineage Audit (via `nn-preflight` `--workspace-dir`) and present the per-model classification. This is the dry run: it writes nothing.

Add `--plan` for the unit the update will actually apply:
```bash
node ~/.agents/skills/nn-preflight/scripts/lineage-audit.js --workspace-dir <dir> [--catalog-file <catalog.json>] --plan
```

The domain lock (`specs/bluepriNNts/.blueprint-lock.json`) is the adopted version of every blueprint it installs; `--catalog-file` only supplies the blueprints the lock does not install. A pin resolves by bare name, so a model pinning an older version than the lock moves to the locked one. With neither a lock record nor a catalog file the audit stops with exit 2.

**The unit is the bluepriNNt group, never the model.** Every model pinning a bluepriNNt moves in the same unit; `count` is how many models the consent covers; a group that already holds two pins reports `SKEW:` first and moves whole to the adopted version. Repinning part of a group IS the skew `check_domain` reports as `BLUEPRINT_VERSION_SKEW`.

The plan carries a `planHash` over every member path and its current pin. A model added or repinned between review and apply changes that hash, but the CLI re-derives the plan within the same run and cannot see that change. Compare the printed `planHash` yourself (see Glossary) before you pass `--consent`, so you never upgrade half a group against a plan you did not review.

### Phase B1 — Inform & Consent
Present the update options. Consent is mandatory before any mutation, and it must state the number of models in each unit (`describePlan` prints it): consenting to "update the bluepriNNt" is consenting to touch every model that pins it.

### Phase B2 — Backup
Create a timestamped backup outside the workspace:
```bash
node ~/.agents/skills/nn-update/scripts/backup-workspace.js --workspace-dir <dir>
```

### Phase B3 — Impact Analysis
Diff the pinned and adopted schemas. Ask mapping questions **once per concept**, then apply the answer to every instance in the unit: 24 Videos share one concept, so a per-model question is 23 redundant prompts and 23 chances to answer differently.

**Marker-bearing models**: a model whose documents still carry a `# NN Marker Definition` or an `item-markers matrix` is legacy. Do NOT ask marker mapping questions at update time — report the `MARKERS_REMOVED` diagnostic and link to the `nn-innfo` recipe `MARKERS_REMOVED` (§8e-bis), which turns the diagnostic into a reviewable changeset.

### Phase B3-bis - The undeclared-property signal decides the path

Normal L3 validation ignores unknown properties silently so upstream validators stay unaware of Concept Extension fields. During update analysis, validate each document of the unit against the adopted version with `unknownProperty: 'warning'` explicitly enabled before writing anything. The CLI does not run this check; you run it before `--consent`:

- **No undeclared property, document valid** -> repin is safe. Continue to B4.
- **Undeclared properties, document still valid** -> the model carries data the adopted
  bluepriNNt does not declare (usually it was authored against a *newer* one). Do NOT repin
  silently and do NOT strip the values: report every concept.element.field found and stop.
  Offer the user the re-derive path (a new domain, with the old tree as a Source) instead.
- **Document invalid for any other reason** -> never repin. Report and stop.

An undeclared **concept** is an error, not a warning: its elements have nowhere to land, so
that unit is never repinned and always takes the re-derive path.

### Phase B3-ter - Concept Extension reconciliation

When the domaiNN carries composite bluepriNNts that declare `# NN Concept Extension` on the
upgraded upstream bluepriNNt, `apply-update-plan.js` runs `checkExtensionCompatibility` against
the adopted upstream schema before writing:

- **Identical canonical form (`EXTENSION_FIELD_REDUNDANT`, `info`)** -> the upstream field and
  extension field merge cleanly into one. Report the notice and suggest removing the redundant
  extension field from the local composite bluepriNNt.
- **Differing canonical form (`EXTENSION_FIELD_COLLISION`, `error`)** -> abort before any write,
  naming the field and both source documents, and present the two explicit resolutions:
  1. rename the local extension field (with a reconcile of its values), or
  2. drop the local extension field in favor of the upstream field.

### Phase B4 — Rehydrate & Validate
Hydrate adopted bluepriNNts, update frontmatter (`parent_spec`, `blueprint_name`), bump version, and re-validate through MCP. The CLI does not hydrate or validate models; it repins the pin through `repin_blueprint`. Do the hydration and validation yourself, validating each updated model with MCP `validate_knowledge`. If validation fails, restore from the backup as described under *What the CLI does not guarantee*.

Repin **every member of the unit or none**:
```bash
node ~/.agents/skills/nn-update/scripts/apply-update-plan.js --workspace-dir <dir> [--catalog-file <catalog.json>] [--consent] [--dry-run]
```
What the script enforces:
- **Consent gate.** Without `--consent` it writes nothing (`CONSENT_REQUIRED`), and `--dry-run` needs the flag too. `--consent` is a bare flag: it is not bound to the plan you reviewed, because the script re-derives the plan in the same run.
- **Backup.** It writes a backup of the workspace before the first write and returns its path as `backup`.
- **Concept Extension check.** It refuses on `EXTENSION_FIELD_COLLISION` before any write (B3-ter).
- **Repin and rollback of caught failures.** It repins every member of the unit. If a member fails to reconcile, it restores every member from memory and returns `UNIT_REVALIDATION_FAILED` with `rolledBack` and the failing model. Only failures the script catches are rolled back.

What it does not do: re-validate models after the write, hydrate adopted bluepriNNts, run the B3-bis check, or apply the mapping answers from B3 (`main()` passes none). Those are the manual steps above.

---

## Freezing slugs

When the console reports `UNFROZEN_MODEL`, freeze the element slugs of the domain's Level 3 models:
```bash
node ~/.agents/skills/nn-update/scripts/migrate-domain.js --domain-dir <dir> --freeze-slugs          # dry run
node ~/.agents/skills/nn-update/scripts/migrate-domain.js --domain-dir <dir> --freeze-slugs --apply  # write
```
The dry run lists the models and slugs it would freeze. `--apply` writes them in place. Present the dry run and get consent before `--apply`.

## Procedure calls (procedures V_0-10-0)

From procedures `V_0-10-0`, a step's `call::` names the called document's Procedure slug, never its file. When a domaiNN reconciles to `V_0-10-0`, rewrite its filename calls:
```bash
node ~/.agents/skills/nn-update/scripts/migrate-domain.js --domain-dir <dir> --procedure-calls          # dry run
node ~/.agents/skills/nn-update/scripts/migrate-domain.js --domain-dir <dir> --procedure-calls --apply  # write
```
Only the `call::` lines change. Hydrated packages under `specs/` are refreshed by hydration, not by this rewrite. An `UNRESOLVED` line names a call whose target is missing or declares no Procedure slug, or whose Procedure slug another document of the same folder also declares (`ambiguous`, often a leftover `example-procedure`): give each document its own slug, then rerun. Present the dry run and get consent before `--apply`.

## Procedure branches (procedures V_0-12-0)

From procedures `V_0-12-0`, a step has no `condition::`. A branch is a label on the deciding step's `next::` (`next:: [approve → @publish, decline → @rework]`), and a precondition is the step's `input::`. `validate_procedure` reports a leftover `condition::` as `CONDITION_REMOVED`. Rewrite a domain's documents:
```bash
node ~/.agents/skills/nn-update/scripts/migrate-domain.js --domain-dir <dir> --procedure-branches          # dry run
node ~/.agents/skills/nn-update/scripts/migrate-domain.js --domain-dir <dir> --procedure-branches --apply  # write
```
`condition:: outcome == x` becomes label `x` on the `next::` of the step that points at the target; `condition:: [[a]] validated` becomes `input:: @a`; a prose condition becomes a `Precondition:` sentence in the step body. An `UNRESOLVED` line names a condition with no step pointing at its target (`no-source`): add the label by hand. A step with several successors must label every edge; the rewrite leaves a partly labelled `next::` for you to complete. Present the dry run and get consent before `--apply`.

## Procedure steps (`Work` -> `Step`)

For standalone procedure documents (`*_procedures_NN.md`) with **no run history** (when updating a domain that has no legacy `executions/` folder), rewrite `## NN Work:` / `### NN Work:` headings and `work-roles` / `work-tools` / `work-artifacts` matrix declarations to `Step` and `step-*`:
```bash
node ~/.agents/skills/nn-update/scripts/migrate-domain.js --domain-dir <dir> --procedure-steps          # dry run
node ~/.agents/skills/nn-update/scripts/migrate-domain.js --domain-dir <dir> --procedure-steps --apply  # write
```
If the domain carries run history (`executions/`), do **not** migrate in place — use `--import-as-source` below so sealed audit history stays intact. Present the dry run and get consent before `--apply`.

---

## Old or broken domain: create a new domain

When a domain is on the retired layout or cannot be updated, do not migrate it in place. Create a new domain and import the old one as a Source:
```bash
node ~/.agents/skills/nn-update/scripts/migrate-domain.js --domain-dir <old-dir> --import-as-source --new-domain-dir <new-dir>
```
This scaffolds a new domaiNN and copies the old tree byte-identically under the new domain's `sources/` (every file except `.git` and `node_modules`). The new domain directory must not be inside the old one. The old directory is never modified. The agent then derives the new domain's content from that Source (proposing changesets that cite it); the detailed recipe lives in the `init_domain` flow of the MCP.

---

## What the CLI does not guarantee

`apply-update-plan.js` leaves these to you. Each one is a manual step, not a guarantee:
- **Revalidation** after the write is not run by the CLI. Validate every updated model with MCP `validate_knowledge` before you report the update as done.
- **Restore after a validation failure** is manual: restore the domaiNN from the `backup` path printed by the run.
- **Interrupted or partial writes** (a filesystem error, a killed process) are not rolled back automatically. Restore the whole domaiNN from the `backup` path and check the restored files against its `manifest.sha256`.
- **Stale reviewed plan:** compare the `planHash` lines of the dry run and the apply run (see Glossary).
- **Consent binding:** `--consent` is not tied to the plan you displayed. Review the printed plan and its `planHash` before you pass it.

Rule of thumb: a failure the script reports with a code (`CONSENT_REQUIRED`, `EXTENSION_FIELD_COLLISION`, `UNIT_REVALIDATION_FAILED`) is handled by the script; any other failure, or one after the run has started writing, is a restore from the backup.

## Core Rules

1. **Consent first**: No mutation before explicit user confirmation.
2. **Verified backup**: An out-of-tree backup with a SHA-256 manifest must exist before the first write of Blueprint Lineage Reconciliation.
3. **Never half-update**: a failure the script catches is rolled back in memory; every other failure is restored from the backup by hand (see *What the CLI does not guarantee*).
4. **Zero workspace pollution**: All temporary checkouts and backups stay outside the working tree.
5. **No in-place domain migration**: An old or broken domain is imported as a Source into a new domain, and its directory is never modified. The only in-place rewrites are the consent-gated ones above (slug freezing, procedure calls, procedure branches, step headings) and Blueprint Lineage Reconciliation.
6. **No retired paths here**: This skill never names retired layouts or keys. Legacy detail lives in the procedure `upgrade_and_migrate_legacy_workspace_procedures_NN.md`; keep it that way.
7. **Never strip unrecognised data**: an undeclared property is reported, never removed; it is the signal that routes the unit to repin or re-derive.
