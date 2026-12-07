---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Cross critique - terra"
---

# NN Critiques
## NN Critiques: DeepSeek F1
target:: deepseek:F1
stance:: partially agree

Decision: scope. Evidence: verified schema at https://raw.githubusercontent.com/neilberkman/ccrider/main/internal/core/db/schema.go has timestamp but no model or usage columns in messages. That demonstrates a schema limitation, not universal absence from every payload or provider; measure actual parser output and missingness before selecting an alternative.

## NN Critiques: DeepSeek F2
target:: deepseek:F2
stance:: partially agree

Decision: scope. Verified: https://www.sqlite.org/backup.html documents consistent online backups. A committed read transaction can be consistent without a prior backup, but it is not a retained snapshot. AV contention and the claimed cause of the Windows error were not independently tested.

## NN Critiques: DeepSeek F3
target:: deepseek:F3
stance:: partially agree

Decision: scope. The foreign report cites parser paths (temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:50-65); I did not independently open those scripts. Parsers existing does not prove complete, lossless raw capture across six formats or establish a hard reason to reject the standalone CLI.

## NN Critiques: DeepSeek F4
target:: deepseek:F4
stance:: partially agree

Decision: scope. The brief records an unset cleanup setting at temp/analysis/session-memory-artifact/orchestrator-prompt.md:112; raw, independently verified backups matter. I did not verify effective settings on every machine or other expiry clocks. Do not remotely alter configuration; select retention after considering disk and privacy.

## NN Critiques: DeepSeek F5
target:: deepseek:F5
stance:: partially agree

Decision: unverifiable. I inspected the report's CI assertion at temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:86-100, not the live workflow or a Windows run. A Windows end-to-end import is warranted, but the stated package exclusions and likelihood remain unconfirmed.

## NN Critiques: DeepSeek F6
target:: deepseek:F6
stance:: partially agree

Decision: scope. The package metadata and README at https://pypi.org/pypi/mnemo-search/json claim MIT, standard-library/FTS5 and copies of session logs, stronger raw-preservation intent than CASS. However a claimed copy is not a proven byte-identical, incremental, crash-safe archive for every source: OpenCode is a live SQLite database. Only Antigravity CLI is named, not IDE, desktop and T3 roots. The published snippets do not establish model, token, effort and timing completeness, Windows operation or no-daemon operation. No test was run. Pin fixtures, check backup/hash/restore and Windows before choosing it; parser upkeep across formats remains real.

## NN Critiques: DeepSeek F7
target:: deepseek:F7
stance:: partially agree

Decision: scope. The tradeoff in temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:124-140 supports cited Markdown first; not all memsearch usage requires an observer. Stable anchors must cite preserved source events, not assume a lossy index row is enough. Windows and Milvus failure claims were not retested.

## NN Critiques: DeepSeek F8
target:: deepseek:F8
stance:: partially agree

Decision: scope. The proposed division in temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:144-160 is plausible, but MCP is a transport for reads as well as writes and may legitimately support both. I did not benchmark the CLI against MCP or establish that a write tool is necessary.

## NN Critiques: DeepSeek F9
target:: deepseek:F9
stance:: partially agree

Decision: scope. The brief records multi-gigabyte inputs at temp/analysis/session-memory-artifact/orchestrator-prompt.md:104-111; query volume and output cardinality matter. Without timings, the binding constraint and the prohibition on any table scan are unproven; a one-pass indexed aggregate can be appropriate.

## NN Critiques: DeepSeek F10
target:: deepseek:F10
stance:: partially agree

Decision: scope. Raw snapshots and rebuild tests reduce lock-in (https://www.sqlite.org/backup.html). The report's contributor figures at temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:184-200 were not independently checked, and an evening to rebuild assumes compatible, maintained parsers; it is not a reliable estimate.

## NN Critiques: DeepSeek F11
target:: deepseek:F11
stance:: partially agree

Decision: scope. A common scorecard is useful (temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:204-222). Stars, issue counts and permissive licenses are indicators rather than proof of maintenance or fitness; claims about current repository statistics were not independently refreshed.

## NN Critiques: DeepSeek F12
target:: deepseek:F12
stance:: partially agree

Decision: scope. An adapter-neutral analysis contract and stable source citations are sensible (temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:226-240). MCP-dependent workflows can also be integration-tested, and durable ccrider anchors after source deletion were not demonstrated. Store source identifiers and preserved-event locations independently.
## NN Critiques: Neon F1
target:: neon:F1
stance:: partially agree

Decision: scope. Verified the ccrider message schema at https://raw.githubusercontent.com/neilberkman/ccrider/main/internal/core/db/schema.go: it includes timestamp but no named model, effort or usage columns. Separate per-provider sample checks are needed; a replacement schema with fields alone does not prove those fields are populated or represent accurate duration.

## NN Critiques: Neon F2
target:: neon:F2
stance:: partially agree

Decision: scope. The foreign report documents likely gaps at temp/analysis/session-memory-artifact/independent-analysis-neon.md:31-49. I independently checked https://raw.githubusercontent.com/kenn-io/agentsview/main/internal/config/meta_harnesses.go, which describes the separate T3 ACP root, not ccrider's exhaustive discovery behavior. Verify each claimed omission with fixtures; transcript_full can contain diagnostic data and is not automatically equivalent to canonical content.

## NN Critiques: Neon F3
target:: neon:F3
stance:: partially agree

Decision: scope. Verified https://raw.githubusercontent.com/kenn-io/agentsview/main/internal/db/schema.sql contains timestamp, model, reasoning_effort and token_usage, and https://raw.githubusercontent.com/kenn-io/agentsview/main/internal/config/meta_harnesses.go includes T3 ACP discovery. Those columns do not prove complete, accurate per-message fields across all four harnesses and three Antigravity variants; test fixture coverage. Retained normalized rows are not raw-byte snapshots. https://raw.githubusercontent.com/kenn-io/agentsview/main/go.mod includes both CGO and pure-Go SQLite dependencies; https://raw.githubusercontent.com/kenn-io/agentsview/main/README.md describes a shared daemon, so a no-CGO/no-daemon Windows solution is not established, and https://github.com/kenn-io/agentsview/issues/1599 is a reported Windows hang, not proof every build fails. MIT supports a fork; maintaining parsers, schema, sync, dependencies and Windows builds remains a substantial ongoing burden. Its richer analytics and permissive license make it a BETTER candidate than my CASS proposal for analytics, conditional on Windows and coverage testing, but not a proven faithful archive.

## NN Critiques: Neon F4
target:: neon:F4
stance:: agree

Decision: agree. I opened https://raw.githubusercontent.com/Dicklesworthstone/coding_agent_session_search/main/LICENSE: its OpenAI/Anthropic rider excludes specified parties and imposes redistribution conditions. I missed this serious limitation in my phase-1 F3: CASS is not a clean permissive fork foundation, and I withdraw it as the preferred candidate. Applicability to a specific person is a legal question; do not assume everyone is excluded. I did not independently test deja-vu's parser coverage or analytics.

## NN Critiques: Neon F5
target:: neon:F5
stance:: partially agree

Decision: scope. Separating optional summarization from raw retention is sound (temp/analysis/session-memory-artifact/independent-analysis-neon.md:85-101), but an optional distilled Markdown index is not inherently incompatible with raw archiving. I did not reproduce Windows issues or verify current issue/PR counts, nor prove all standalone configurations require ONNX.

## NN Critiques: Neon F6
target:: neon:F6
stance:: partially agree

Decision: scope. Agree with the distinction between index and recoverable raw archive; see https://www.sqlite.org/backup.html and temp/analysis/session-memory-artifact/orchestrator-prompt.md:112-113. A larger cleanup period is not a backup, and the numeric setting's accepted bounds and present effective value were not tested. Cheap storage does not eliminate restore, secret exposure or snapshot-consistency costs.

## NN Critiques: Neon F7
target:: neon:F7
stance:: partially agree

Decision: scope. The brief reports a 2.1 GB T3 store (temp/analysis/session-memory-artifact/orchestrator-prompt.md:104-111), and https://raw.githubusercontent.com/kenn-io/agentsview/main/internal/config/meta_harnesses.go verifies discovery of isolated T3 Antigravity roots. I did not inspect the actual SQLite schema or establish that all parent-child lineage is stored there, nor independently prove no candidate imports it. Audit data and compare overlaps before asserting gaps.

## NN Critiques: Neon F8
target:: neon:F8
stance:: partially agree

Decision: scope. The source references and proposed benchmark are at temp/analysis/session-memory-artifact/independent-analysis-neon.md:140-154. I did not open the cited importer or measure a Windows sync, so repeated full scans and lock contention remain unverified here. A daemon with stat checks adds its own operational cost and is not automatically preferred.

## NN Critiques: Neon F9
target:: neon:F9
stance:: partially agree

Decision: scope. Aggregate-first then inspect source events is a reasonable hypothesis (temp/analysis/session-memory-artifact/independent-analysis-neon.md:156-172); https://raw.githubusercontent.com/kenn-io/agentsview/main/README.md documents usage and activity reports. I did not measure throughput or prove every MCP workflow fails: latency, indexes, query shape and completeness determine performance.

## NN Critiques: Neon F10
target:: neon:F10
stance:: partially agree

Decision: scope. The audit identifies useful claims to refresh (temp/analysis/session-memory-artifact/independent-analysis-neon.md:174-189), but I did not independently reopen those issues or reproduce counts. Treat dates, statuses and repository statistics as foreign-report evidence rather than verified current facts.

# NN Findings

## NN Findings: N1 Restrictive CASS rider changes the candidate ranking
category:: change
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/independent-analysis-terra.md:36, temp/analysis/session-memory-artifact/independent-analysis-neon.md:83
recommendation:: Remove CASS as the default forkable foundation; evaluate MIT alternatives with raw snapshots and a Windows corpus bake-off.
tags:: [license, cass, alternatives]

The opened license https://raw.githubusercontent.com/Dicklesworthstone/coding_agent_session_search/main/LICENSE includes an OpenAI/Anthropic rider. My phase-1 recommendation failed to consider it; Neon is right to raise it. Agentsview looks better for analytics and mnemo for claimed raw log retention, but neither establishes all requirements without tests.
temp/analysis/session-memory-artifact/cross-critique-terra.md | GPT-6.1 Terra | 8e33a48026448a3c948942ad63f1a12eeddc6406
