---
level: 3
parent_spec:
  name: "procedures_V_0-10-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Using the Sources Blueprint"
---

# NN Procedure

## NN Procedure: Using the Sources Blueprint
slug:: using-the-sources-blueprint
short_name:: Import and process sources
category:: transformation
summary:: Choose the source workflow that matches the material being imported, then follow that workflow to record its outputs in the domaiNN.
inputs_required:: @source-material
outputs_expected:: @imported-source
tags:: [procedure, sources, import]

Use the import workflow for the material at hand: media and tabular sources, multimodal video, audio, visual sources, or tabular data. These workflows belong to the Sources blueprint and are available when that blueprint is installed.

### NN Work: Choose a source workflow
slug:: choose-a-source-workflow
step_type:: task
output:: @imported-source
tool:: @ai-agent
executor:: agent
scope:: internal
Use the procedure whose inputs match the source material. For a mixed media or tabular request, start `import_media_and_tabular_sources_procedures_NN.md`; it routes each item to its specific import procedure.

### NN Artifact

## NN Artifact: Source Material
slug:: source-material
kind:: file
summary:: The media, recording, image, or table supplied for import.

### NN Artifact

## NN Artifact: Imported Source
slug:: imported-source
kind:: file
verify:: human
summary:: The source document and any derived transcript, frames, or structured table created by the selected import workflow.
