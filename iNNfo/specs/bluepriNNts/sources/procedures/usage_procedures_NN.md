---
level: 3
parent_spec:
  name: "procedures_V_0-13-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
title: "Using the Sources Blueprint"
slots:
  - name: source_kind
    kind: value
    required: false
    default: "documents"
    type: select
    options: [documents, media-tabular]
    label: Source material category
    description: Choose documents for PDF, DOCX, Markdown, TXT, or --sync; choose media-tabular for video, audio, images, or spreadsheets.
---

# NN Procedure

## NN Procedure: Using the Sources Blueprint
slug:: using-the-sources-blueprint
short_name:: Import and sync sources
category:: ingestion
summary:: Route incoming source material to either the standard document and synchronization workflow or the media and tabular ingestion workflow.
tags:: [procedure, sources, import, sync, routing]

Covers selecting the right ingestion workflow under the `sources` bluepriNNt for documents, synchronized origins, media recordings, visuals, or spreadsheets. It does not cover editing domain models beyond binding `sources::` citations. A run starts when raw material or a `Synchronization` origin must be brought into a domaiNN.

### NN Step: Classify Source Request
slug:: classify-source-request
step_type:: decision
decision:: Are you ingesting standard documents/synchronizations (PDF, DOCX, Markdown, --sync) or media/tabular files (video, audio, visual, spreadsheet)?
next:: [documents → @run-document-ingestion, media-tabular → @run-media-tabular-ingestion]
tool:: @console
executor:: human

Review the incoming files, URLs, or `Synchronization` aliases. Record `documents` for PDF, DOCX, Markdown, plain text, or `--sync` mirrors, or `media-tabular` for audio, video, visual diagrams, or tabular datasets. This decision is performed by the domaiNN owner.

### NN Step: Run Document Ingestion
slug:: run-document-ingestion
step_type:: task
call:: ingest-document-sources
output:: @document-ingestion-record
tool:: @nn-mcp
executor:: agent

Start a run of `ingest-document-sources` to import or synchronize the material, generate co-located sidecars with `cognitivize`, and bind citations via changeset. Record the resulting run id and imported paths in the run outputs.

### NN Step: Run Media and Tabular Ingestion
slug:: run-media-tabular-ingestion
step_type:: task
call:: import-media-and-tabular-sources
output:: @media-ingestion-record
tool:: @nn-mcp
executor:: agent

Start a run of `import-media-and-tabular-sources` to route each audio, video, visual, or tabular item to its format procedure. Record the resulting run id and per-locator report in the run outputs.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person classifies the source batch and tracks procedure runs.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `procedure_start`, `procedure_record`, `cognitivize`, and `resolve_sources`.

# NN Artifact

## NN Artifact: Document Ingestion Record
slug:: document-ingestion-record
kind:: file
at:: runs/{run}/outputs/document-ingestion-record/record.md
Summary of the `ingest-document-sources` run and the cognitivized or synchronized source paths.

## NN Artifact: Media Ingestion Record
slug:: media-ingestion-record
kind:: file
at:: runs/{run}/outputs/media-ingestion-record/record.md
Summary of the `import-media-and-tabular-sources` run and its per-locator outcomes.
