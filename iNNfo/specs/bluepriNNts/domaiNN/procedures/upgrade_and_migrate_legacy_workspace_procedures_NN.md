---
level: 3
parent_spec:
  name: "procedures_V_0-13-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-7-0"
title: "Upgrade a Workspace or Import a Legacy Domain Procedure"
---

> There is no in-place migration of an old domain. A current domaiNN is upgraded (bluepriNNt versions); an old or broken domain is replaced by a new domain that imports the old one as a Source. The skill `nn-update` owns consent, backup, and recovery; this procedure owns the step graph and the legacy detector.

# NN Procedure

## NN Procedure: Upgrade a Workspace or Import a Legacy Domain
slug:: upgrade-a-workspace-or-import-a-legacy-domain
short_name:: Upgrade or import a domain
category:: transformation
summary:: Route by the preflight verdict to either upgrade a current domaiNN with backup and rollback or import a legacy workspace as a Source into a new domaiNN.
tags:: [procedure, domain, upgrade, migration, legacy, backup]

Covers one domaiNN from a preflight verdict to either a validated bluepriNNt upgrade or a new domaiNN that imports the legacy directory as a Source. It does not cover consent, backup mechanics, or recovery policies owned by `nn-update`, and it never deletes domain content. A run starts when preflight reports `upgrade-available` or `legacy-layout`.

### NN Step: Route by the Preflight Verdict
slug:: route-by-the-preflight-verdict
step_type:: decision
next:: [upgrade-available → @back-up-before-upgrade, legacy-layout → @detect-legacy-layout]
input:: domaiNN_NN.md
tool:: @ai-agent
executor:: agent
decision:: Which verdict did preflight report: upgrade-available for a current domaiNN with newer adopted bluepriNNts, or legacy-layout for an unupgradable legacy layout?

Record `upgrade-available` for a current domaiNN whose adopted bluepriNNt versions are newer, so the run backs up, analyzes impact, rehydrates, and validates. Record `legacy-layout` for a retired layout or a domain with no upgrade path, so the run inspects legacy signals and imports the old tree as a Source.

### NN Step: Detect Legacy Layout
slug:: detect-legacy-layout
step_type:: task
next:: @import-legacy-domain-as-source
input:: domaiNN_NN.md
output:: @legacy-detection-report
tool:: @nn-mcp
executor:: agent

Read the layout without writing anything and record every legacy signal found in the run outputs. A domain counts as legacy when any of these signals is present:

| Signal | Meaning |
|---|---|
| `workspace_NN.md` entrypoint | pre-domaiNN entrypoint |
| `models/` or `specs/templates/` folders | pre-kNNowledge / pre-bluepriNNts folders |
| `export/`, `sources/original/`, `sources/nn/`, `sources/export/` | retired layout folders (`sources/archive/` is never a signal) |
| legacy frontmatter keys (`template_version`, `template_name`, `models_dir`, `templates_dir`, `target_template`, `model_version`) | pre-rename keys |
| legacy L1/L0 `parent_spec` | specification parent below the current level |

### NN Step: Import Legacy Domain as Source
slug:: import-legacy-domain-as-source
step_type:: task
input:: @legacy-detection-report
output:: @validated-canonical-workspace
tool:: @ai-agent
executor:: agent

Create a new domaiNN with `node skills/nn-update/scripts/migrate-domain.js --domain-dir <old-dir> --import-as-source --new-domain-dir <new-dir>`, which copies the old tree byte-identically under `sources/` without touching the old folder. Derive the new domaiNN's kNNowledge through proposed changesets citing that Source, then validate with `check_domain`.

### NN Step: Back Up Before Upgrade
slug:: back-up-before-upgrade
step_type:: task
next:: @analyze-upgrade-impact
input:: domaiNN_NN.md
output:: @verified-backup
tool:: @ai-agent
executor:: agent

Confirm consent is recorded, then run `node skills/nn-update/scripts/backup-workspace.js --workspace-dir <dir>` to write a timestamped copy outside the domaiNN with a SHA-256 manifest. Perform no write before the backup is verified and recorded.

### NN Step: Analyze Upgrade Impact
slug:: analyze-upgrade-impact
step_type:: task
next:: @rehydrate-and-validate
input:: @verified-backup
output:: @impact-report
tool:: @ai-agent
executor:: agent

Diff the pinned and adopted bluepriNNt schemas and write the findings to the run outputs. Ask the owner a mapping question only when the diff removes, renames, or re-types a definition still in active use.

### NN Step: Rehydrate and Validate
slug:: rehydrate-and-validate
step_type:: decision
next:: [valid → @confirm-validated-workspace, invalid → @restore-from-backup]
input:: @impact-report
tool:: @nn-mcp
executor:: agent
decision:: Did the rehydrated domaiNN pass check_domain and validate_knowledge with zero errors and zero warnings?

Hydrate the adopted bluepriNNts locally with `hydrate_blueprint`, repoint `parent_spec`, and apply any approved mapping changesets. Record `valid` when validation reports zero errors and zero warnings, or `invalid` when an unrecoverable failure triggers backup restoration.

### NN Step: Confirm Validated Workspace
slug:: confirm-validated-workspace
step_type:: task
input:: @verified-backup
output:: @validated-canonical-workspace
tool:: @nn-mcp
executor:: agent

Record the validated `domaiNN_NN.md` with its path and revision, then close the run with outcome `completed`.

### NN Step: Restore From Backup
slug:: restore-from-backup
step_type:: task
input:: @verified-backup
tool:: @ai-agent
executor:: agent

Restore the domaiNN from the verified backup and verify every file against its SHA-256 manifest. Record the validation findings and finish the run with outcome `failed`.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
Agent running `nn-update` scripts, proposing migration changesets, and managing backup or restore steps.

## NN Tools: nn-mcp
slug:: nn-mcp
Deterministic MCP engine providing `hydrate_blueprint`, `propose_changeset`, `apply_change`, `validate_knowledge`, and `check_domain`.

# NN Artifact

## NN Artifact: Legacy Detection Report
slug:: legacy-detection-report
kind:: file
required:: false
at:: runs/{run}/outputs/legacy-detection-report/report.json
Read-only inventory of legacy layout signals found in the domain.

## NN Artifact: Verified Backup
slug:: verified-backup
kind:: file
verify:: human
Timestamped out-of-tree copy of the domaiNN with a SHA-256 manifest.

## NN Artifact: Impact Report
slug:: impact-report
kind:: file
required:: false
at:: runs/{run}/outputs/impact-report/report.md
Diff between pinned and adopted bluepriNNt schemas and any required mapping questions.

## NN Artifact: Validated Canonical Workspace
slug:: validated-canonical-workspace
kind:: file
at:: domaiNN_NN.md
DomaiNN root manifest whose upgraded or newly imported tree passes all integrity gates.
