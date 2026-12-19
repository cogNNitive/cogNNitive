---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Document and Synchronization Source Ingestion Procedure"
slots:
  - name: origin
    kind: value
    required: true
    type: string
    label: Source file, URL, or sync alias
    description: Path or URL to import into sources/import/, or a Synchronization alias for nn-sources --sync.
  - name: mode
    kind: value
    required: true
    type: select
    options: [import, sync]
    default: import
    label: Ingestion mode
    description: Choose import for PDF, DOCX, Markdown, or text files; choose sync to refresh a declared Synchronization.
---

# NN Procedure

## NN Procedure: Ingest Document Sources
slug:: ingest-document-sources
short_name:: Ingest document sources
category:: ingestion
summary:: Import standard documents (PDF, DOCX, Markdown, TXT) into sources/import/ or refresh a declared Synchronization via --sync, cognitivize sidecars, bind citations via changeset, and validate.
tags:: [procedure, sources, pdf, docx, markdown, sync, sidecar, cognitivize]

Covers bringing standard text documents into `sources/import/` or refreshing a `Synchronization` under `sources/sync/`, writing co-located sidecar provenance, and binding `sources::` citations to kNNowledge models. It does not cover audio, video, visual OCR, or spreadsheet row mapping. A run starts when documents arrive for ingestion or a declared `Synchronization` needs refreshing.

### NN Step: Route Ingestion Mode
slug:: route-ingestion-mode
step_type:: decision
decision:: Should this run import files into sources/import/ or refresh a declared Synchronization with nn-sources --sync?
next:: [import → @stage-and-cognitivize-files, sync → @sync-external-origin]
input:: {origin}
tool:: @ai-agent
executor:: agent

Check `{mode}` and inspect `{origin}`. Record `import` for one-off files (PDF, DOCX, Markdown, or plain text), or `sync` when `{origin}` names an active `Synchronization` alias in `sources/sources_NN.md`.

### NN Step: Stage and Cognitivize Files
slug:: stage-and-cognitivize-files
step_type:: task
next:: @bind-citations-changeset
input:: {origin}
output:: @cognitivized-document-sources
tool:: @nn-mcp
executor:: agent

Stage each document under `sources/import/` without modifying the original location, then call `cognitivize` (or the `nn-sources` scanner) to normalize PDF/DOCX content and write each co-located `_sidecar_NN.md` with SHA-256 provenance. Record the staged and cognitivized paths in the run outputs.

### NN Step: Sync External Origin
slug:: sync-external-origin
step_type:: task
next:: @bind-citations-changeset
input:: {origin}
output:: @synced-source-mirror
tool:: @ai-agent
executor:: agent

Confirm `{origin}` is declared with `status:: active` in `sources/sources_NN.md`, then run `node ~/.agents/skills/nn-sources/scripts/index.js --sync {origin}` to update mirrors under `sources/sync/{origin}/` and any imported files under `sources/import/{origin}/`. Record the synced paths in the run outputs.

### NN Step: Bind Citations via Changeset
slug:: bind-citations-changeset
step_type:: task
next:: @validate-cited-models
output:: @citation-changeset
tool:: @nn-mcp
executor:: agent

Propose and apply a changeset (`propose_changeset`, `apply_change`) adding or updating `sources::` citations on the target kNNowledge elements (and registering new `Source` entries in `sources/sources_NN.md` when needed). Record the applied changeset on `@citation-changeset`.

### NN Step: Validate Cited Models
slug:: validate-cited-models
step_type:: task
input:: @citation-changeset
output:: @verified-source-bindings
tool:: @nn-mcp
executor:: agent

Run `validate_knowledge` and `resolve_sources` on every model updated by `@citation-changeset` to verify every citation resolves with zero schema errors. Record the validation summary and close the run.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
Agent coordinating file staging, `nn-sources --sync`, and run bookkeeping.

## NN Tools: nn-mcp
slug:: nn-mcp
MCP server providing `cognitivize`, `propose_changeset`, `apply_change`, `validate_knowledge`, and `resolve_sources`.

# NN Artifact

## NN Artifact: Cognitivized Document Sources
slug:: cognitivized-document-sources
kind:: file
required:: false
at:: runs/{run}/outputs/cognitivized-document-sources/manifest.md
List of documents staged under `sources/import/` with their co-located `_sidecar_NN.md` paths and SHA-256 digests.

## NN Artifact: Synced Source Mirror
slug:: synced-source-mirror
kind:: file
required:: false
at:: runs/{run}/outputs/synced-source-mirror/manifest.md
Summary of mirrored models under `sources/sync/` and imported files updated by `nn-sources --sync`.

## NN Artifact: Citation Changeset
slug:: citation-changeset
kind:: changeset
Applied changeset binding imported or synchronized source paths into `sources::` fields and `sources/sources_NN.md`.

## NN Artifact: Verified Source Bindings
slug:: verified-source-bindings
kind:: file
at:: runs/{run}/outputs/verified-source-bindings/report.md
Validation report from `validate_knowledge` and `resolve_sources` confirming zero broken citations.
