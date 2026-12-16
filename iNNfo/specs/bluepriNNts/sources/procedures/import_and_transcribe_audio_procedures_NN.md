---
level: 3
parent_spec:
  name: "procedures_V_0-13-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "Audio Source Import & Transcription Procedure"
slots:
  - name: import_dir
    kind: value
    required: false
    default: "sources/import"
    type: string
    label: Import directory
    description: Domain-relative folder scanned for raw audio recordings without companion transcripts.
---

> **Experimental External Ingestion**: Audio conversion (ffmpeg) and speech-to-text transcription (Whisper/ASR engine) are external helper processes assisted by the AI agent or user environment. cogNNitive natively manages the run state, approved transcript staging, sidecar provenance, and model changesets.

# NN Procedure

## NN Procedure: Import and Transcribe Audio Sources
slug:: import-and-transcribe-audio-sources
short_name:: Transcribe audio
category:: ingestion
summary:: Discover unprocessed audio recordings, deduplicate by SHA-256, transcribe via external ASR into run outputs, require human approval before staging, cognitivize sidecars, and bind citations via changeset.
tags:: [procedure, sources, audio, transcription, asr, sidecar]

Covers one intake run from raw audio files in `{import_dir}` to validated kNNowledge models citing their approved transcripts. It does not cover installing external ASR tooling, and it never stages an unapproved transcript into `{import_dir}`. A run starts when raw audio recordings sit in `{import_dir}` without companion transcripts.

### NN Step: Discover Raw Audio Files
slug:: discover-raw-audio-files
step_type:: task
next:: @verify-and-deduplicate-sources
input:: {import_dir}
output:: @unprocessed-audio-list
tool:: @command-line-interface
executor:: engine
command:: node -e "const fs=require('fs'),p=require('path');const [d,o]=process.argv.slice(1);const A=['.mp3','.wav','.m4a','.ogg','.flac','.opus'],T=['.txt','.srt','.vtt','.md'];const out=[];const walk=x=>{for(const e of fs.readdirSync(x,{withFileTypes:true})){const f=p.join(x,e.name);const ext=p.extname(e.name).toLowerCase();if(e.isDirectory())walk(f);else if(A.includes(ext)&&!T.some(t=>fs.existsSync(f.slice(0,-ext.length)+t)))out.push(f.split(p.sep).join('/'))}};if(fs.existsSync(d))walk(d);fs.mkdirSync(p.dirname(o),{recursive:true});fs.writeFileSync(o,JSON.stringify({dir:d,audio:out.sort()},null,2)+'\n');console.log(out.length+' audio file(s) without a transcript in '+d);if(out.length===0)process.exitCode=1" "{import_dir}" "runs/{run}/outputs/unprocessed-audio-list/audio-list.json"

Running the command inventories every `.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, and `.opus` file under `{import_dir}` lacking a same-stem `.txt`, `.srt`, `.vtt`, or `.md` transcript, and writes the list into the run outputs. An empty folder fails the step so an empty batch never starts.

### NN Step: Verify and Deduplicate Sources
slug:: verify-and-deduplicate-sources
step_type:: task
next:: @transcribe-audio-via-external-asr
input:: @unprocessed-audio-list
output:: @verified-audio-ingestion-queue
tool:: @command-line-interface
executor:: engine
command:: node -e "const fs=require('fs'),p=require('path'),c=require('crypto');const [l,t,o]=process.argv.slice(1);const list=JSON.parse(fs.readFileSync(l,'utf8')).audio;const known=new Set();const walk=x=>{if(!fs.existsSync(x))return;for(const e of fs.readdirSync(x,{withFileTypes:true})){const f=p.join(x,e.name);if(e.isDirectory())walk(f);else if(e.name.endsWith('_sidecar_NN.md'))for(const m of fs.readFileSync(f,'utf8').matchAll(/^(media_)?sha256:[ ]*.?([0-9a-f]{64})/gm))known.add(m[2])}};walk('sources');const queue=[],skipped=[],stems=new Set();for(const f of list){const h=c.createHash('sha256').update(fs.readFileSync(f)).digest('hex');if(known.has(h)){skipped.push({file:f,sha256:h});continue}known.add(h);const base=p.basename(f,p.extname(f));let stem=base;for(let i=2;stems.has(stem);i++)stem=base+'-'+i;stems.add(stem);queue.push({file:f,sha256:h,transcript:t+'/'+stem+'.txt',staged:p.dirname(f).split(p.sep).join('/')+'/'+base+'.txt'})}fs.mkdirSync(p.dirname(o),{recursive:true});fs.writeFileSync(o,JSON.stringify({queue:queue,skipped:skipped},null,2)+'\n');console.log(queue.length+' queued, '+skipped.length+' skipped as already known');if(queue.length===0)process.exitCode=1" "runs/{run}/outputs/unprocessed-audio-list/audio-list.json" "runs/{run}/outputs/raw-transcript-and-subtitles" "runs/{run}/outputs/verified-audio-ingestion-queue/audio-queue.json"

Running the command hashes each listed audio file with SHA-256 and skips any file already recorded in a sidecar under `sources/` or duplicated in the batch. Each queued entry records its private transcript path inside the run outputs and its future staging path beside the audio.

### NN Step: Transcribe Audio via External ASR
slug:: transcribe-audio-via-external-asr
step_type:: task
next:: @review-the-transcripts
input:: @verified-audio-ingestion-queue
output:: @raw-transcript-and-subtitles
tool:: @asr-transcription-engine
executor:: agent

Convert each queued recording to 16 kHz mono WAV and transcribe speech with the external ASR engine (such as faster-whisper, Whisper API, or whisper.cpp) into the `transcript` paths declared in `@verified-audio-ingestion-queue`. Write nothing to `{import_dir}` at this step.

### NN Step: Review the Transcripts
slug:: review-the-transcripts
step_type:: decision
next:: [approve → @stage-transcriptions-with-media-link, reject → @record-the-rejected-batch]
input:: @raw-transcript-and-subtitles
tool:: @console
executor:: human
decision:: Are the transcripts in runs/{run}/outputs/raw-transcript-and-subtitles/ faithful enough to become citable sources?

Check each transcript in the run outputs against its recording. Record `approve` to stage and cognitivize the batch, or `reject` to stop without touching `{import_dir}`. This review is performed by the DomaiNN Maintainer.

### NN Step: Stage Transcriptions with Media Link
slug:: stage-transcriptions-with-media-link
step_type:: task
next:: @cognitivize-the-staged-transcripts
input:: @raw-transcript-and-subtitles
output:: @staged-source-import-files
tool:: @command-line-interface
executor:: engine
command:: node -e "const fs=require('fs'),p=require('path');const [q,o]=process.argv.slice(1);const queue=JSON.parse(fs.readFileSync(q,'utf8')).queue;const staged=[],missing=[],kept=[];for(const e of queue){if(!fs.existsSync(e.transcript)){missing.push(e.transcript);continue}if(fs.existsSync(e.staged)){kept.push(e.staged);continue}fs.copyFileSync(e.transcript,e.staged);staged.push(e.staged)}fs.mkdirSync(p.dirname(o),{recursive:true});fs.writeFileSync(o,JSON.stringify({staged:staged,kept:kept,missing:missing},null,2)+'\n');console.log(staged.length+' staged, '+kept.length+' already present, '+missing.length+' missing');if(missing.length>0)process.exitCode=1" "runs/{run}/outputs/verified-audio-ingestion-queue/audio-queue.json" "runs/{run}/outputs/staged-source-import-files/staged.json"

Running the command copies every approved `.txt` transcript from the run outputs beside its source audio without overwriting existing files, and writes `staged.json`. A missing transcript fails the step.

### NN Step: Cognitivize the Staged Transcripts
slug:: cognitivize-the-staged-transcripts
step_type:: task
next:: @bind-normalized-source-to-target-entity
input:: @staged-source-import-files
output:: @cognitivized-transcript-sources
tool:: @nn-mcp
executor:: agent

Call `cognitivize` on each staged transcript so it receives a co-located `_sidecar_NN.md` recording `source_file`, `sha256`, and `normalized_at`. Leave the raw audio file untouched.

### NN Step: Bind Normalized Source to Target Entity
slug:: bind-normalized-source-to-target-entity
step_type:: task
next:: @validate-target-model
input:: @cognitivized-transcript-sources
output:: @updated-domain-model
tool:: @nn-mcp
executor:: agent

Propose and apply a changeset (`propose_changeset`, `apply_change`) citing each transcript sidecar in the `sources::` field of its target kNNowledge elements. Confirm any ambiguous entity mapping with the DomaiNN Maintainer before applying.

### NN Step: Validate Target Model
slug:: validate-target-model
step_type:: task
input:: @updated-domain-model
output:: @verified-target-domain-model
tool:: @nn-mcp
executor:: agent

Run `validate_knowledge` and `resolve_sources` on every updated model to confirm zero broken references and zero schema violations, then close the run with outcome `completed`.

### NN Step: Record the Rejected Batch
slug:: record-the-rejected-batch
step_type:: task
input:: @raw-transcript-and-subtitles
output:: @rejected-batch-note
tool:: @ai-agent
executor:: agent

Write the reviewer's rejection notes and queued audio list to `@rejected-batch-note` and close the run with outcome `failed`. Leave `{import_dir}` and all kNNowledge models untouched.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
Agent coordinating external transcription and rejection bookkeeping.

## NN Tools: Command Line Interface
slug:: command-line-interface
Local Node.js runtime executing the portable engine discovery, deduplication, and staging commands.

## NN Tools: ASR Transcription Engine
slug:: asr-transcription-engine
External speech-to-text tooling (faster-whisper, Whisper API, whisper.cpp, ffmpeg) generating raw transcripts.

## NN Tools: Console
slug:: console
DomaiNN console where the DomaiNN Maintainer reviews draft transcripts and records approval or rejection.

## NN Tools: nn-mcp
slug:: nn-mcp
MCP server providing `cognitivize`, `propose_changeset`, `apply_change`, `validate_knowledge`, and `resolve_sources`.

# NN Artifact

## NN Artifact: Unprocessed Audio List
slug:: unprocessed-audio-list
kind:: file
at:: runs/{run}/outputs/unprocessed-audio-list/audio-list.json
verify:: file:runs/{run}/outputs/unprocessed-audio-list/audio-list.json
Discovered audio recordings in `{import_dir}` missing companion transcripts.

## NN Artifact: Verified Audio Ingestion Queue
slug:: verified-audio-ingestion-queue
kind:: file
at:: runs/{run}/outputs/verified-audio-ingestion-queue/audio-queue.json
verify:: file:runs/{run}/outputs/verified-audio-ingestion-queue/audio-queue.json
Deduplicated audio queue with private run transcript paths and target staging paths.

## NN Artifact: Raw Transcript and Subtitles
slug:: raw-transcript-and-subtitles
kind:: file
at:: runs/{run}/outputs/raw-transcript-and-subtitles/summary.md
verify:: human
Draft transcripts generated by external ASR inside the run's private outputs awaiting human review.

## NN Artifact: Staged Source Import Files
slug:: staged-source-import-files
kind:: file
at:: runs/{run}/outputs/staged-source-import-files/staged.json
verify:: file:runs/{run}/outputs/staged-source-import-files/staged.json
Manifest of approved transcripts copied beside their source audio in `{import_dir}`.

## NN Artifact: Cognitivized Transcript Sources
slug:: cognitivized-transcript-sources
kind:: file
at:: runs/{run}/outputs/cognitivized-transcript-sources/manifest.md
verify:: human
Staged transcripts with co-located `_sidecar_NN.md` provenance files ready for citation.

## NN Artifact: Updated Domain Model
slug:: updated-domain-model
kind:: changeset
Applied changeset binding transcript sidecar citations into target Level 3 kNNowledge elements.

## NN Artifact: Verified Target Domain Model
slug:: verified-target-domain-model
kind:: file
at:: runs/{run}/outputs/verified-target-domain-model/report.md
verify:: human
Validation confirmation from `validate_knowledge` and `resolve_sources`.

## NN Artifact: Rejected Batch Note
slug:: rejected-batch-note
kind:: file
at:: runs/{run}/outputs/rejected-batch-note/review-rejected.md
verify:: file:runs/{run}/outputs/rejected-batch-note/review-rejected.md
Reviewer rationale and queued audio list explaining why the batch was rejected.

# NN Roles

## NN Roles: AI Agent
slug:: ai-agent-role
scope:: internal
Agent executing transcription orchestration, cognitivization, and citation changesets.

## NN Roles: DomaiNN Maintainer
slug:: domain-maintainer
scope:: internal
Maintainer approving draft transcripts and entity mappings before publication.
