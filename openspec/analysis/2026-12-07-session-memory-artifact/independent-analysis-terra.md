---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Independent analysis - terra"
---

# NN Findings

## NN Findings: F1 A searchable index is not a faithful archive
category:: change
impact:: high
effort:: medium
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:28, temp/analysis/session-memory-artifact/orchestrator-prompt.md:35, temp/analysis/session-memory-artifact/orchestrator-prompt.md:109
recommendation:: Preserve and verify independent raw source snapshots before retention expiry; treat search indexes as disposable projections.
tags:: [archive, fidelity, antigravity]

The brief measures Antigravity's transcript_full.jsonl, but ccrider's official README says it imports canonical transcript.jsonl and excludes the diagnostic transcript. This is a material mismatch, not proof either file contains every desired event. ccrider's searchable message database is not evidence that raw events, tool payloads, timestamps, model metadata, or subagent relationships survive. Archive both relevant raw files where present and inventory/hash snapshots; test restoration and compare per-provider event coverage before deleting anything. Source opened: https://raw.githubusercontent.com/neilberkman/ccrider/main/README.md .

## NN Findings: F2 SQLite source snapshots need consistency, not file copies
category:: improvement
impact:: high
effort:: medium
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:110
recommendation:: Use SQLite's online backup API for live databases and verify snapshot integrity and restoreability.
tags:: [archive, sqlite, concurrency]

The proposal includes an active OpenCode SQLite database. SQLite's official backup documentation describes locking requirements and the online backup API; a naive copy of the main file during writes is not a reliable general snapshot. A read-only indexer connection does not itself produce a restorable historical copy. Define a consistent backup cadence, include associated non-SQLite artifacts, and run periodic restore tests. Source opened: https://www.sqlite.org/backup.html .

## NN Findings: F3 Test CASS as a serious alternative, not a proven winner
category:: improvement
impact:: medium
effort:: medium
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:35, temp/analysis/session-memory-artifact/orchestrator-prompt.md:125
recommendation:: Run a read-only Windows corpus bake-off between ccrider and coding_agent_session_search before choosing the indexer.
tags:: [alternatives, cass, windows]

The official coding_agent_session_search (CASS) README claims Windows support and connectors for Claude Code, Codex, OpenCode, and Antigravity, plus lexical retrieval and local SQLite; it is a candidate the brief omitted. It also describes Tantivy and substantial index-maintenance machinery, so it may be a worse fit for the clean/simple priority. Connector breadth is not proof of coverage of all three Antigravity variants, fidelity, actual adoption, recency, or lower debt; compare real session counts, model/timing retrieval, install burden, failure handling and source immutability before calling it better. Source opened: https://raw.githubusercontent.com/Dicklesworthstone/coding_agent_session_search/main/README.md .

## NN Findings: F4 Do not assume one shared memsearch index works automatically
category:: improvement
impact:: medium
effort:: low
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:38, temp/analysis/session-memory-artifact/orchestrator-prompt.md:91
recommendation:: Start with cited Markdown and lexical search; add memsearch only after a measurable recall deficit and configure shared collections deliberately.
tags:: [memsearch, simplicity, configuration]

The official configuration documentation says the current Claude Code, Codex, OpenCode, OpenClaw, DSH, and Pi plugins use directory-derived collections and require consistent configuration to share an index. It lists ONNX as an optional embedding-provider installation with a roughly 558 MB model, alongside other providers; claiming that ONNX is universally required is too strong. A shared Markdown knowledge layer can be useful without running per-turn summarization hooks, vector infrastructure, or semantic search. Sources opened: https://raw.githubusercontent.com/zilliztech/memsearch/main/docs/home/configuration.md and https://raw.githubusercontent.com/zilliztech/memsearch/main/README.md .

## NN Findings: F5 MCP exposes more authority than retrospective search needs
category:: improvement
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:41, temp/analysis/session-memory-artifact/orchestrator-prompt.md:59
recommendation:: Prefer a narrowly scoped read-only search interface, and gate lesson writes behind explicit review.
tags:: [security, mcp, privacy]

ccrider documents both retrieval and state-changing coordination tools: generate_session_anchor saves an anchor, while send_session_signal posts a signal. Thus source-read-only is not equivalent to a read-only MCP server. Past transcripts may also contain secrets and adversarial instructions; treat retrieved text as untrusted data rather than instructions, restrict project scope and filesystem access, and redact or withhold sensitive excerpts. MCP can be convenient for agents but is optional if a local CLI satisfies the same search requirements. Source opened: https://raw.githubusercontent.com/neilberkman/ccrider/main/README.md .

## NN Findings: F6 Measure model and duration completeness independently
category:: improvement
impact:: high
effort:: medium
risk:: low
evidence:: inferred
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:23, temp/analysis/session-memory-artifact/orchestrator-prompt.md:114
recommendation:: Build a provider-by-provider sample audit for event timestamps, model identity, parent-child sessions, token usage, and missing values before promising analytics.
tags:: [analytics, fidelity, benchmarking]

The brief lists rich Claude event fields but does not establish that ccrider retains or exposes them for every harness. Search-session and message retrieval support in its documentation is not evidence that model switches, elapsed active time, retries, or parent-child links can be reconstructed consistently. Distinguish wall-clock span from active work, record unknown rather than inventing model or timing, and compare matched raw events against indexed outputs. No 30-day throughput claim follows from total directory sizes alone. Source opened: https://raw.githubusercontent.com/neilberkman/ccrider/main/README.md .

## NN Findings: F7 Retention and maintenance need explicit recovery objectives
category:: improvement
impact:: high
effort:: medium
risk:: low
evidence:: inferred
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:23, temp/analysis/session-memory-artifact/orchestrator-prompt.md:112
recommendation:: Define snapshot frequency, lag alert, retention duration, version-pinned parser fixtures, and a tested rebuild procedure.
tags:: [retention, maintainability, migration]

A 30-day raw-analysis objective fails if source cleanup happens before a successful capture or the parser silently stops understanding a format. The documented ccrider sync is an import into its own database, not a backup or a guarantee of compatibility with future harness versions. Preserve source bytes and a manifest recording source, capture time, hash and parser version; maintain anonymized representative fixtures and compare source-to-index coverage after updates. If the maintainer stops, raw files remain portable but a replacement parser still has a real, currently unmeasured engineering cost. Source opened: https://raw.githubusercontent.com/neilberkman/ccrider/main/README.md .

## NN Findings: F8 Confidence in the brief's numerical and issue claims is limited
category:: improvement
impact:: medium
effort:: low
risk:: low
evidence:: unverified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:50, temp/analysis/session-memory-artifact/orchestrator-prompt.md:77, temp/analysis/session-memory-artifact/orchestrator-prompt.md:87
recommendation:: Recheck release dates, issue states, contributor concentration, Windows fixes, and local corpus measurements before relying on them for selection.
tags:: [verification, limitations]

GitHub's unauthenticated API returned a rate-limit error during this review, so the exact issue counts, contributor statistics, recency, version dates, and individual issue status were not independently established. The two issue pages were opened, but their rendered content was not reliably extracted; do not treat their claims as verified. This research did not inspect the user's private transcript corpus or measure parser behavior, and no claim that either candidate wins on actual use or low debt is justified. API response opened: https://api.github.com/repos/neilberkman/ccrider ; issue pages opened: https://github.com/neilberkman/ccrider/issues/38 and https://github.com/zilliztech/memsearch/issues/911 .
