---
level: 3
parent_spec:
  name: "procedures_V_0-13-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "Tabular Data Import & Structure Procedure"
slots:
  - name: import_dir
    kind: value
    required: false
    default: "sources/import"
    type: string
    label: Import directory
    description: Domain-relative folder scanned for spreadsheets and structured tabular exports.
---

> **Experimental External Ingestion**: Spreadsheet parsing and column type inference (XLSX, CSV, TSV, JSON) are external helper processes assisted by the AI agent. cogNNitive natively manages run outputs, mapping approval, sidecar provenance in `sources/import/`, and model changesets.

# NN Procedure

## NN Procedure: Import and Structure Tabular Data
slug:: import-and-structure-tabular-data
short_name:: Structure tabular data
category:: ingestion
summary:: Discover and deduplicate tabular files, infer column schemas, confirm entity mappings with a human, cognitivize normalized Markdown tables in sources/import/, populate models via changeset, and validate.
tags:: [procedure, sources, tabular, csv, xlsx, sidecar, changeset]

Covers one batch of tabular files from `{import_dir}` through schema inspection and human-approved row mapping to validated kNNowledge models populated via changesets. It does not cover installing external spreadsheet parsers or defining new Level 2 bluepriNNt concepts. A run starts when spreadsheets or tabular exports sit in `{import_dir}`.

### NN Step: Discover Raw Tabular Files
slug:: discover-raw-tabular-files
step_type:: task
next:: @deduplicate-tabular-sources
input:: {import_dir}
output:: @unprocessed-tabular-list
tool:: @ai-agent
executor:: agent

Scan `{import_dir}` for `.xlsx`, `.csv`, `.tsv`, and `.json` tabular files and record their paths and SHA-256 hashes in the run outputs.

### NN Step: Deduplicate Tabular Sources
slug:: deduplicate-tabular-sources
step_type:: decision
decision:: Does the discovered list contain any tabular file whose SHA-256 differs from existing sidecars under sources/?
next:: [has-new → @parse-tabular-schema, none-new → @close-empty-tabular-batch]
input:: @unprocessed-tabular-list
tool:: @ai-agent
executor:: agent

Compare each file's SHA-256 against `_sidecar_NN.md` records under `sources/`. Record `has-new` when new or updated spreadsheets exist, or `none-new` to close cleanly.

### NN Step: Parse and Synthesize Tabular Schema
slug:: parse-tabular-schema
step_type:: task
next:: @draft-entity-mapping-plan
input:: @unprocessed-tabular-list
output:: @tabular-schema-summary
tool:: @tabular-data-parser
executor:: agent

Inspect sheet names, header rows, column types, and record statistics for every queued tabular file, writing the schema summary to `runs/{run}/outputs/tabular-schema-summary/`.

### NN Step: Draft Entity Mapping Plan
slug:: draft-entity-mapping-plan
step_type:: task
next:: @approve-entity-mapping
input:: @tabular-schema-summary
output:: @model-entity-mapping-plan
tool:: @ai-agent
executor:: agent
max_attempts:: 3

Map each table column to a Concept Field Definition in the target bluepriNNt and each row to a target Level 3 element, flagging any ambiguous columns in `runs/{run}/outputs/model-entity-mapping-plan/`.

### NN Step: Approve Entity Mapping
slug:: approve-entity-mapping
step_type:: decision
decision:: Does the proposed column-to-field and row-to-element mapping match the target bluepriNNt and domain rules?
next:: [approve → @cognitivize-tabular-sources, revise → @draft-entity-mapping-plan, reject → @close-empty-tabular-batch]
input:: @model-entity-mapping-plan
tool:: @console
executor:: human

Inspect the proposed mapping plan in the run outputs. Record `approve` to cognitivize and populate models, `revise` to adjust column mappings, or `reject` to stop without modifying models. This decision is performed by the DomaiNN Maintainer.

### NN Step: Cognitivize Tabular Sources
slug:: cognitivize-tabular-sources
step_type:: task
next:: @populate-model-changeset
input:: @model-entity-mapping-plan
output:: @cognitivized-tabular-sources
tool:: @nn-mcp
executor:: agent

Stage normalized Markdown tables beside their raw spreadsheets under `{import_dir}` and call `cognitivize` so each source carries a co-located `_sidecar_NN.md` with SHA-256 provenance.

### NN Step: Populate Model via Changeset
slug:: populate-model-changeset
step_type:: task
next:: @validate-tabular-model
input:: @cognitivized-tabular-sources
output:: @tabular-model-changeset
tool:: @nn-mcp
executor:: agent

Propose and apply a changeset (`propose_changeset`, `apply_change`) creating or updating the mapped Level 3 elements and citing the cognitivized tabular sidecar in `sources::`.

### NN Step: Validate Target Model
slug:: validate-tabular-model
step_type:: task
input:: @tabular-model-changeset
output:: @verified-target-domain-model
tool:: @nn-mcp
executor:: agent

Run `validate_knowledge` and `resolve_sources` on every populated model to confirm schema conformance and unbroken citations, then close the run with outcome `completed`.

### NN Step: Close Empty or Rejected Tabular Batch
slug:: close-empty-tabular-batch
step_type:: task
tool:: @ai-agent
executor:: agent

Record why no tabular files were ingested and close the run without modifying kNNowledge models.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
Agent coordinating tabular discovery, deduplication, schema mapping, and batch closure.

## NN Tools: Tabular Data Parser
slug:: tabular-data-parser
External CSV/XLSX/JSON parser inspecting sheet schemas and summarizing record statistics.

## NN Tools: Console
slug:: console
DomaiNN console where the DomaiNN Maintainer reviews and approves the entity mapping plan.

## NN Tools: nn-mcp
slug:: nn-mcp
MCP server providing `cognitivize`, `propose_changeset`, `apply_change`, `validate_knowledge`, and `resolve_sources`.

# NN Artifact

## NN Artifact: Unprocessed Tabular List
slug:: unprocessed-tabular-list
kind:: file
at:: runs/{run}/outputs/unprocessed-tabular-list/tabular-list.json
verify:: human
Discovered spreadsheets and SHA-256 hashes pending deduplication.

## NN Artifact: Tabular Schema Summary
slug:: tabular-schema-summary
kind:: file
at:: runs/{run}/outputs/tabular-schema-summary/schema.md
verify:: human
Parsed column definitions, types, and record previews written to the run outputs.

## NN Artifact: Model Entity Mapping Plan
slug:: model-entity-mapping-plan
kind:: file
at:: runs/{run}/outputs/model-entity-mapping-plan/mapping.md
verify:: human
Proposed mapping between tabular columns/rows and target Level 3 concepts and fields.

## NN Artifact: Cognitivized Tabular Sources
slug:: cognitivized-tabular-sources
kind:: file
at:: runs/{run}/outputs/cognitivized-tabular-sources/manifest.md
verify:: human
Normalized Markdown tables and raw spreadsheets in `{import_dir}` with co-located `_sidecar_NN.md` provenance.

## NN Artifact: Tabular Model Changeset
slug:: tabular-model-changeset
kind:: changeset
Applied changeset creating or updating Level 3 kNNowledge elements derived from tabular rows.

## NN Artifact: Verified Target Domain Model
slug:: verified-target-domain-model
kind:: file
at:: runs/{run}/outputs/verified-target-domain-model/report.md
verify:: human
Validation confirmation from `validate_knowledge` and `resolve_sources`.
