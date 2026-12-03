---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "Media and Tabular Source Ingestion Procedure"
---

# NN Procedure

## NN Procedure: Import Media and Tabular Sources
slug:: import-media-and-tabular-sources
short_name:: Import media sources
category:: transformation
summary:: Brings one or more locators into sources/import/ with a sidecar, then routes each source by format (video, audio, tabular, visual) to the procedure that reads it, and reports per-locator outcomes.
inputs_required:: @import-request
outputs_expected:: @import-report
tags:: [procedure, import, sources, video, audio, tabular, visual, sidecar]

Covers one import request from the locators a person names to a reported set of imported sources. It does not cover text and PDF ingestion, which the sources blueprint owns, and it does not cover reviewing what a source asserts. It starts when a person hands over media, a recording or a table to bring into the domaiNN.


### NN Work: Identify the locators
slug:: identify-source-locators
step_type:: task
next:: @import-each-source
condition:: The request names one or more paths or URLs to bring in
input:: @import-request
output:: @source-locators
tool:: @ai-agent
executor:: agent
scope:: internal
List every input the person named: local file paths, folder paths, and URLs. Keep a single request that is neither a path nor a URL for the audio ingestion exception. Download a URL the environment can reach; when it cannot, report it unreachable and ask for the file instead of guessing. Never keep a temporary download under sources/import/: a copy there is an imported source with its own sidecar, and a half-written one is worse than none.

### NN Work: Import each source
slug:: import-each-source
step_type:: decision
next:: @process-video, @process-audio, @process-tabular, @process-visual
condition:: One locator per run, in the order the person gave them
input:: @source-locators
output:: @source-outcome
tool:: @ai-agent
executor:: agent
scope:: internal
Copy the file into `sources/import/` and record its sidecar. Each source takes one branch by its actual format, not by its extension alone. Ask about one, and one only, of: video, audio, tabular, visual. Sources that are text or PDF are not this procedure's work, and a locator that is already imported is not re-imported.
- branch `outcome == video`, next `@process-video`
- branch `outcome == audio`, next `@process-audio`
- branch `outcome == tabular`, next `@process-tabular`
- branch `outcome == visual`, next `@process-visual`

### NN Work: Process video
slug:: process-video
step_type:: task
next:: @report-outcomes
condition:: The source is a video with a transcript worth keeping
input:: @source-outcome
output:: @import-outcome
tool:: @ai-agent
executor:: agent
scope:: internal
Run `import_and_process_multimodal_video_procedures_NN.md`, which imports the video and keeps the frames and transcript its reading depends on.
call:: import_and_process_multimodal_video_procedures_NN.md

### NN Work: Process audio
slug:: process-audio
step_type:: task
next:: @report-outcomes
condition:: The source is a recording
input:: @source-outcome
output:: @import-outcome
tool:: @ai-agent
executor:: agent
scope:: internal
Run `import_and_transcribe_audio_procedures_NN.md`, whose human review decides whether the transcript is trusted as evidence.
call:: import_and_transcribe_audio_procedures_NN.md

### NN Work: Process tabular data
slug:: process-tabular
step_type:: task
next:: @report-outcomes
condition:: The source is a CSV, TSV or spreadsheet
input:: @source-outcome
output:: @import-outcome
tool:: @ai-agent
executor:: agent
scope:: internal
Run `import_and_structure_tabular_data_procedures_NN.md`, which turns the table into a normalized source and its sidecar.
call:: import_and_structure_tabular_data_procedures_NN.md

### NN Work: Process visual source
slug:: process-visual
step_type:: task
next:: @report-outcomes
condition:: The source is an image, a screenshot or a deck page to read
input:: @source-outcome
output:: @import-outcome
tool:: @ai-agent
executor:: agent
scope:: internal
Run `import_and_analyze_visual_source_procedures_NN.md`, which reads the image and records what it asserts.
call:: import_and_analyze_visual_source_procedures_NN.md

### NN Work: Report outcomes
slug:: report-outcomes
step_type:: task
condition:: Every locator has been processed or refused
input:: @source-locators
output:: @import-report
tool:: @ai-agent
executor:: agent
scope:: internal
Report each locator with its result: imported, refused and why, or unreachable. Name the sources written and the sidecars recorded; a person reads this instead of diffing `sources/import/`.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
scope:: internal
The AI agent that copies the sources, records their sidecars and routes each one to its format procedure.

# NN Artifact

## NN Artifact: Import Request
slug:: import-request
What the person asked to bring in, as they said it.

## NN Artifact: Source Locators
slug:: source-locators
One entry per input the person named: path or URL.

## NN Artifact: Source Outcome
slug:: source-outcome
The copied source in sources/import/ with its sidecar and the format that was detected.

## NN Artifact: Import Outcome
slug:: import-outcome
The result of the format-specific procedure: the normalized source, its reading and its sidecar.

## NN Artifact: Import Report
slug:: import-report
The per-locator account of what landed in sources/import/ and why anything was refused.

