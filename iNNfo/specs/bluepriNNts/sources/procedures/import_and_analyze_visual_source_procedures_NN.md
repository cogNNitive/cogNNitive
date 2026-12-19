---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "Visual Source Import & Semantic Analysis Procedure"
slots:
  - name: import_dir
    kind: value
    required: false
    default: "sources/import"
    type: string
    label: Import directory
    description: Domain-relative folder scanned for image assets lacking semantic descriptions.
---

> **Experimental External Ingestion**: OCR and visual diagram analysis (Vision LLM / OCR tools) are external helper processes assisted by the AI agent or user environment. cogNNitive natively manages the run outputs, approved Markdown descriptions, sidecar provenance, and model changesets.

# NN Procedure

## NN Procedure: Import and Analyze Visual Sources
slug:: import-and-analyze-visual-sources
short_name:: Import and analyze visuals
category:: ingestion
summary:: Discover and deduplicate visual assets, extract structured Markdown descriptions into run outputs, review with a human, stage and cognitivize sidecars, and bind citations via changeset.
tags:: [procedure, sources, visual, ocr, vision, sidecar]

Covers one batch of diagrams, architecture charts, UI mockups, or whiteboards from `{import_dir}` to validated kNNowledge models citing their descriptions. It does not cover installing external vision tooling or editing domain models beyond `sources::` citations. A run starts when raw visual files sit in `{import_dir}` without companion Markdown descriptions.

### NN Step: Discover Raw Visual Files
slug:: discover-raw-visual-files
step_type:: task
next:: @deduplicate-visual-sources
input:: {import_dir}
output:: @unprocessed-visual-list
tool:: @ai-agent
executor:: agent

Scan `{import_dir}` for `.png`, `.jpg`, `.jpeg`, `.svg`, and `.webp` files lacking a companion semantic Markdown description, and record the list with SHA-256 hashes in the run outputs.

### NN Step: Deduplicate Visual Sources
slug:: deduplicate-visual-sources
step_type:: decision
decision:: Does the discovered visual list hold any image whose SHA-256 is not already recorded in a sidecar under sources/?
next:: [has-new → @extract-visual-semantics, none-new → @close-empty-visual-batch]
input:: @unprocessed-visual-list
tool:: @ai-agent
executor:: agent

Compare each file's SHA-256 against existing `_sidecar_NN.md` records under `sources/`. Record `has-new` when at least one unseen image remains, or `none-new` to stop cleanly without modifying `{import_dir}`.

### NN Step: Extract Visual Semantics
slug:: extract-visual-semantics
step_type:: task
next:: @review-visual-descriptions
input:: @unprocessed-visual-list
output:: @structured-visual-description
tool:: @vision-analysis-engine
executor:: agent
max_attempts:: 3

Analyze each unseen image with the external vision or OCR engine and write structured Markdown descriptions (components, relationships, UI elements, annotations) into `runs/{run}/outputs/structured-visual-description/`. Write nothing to `{import_dir}` yet.

### NN Step: Review Visual Descriptions
slug:: review-visual-descriptions
step_type:: decision
decision:: Are the extracted visual descriptions faithful enough to stage as citable sources?
next:: [approve → @stage-and-cognitivize-visuals, revise → @extract-visual-semantics, reject → @close-empty-visual-batch]
input:: @structured-visual-description
tool:: @console
executor:: human

Compare each draft description in the run outputs against its source image. Record `approve` to stage and cognitivize, `revise` to refine the extraction, or `reject` to close the batch without staging. This review is performed by the DomaiNN Maintainer.

### NN Step: Stage and Cognitivize Visuals
slug:: stage-and-cognitivize-visuals
step_type:: task
next:: @bind-visual-citations
input:: @structured-visual-description
output:: @cognitivized-visual-sources
tool:: @nn-mcp
executor:: agent

Write the approved Markdown descriptions beside their companion images in `{import_dir}` and call `cognitivize` so each file receives a co-located `_sidecar_NN.md` recording SHA-256 and origin metadata.

### NN Step: Bind Visual Citations
slug:: bind-visual-citations
step_type:: task
next:: @validate-visual-model
input:: @cognitivized-visual-sources
output:: @visual-citation-changeset
tool:: @nn-mcp
executor:: agent

Propose and apply a changeset (`propose_changeset`, `apply_change`) citing each cognitivized visual source in `sources::` on the relevant Level 3 kNNowledge elements.

### NN Step: Validate Target Model
slug:: validate-visual-model
step_type:: task
input:: @visual-citation-changeset
output:: @verified-target-domain-model
tool:: @nn-mcp
executor:: agent

Run `validate_knowledge` and `resolve_sources` on every updated model to confirm zero broken references and zero schema violations, then close the run with outcome `completed`.

### NN Step: Close Empty or Rejected Visual Batch
slug:: close-empty-visual-batch
step_type:: task
tool:: @ai-agent
executor:: agent

Record why no visual files were staged and close the run cleanly without modifying `{import_dir}` or kNNowledge models.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
Agent coordinating image discovery, deduplication, and batch closure.

## NN Tools: Vision Analysis Engine
slug:: vision-analysis-engine
External multimodal Vision LLM or OCR tool extracting structured textual descriptions from images.

## NN Tools: Console
slug:: console
DomaiNN console where the DomaiNN Maintainer reviews draft visual descriptions and approves staging.

## NN Tools: nn-mcp
slug:: nn-mcp
MCP server providing `cognitivize`, `propose_changeset`, `apply_change`, `validate_knowledge`, and `resolve_sources`.

# NN Artifact

## NN Artifact: Unprocessed Visual List
slug:: unprocessed-visual-list
kind:: file
at:: runs/{run}/outputs/unprocessed-visual-list/visual-list.json
verify:: human
List of discovered image assets and their SHA-256 hashes pending deduplication.

## NN Artifact: Structured Visual Description
slug:: structured-visual-description
kind:: file
at:: runs/{run}/outputs/structured-visual-description/descriptions.md
verify:: human
Draft Markdown descriptions of the diagrams or UI assets staged privately in the run outputs.

## NN Artifact: Cognitivized Visual Sources
slug:: cognitivized-visual-sources
kind:: file
at:: runs/{run}/outputs/cognitivized-visual-sources/manifest.md
verify:: human
Approved Markdown descriptions and companion images in `{import_dir}` with co-located `_sidecar_NN.md` provenance.

## NN Artifact: Visual Citation Changeset
slug:: visual-citation-changeset
kind:: changeset
Applied changeset binding cognitivized visual sidecars into `sources::` on target kNNowledge elements.

## NN Artifact: Verified Target Domain Model
slug:: verified-target-domain-model
kind:: file
at:: runs/{run}/outputs/verified-target-domain-model/report.md
verify:: human
Validation confirmation from `validate_knowledge` and `resolve_sources`.
