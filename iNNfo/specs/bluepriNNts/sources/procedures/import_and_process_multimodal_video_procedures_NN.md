---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "Multimodal Video Source Import & Processing Procedure"
slots:
  - name: import_dir
    kind: value
    required: false
    default: "sources/import"
    type: string
    label: Import directory
    description: Domain-relative folder scanned for raw video recordings without companion transcripts.
---

> **Experimental External Ingestion**: Audio extraction (ffmpeg), speech-to-text transcription (ASR), and keyframe slide OCR are external helper processes assisted by the AI agent or user environment. cogNNitive natively manages run outputs, human review, sidecar provenance in `sources/import/`, and model changesets.

# NN Procedure

## NN Procedure: Import and Process Multimodal Video
slug:: import-and-process-multimodal-video
short_name:: Import and process video
category:: ingestion
summary:: Discover and deduplicate video recordings, extract audio and keyframes, align speech transcripts with slide OCR in run outputs, require human approval, cognitivize sidecars in sources/import/, and bind citations via changeset.
tags:: [procedure, sources, video, multimodal, asr, ocr, sidecar]

Covers one batch of video recordings or screencasts from `{import_dir}` to validated kNNowledge models citing their aligned multimodal transcripts. It does not cover installing external media decoders or editing domain models beyond `sources::` citations. A run starts when raw video files sit in `{import_dir}` without companion Markdown transcripts.

### NN Step: Discover Raw Video Files
slug:: discover-raw-video-files
step_type:: task
next:: @deduplicate-video-sources
input:: {import_dir}
output:: @unprocessed-video-list
tool:: @ai-agent
executor:: agent

Scan `{import_dir}` for `.mp4`, `.mkv`, `.webm`, and `.mov` files lacking a companion Markdown transcript, and record their paths and SHA-256 hashes in the run outputs.

### NN Step: Deduplicate Video Sources
slug:: deduplicate-video-sources
step_type:: decision
decision:: Does the discovered video list hold any recording whose SHA-256 is not already recorded in a sidecar under sources/?
next:: [has-new → @extract-audio-and-keyframes, none-new → @close-empty-video-batch]
input:: @unprocessed-video-list
tool:: @ai-agent
executor:: agent

Compare each video's SHA-256 against existing `_sidecar_NN.md` records under `sources/`. Record `has-new` when at least one unseen recording remains, or `none-new` to stop cleanly.

### NN Step: Extract Audio and Keyframes
slug:: extract-audio-and-keyframes
step_type:: task
next:: @transcribe-and-ocr-video
input:: @unprocessed-video-list
output:: @extracted-media-tracks
tool:: @media-processing-tool
executor:: agent

Extract the 16 kHz mono WAV audio track and chapter/slide keyframes for each queued video into `runs/{run}/outputs/extracted-media-tracks/`. Leave `{import_dir}` untouched at this step.

### NN Step: Transcribe Speech and OCR Slides
slug:: transcribe-and-ocr-video
step_type:: task
next:: @review-video-synthesis
input:: @extracted-media-tracks
output:: @multimodal-transcript-draft
tool:: @multimodal-extraction-engine
executor:: agent
max_attempts:: 3

Transcribe the extracted audio with speech-to-text, run OCR on keyframe slides, and align both into a timestamped Markdown draft inside `runs/{run}/outputs/multimodal-transcript-draft/`.

### NN Step: Review Video Synthesis
slug:: review-video-synthesis
step_type:: decision
decision:: Is the aligned video transcript and slide synthesis faithful enough to stage as a citable source?
next:: [approve → @stage-and-cognitivize-video, revise → @transcribe-and-ocr-video, reject → @close-empty-video-batch]
input:: @multimodal-transcript-draft
tool:: @console
executor:: human

Review the aligned transcript and slide notes in the run outputs against the recording. Record `approve` to stage and cognitivize, `revise` to correct extraction gaps, or `reject` to close without staging. This review is performed by the DomaiNN Maintainer.

### NN Step: Stage and Cognitivize Video Source
slug:: stage-and-cognitivize-video
step_type:: task
next:: @bind-video-citations
input:: @multimodal-transcript-draft
output:: @cognitivized-video-sources
tool:: @nn-mcp
executor:: agent

Write each approved multimodal Markdown document into `{import_dir}` under the source video's base name, then call `cognitivize` to generate co-located `_sidecar_NN.md` provenance linking the companion media file.

### NN Step: Bind Video Citations
slug:: bind-video-citations
step_type:: task
next:: @validate-video-model
input:: @cognitivized-video-sources
output:: @video-citation-changeset
tool:: @nn-mcp
executor:: agent

Propose and apply a changeset (`propose_changeset`, `apply_change`) citing the cognitivized video sidecar in `sources::` on the target Level 3 kNNowledge elements.

### NN Step: Validate Target Model
slug:: validate-video-model
step_type:: task
input:: @video-citation-changeset
output:: @verified-target-domain-model
tool:: @nn-mcp
executor:: agent

Run `validate_knowledge` and `resolve_sources` on every updated model to verify every reference resolves cleanly, then close the run with outcome `completed`.

### NN Step: Close Empty or Rejected Video Batch
slug:: close-empty-video-batch
step_type:: task
tool:: @ai-agent
executor:: agent

Record why no video transcripts were staged and close the run without modifying `{import_dir}` or kNNowledge models.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
Agent coordinating video discovery, deduplication, and batch closure.

## NN Tools: Media Processing Tool
slug:: media-processing-tool
External ffmpeg utility demuxing audio tracks and extracting keyframe slides.

## NN Tools: Multimodal Extraction Engine
slug:: multimodal-extraction-engine
External speech-to-text (Whisper) and OCR/Vision tools producing aligned transcript and slide drafts.

## NN Tools: Console
slug:: console
DomaiNN console where the DomaiNN Maintainer reviews draft video syntheses and approves staging.

## NN Tools: nn-mcp
slug:: nn-mcp
MCP server providing `cognitivize`, `propose_changeset`, `apply_change`, `validate_knowledge`, and `resolve_sources`.

# NN Artifact

## NN Artifact: Unprocessed Video List
slug:: unprocessed-video-list
kind:: file
at:: runs/{run}/outputs/unprocessed-video-list/video-list.json
verify:: human
Discovered video recordings and SHA-256 hashes pending deduplication.

## NN Artifact: Extracted Media Tracks
slug:: extracted-media-tracks
kind:: file
at:: runs/{run}/outputs/extracted-media-tracks/manifest.json
verify:: human
Intermediate WAV audio tracks and PNG keyframe images held privately inside the run outputs.

## NN Artifact: Multimodal Transcript Draft
slug:: multimodal-transcript-draft
kind:: file
at:: runs/{run}/outputs/multimodal-transcript-draft/synthesis.md
verify:: human
Timestamped speech transcript aligned with slide OCR text awaiting human approval.

## NN Artifact: Cognitivized Video Sources
slug:: cognitivized-video-sources
kind:: file
at:: runs/{run}/outputs/cognitivized-video-sources/manifest.md
verify:: human
Approved multimodal Markdown sources in `{import_dir}` with co-located `_sidecar_NN.md` provenance.

## NN Artifact: Video Citation Changeset
slug:: video-citation-changeset
kind:: changeset
Applied changeset citing cognitivized video sidecars in `sources::` on target kNNowledge elements.

## NN Artifact: Verified Target Domain Model
slug:: verified-target-domain-model
kind:: file
at:: runs/{run}/outputs/verified-target-domain-model/report.md
verify:: human
Validation confirmation from `validate_knowledge` and `resolve_sources`.
