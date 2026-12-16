---
level: 3
parent_spec:
  name: "procedures_V_0-13-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-5-0"
title: "Media and Tabular Source Ingestion Procedure"
slots:
  - name: locators
    kind: value
    required: true
    type: string
    label: Source locators
    description: Local file paths, folder paths, or reachable URLs of media or tabular sources to import.
---

# NN Procedure

## NN Procedure: Import Media and Tabular Sources
slug:: import-media-and-tabular-sources
short_name:: Import media sources
category:: ingestion
summary:: Stage one or more media or tabular locators into sources/import/ with sidecars, route each item by actual format (video, audio, tabular, visual) to its dedicated procedure, and report per-locator outcomes.
tags:: [procedure, import, sources, video, audio, tabular, visual, sidecar]

Covers one import batch from the locators supplied in `{locators}` to a per-locator outcome report. It does not cover standard text, Markdown, or PDF ingestion (owned by `ingest-document-sources`) or reviewing domain assertions beyond source citations. A run starts when a person supplies media recordings, visuals, or tabular spreadsheets to bring into the domaiNN.

### NN Step: Identify the Locators
slug:: identify-source-locators
step_type:: task
next:: @import-each-source
input:: {locators}
output:: @source-locators
tool:: @ai-agent
executor:: agent

List every locator named in `{locators}`: local paths, folders, and reachable URLs. Download reachable URLs into temporary staging outside `sources/import/`, report unreachable URLs without guessing, and record the resolved locator list in the run outputs.

### NN Step: Import Each Source
slug:: import-each-source
step_type:: decision
decision:: Which specialized ingestion format matches the staged source: video, audio, tabular, or visual?
next:: [video → @process-video, audio → @process-audio, tabular → @process-tabular, visual → @process-visual]
input:: @source-locators
output:: @source-outcome
tool:: @ai-agent
executor:: agent

Copy each new file into `sources/import/` and record its sidecar provenance, skipping files already imported. Select the branch matching the file's real format (`video`, `audio`, `tabular`, or `visual`), never relying on extension alone.

### NN Step: Process Video
slug:: process-video
step_type:: task
next:: @report-outcomes
call:: import-and-process-multimodal-video
input:: @source-outcome
output:: @video-import-outcome
tool:: @ai-agent
executor:: agent

Start a run of `import-and-process-multimodal-video` to extract audio and keyframes, synthesize a reviewed multimodal transcript, and cognitivize the result.

### NN Step: Process Audio
slug:: process-audio
step_type:: task
next:: @report-outcomes
call:: import-and-transcribe-audio-sources
input:: @source-outcome
output:: @audio-import-outcome
tool:: @ai-agent
executor:: agent

Start a run of `import-and-transcribe-audio-sources` to transcribe the audio, obtain human approval, and cognitivize the transcript as citable evidence.

### NN Step: Process Tabular Data
slug:: process-tabular
step_type:: task
next:: @report-outcomes
call:: import-and-structure-tabular-data
input:: @source-outcome
output:: @tabular-import-outcome
tool:: @ai-agent
executor:: agent

Start a run of `import-and-structure-tabular-data` to inspect the schema, confirm entity mappings, cognitivize normalized tables, and populate models via changeset.

### NN Step: Process Visual Source
slug:: process-visual
step_type:: task
next:: @report-outcomes
call:: import-and-analyze-visual-sources
input:: @source-outcome
output:: @visual-import-outcome
tool:: @ai-agent
executor:: agent

Start a run of `import-and-analyze-visual-sources` to extract visual semantics, confirm descriptions, and cognitivize the resulting Markdown and sidecar.

### NN Step: Report Outcomes
slug:: report-outcomes
step_type:: task
input:: @source-locators
output:: @import-report
tool:: @ai-agent
executor:: agent

Summarize every locator with its final state (imported, skipped as duplicate, refused with reason, or unreachable) and list all written sidecars and child run ids in `@import-report`. Close the run with outcome `completed`.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
The agent that resolves locators, stages files into `sources/import/`, delegates to format procedures, and writes the final report.

# NN Artifact

## NN Artifact: Source Locators
slug:: source-locators
kind:: file
at:: runs/{run}/outputs/source-locators/locators.json
Resolved list of local paths and URLs provided for this ingestion batch.

## NN Artifact: Source Outcome
slug:: source-outcome
kind:: file
at:: runs/{run}/outputs/source-outcome/staged.json
Staged files in `sources/import/` with their detected media or tabular format.

## NN Artifact: Video Import Outcome
slug:: video-import-outcome
kind:: file
required:: false
at:: runs/{run}/outputs/video-import-outcome/outcome.md
Child run id and resulting cognitivized sources from `import-and-process-multimodal-video`.

## NN Artifact: Audio Import Outcome
slug:: audio-import-outcome
kind:: file
required:: false
at:: runs/{run}/outputs/audio-import-outcome/outcome.md
Child run id and resulting cognitivized sources from `import-and-transcribe-audio-sources`.

## NN Artifact: Tabular Import Outcome
slug:: tabular-import-outcome
kind:: file
required:: false
at:: runs/{run}/outputs/tabular-import-outcome/outcome.md
Child run id and resulting cognitivized sources from `import-and-structure-tabular-data`.

## NN Artifact: Visual Import Outcome
slug:: visual-import-outcome
kind:: file
required:: false
at:: runs/{run}/outputs/visual-import-outcome/outcome.md
Child run id and resulting cognitivized sources from `import-and-analyze-visual-sources`.

## NN Artifact: Import Report
slug:: import-report
kind:: file
at:: runs/{run}/outputs/import-report/report.md
Per-locator summary of imported sources, recorded sidecars, and any refusals or unreachable locators.
