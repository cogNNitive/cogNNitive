---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Independent analysis - neon"
---

# NN Findings

## NN Findings: F1 ccrider drops models, token usage, thinking duration, and effort
category:: change
impact:: high
effort:: high
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:24-26, temp/analysis/session-memory-artifact/orchestrator-prompt.md:114-117
recommendation:: Do not use ccrider as the sole indexer if Priority #5 ("how long things took and which models were used") is a hard requirement; adopt an indexer whose schema preserves per-message model, token usage, reasoning effort, and duration metrics (see F3).
tags:: [ccrider, schema, analytics, priority-5]

The brief lists seeing "how long things took and which models were used" as Priority #5 and explicitly catalogs Claude Code's per-event JSONL fields (`message.model`, `requestedModel`, `usage.*`, `thinkingDurationMs`, `effort`). However, inspecting `ccrider`'s actual schema and parsers shows that none of those fields are parsed or stored:

- In [schema.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/db/schema.go), `sessions` stores only `created_at` and `updated_at` (coarse wall-clock span, not active execution or thinking time), and neither `sessions`, `messages`, nor `tool_uses` has columns for `model`, `requested_model`, token counts, cost, `thinking_duration_ms`, or `effort`.
- In [migrations.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/db/migrations.go), all 12 migrations add zero model/usage/duration columns to session or message tables (only `tokens_approx` inside optional LLM-summary tables at lines 176 and 192).
- In [pkg/ccsessions/parser.go](https://github.com/neilberkman/ccrider/blob/main/pkg/ccsessions/parser.go) (lines 12–69), `rawEntry` and `ParsedMessage` omit `model`, `requestedModel`, `usage`, `thinkingDurationMs`, and `effort`, discarding them at ingest time.
- In [internal/core/db/stats.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/db/stats.go) (lines 20–100), `GetStats()` only computes total sessions, total messages, total tool uses, oldest/newest timestamp, and most active project.

As a result, `ccrider` can search conversation text, but it cannot answer model-mix, token-spend, or duration questions over the last 30 days.

## NN Findings: F2 ccrider silently excludes large parts of this machine's transcripts
category:: change
impact:: high
effort:: medium
risk:: high
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:105-110
recommendation:: Replace ccrider or patch/verify coverage for Claude subagents, Codex archived rollouts, OpenCode child sessions, Antigravity full transcripts, and T3 Code Antigravity ACP roots before relying on it as a cross-agent archive.
tags:: [ccrider, coverage, data-loss, antigravity, codex, opencode, claude-code]

Verification of `ccrider`'s default source discovery and parsers reveals five concrete coverage gaps against the files measured on this machine:

1. **Claude Code subagents are skipped by default.** [internal/core/importer/sync.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/importer/sync.go) sets `SkipSubagents: true` (line 95), and [internal/core/importer/session_files.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/importer/session_files.go) (line 39) filters out `/subagents/` paths and `agent-*` files. The brief specifically notes that the 358 Claude Code sessions on disk include `<session-id>/subagents/agent-*.jsonl`.
2. **Codex archived rollouts are not scanned.** `sync.go` (line 100) scans only `~/.codex/sessions`. A repository-wide code search for `archived_sessions` in `neilberkman/ccrider` returns 0 matches; PR #45 only added `.jsonl.zst` support inside `sessions/`, leaving `~/.codex/archived_sessions/` unindexed.
3. **Antigravity roots are hardcoded and miss T3 Code ACP instances.** [pkg/antigravitysessions/parser.go](https://github.com/neilberkman/ccrider/blob/main/pkg/antigravitysessions/parser.go) (lines 80–91) hardcodes `DefaultRoots()` to `~/.gemini/antigravity-cli`, `~/.gemini/antigravity-ide`, and `~/.gemini/antigravity`, and [internal/core/config/config.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/config/config.go) exposes no custom-root configuration. Antigravity ACP conversations launched by T3 Code under `~/.t3/userdata/providers/antigravity/<hash>/antigravity-acp/brain/` are invisible to `ccrider`.
4. **Antigravity `transcript_full.jsonl` is explicitly excluded.** `pkg/antigravitysessions/parser.go` (lines 99–103) reads only compact `transcript.jsonl` and intentionally skips `transcript_full.jsonl` (the 179 MB file set measured in the brief), losing truncated tool payloads and full context.
5. **OpenCode child/subtask sessions are excluded.** [pkg/opencodesessions/parser.go](https://github.com/neilberkman/ccrider/blob/main/pkg/opencodesessions/parser.go) (line 225) filters `WHERE s.parent_id IS NULL`, omitting subtask sessions stored in `opencode.db`.

For a developer who explicitly wants retrospective error and friction analysis across all four agents, missing subagents, archived Codex sessions, and T3-hosted Antigravity conversations creates silent blind spots where multi-agent failures concentrate.

## NN Findings: F3 kenn-io/agentsview is an unconsidered candidate that directly beats ccrider on analytics, coverage, and bus factor
category:: change
impact:: high
effort:: medium
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:31-63
recommendation:: Evaluate `kenn-io/agentsview` (MIT, Go) as the primary local archive, analytics engine, and read-only MCP server instead of `ccrider`, testing its standalone CLI/daemon on Windows 11 before committing.
tags:: [agentsview, alternatives, architecture, windows, mcp, analytics]

The brief omitted [kenn-io/agentsview](https://github.com/kenn-io/agentsview) (formerly `wesm/agentsview`), an active, free, local-first Go/SQLite session archive and analytics platform that matches all five stated priorities far better than `ccrider`:

- **Recency, license, and bus factor:** MIT-licensed Go binary, created 2026-02-19, 6,635 stars, 700 forks, latest release `v0.50.0` (2026-12-05), >100 commits in the last 30 days. Unlike `ccrider` (single maintainer `neilberkman` with 244 of ~269 commits), `agentsview` has four active core contributors (`rodboev` 702, `wesm` 695, `mariusvniekerk` 328, `cpcloud` 270).
- **Complete four-agent + T3 Code coverage:** Ships dedicated parsers for Claude Code including subagent lineage and cost state (`internal/parser/claude.go`, `claude_subagent_continuation.go`, `claude_cost_state.go`), Codex including `archived_sessions` (39 code references) and `.zst` decompression (`zstd_decoder.go`), OpenCode v1 and v2 (`opencode.go`, `opencode_v2.go`), and Antigravity (`antigravity.go`, `antigravity_brain_transcript.go`, `antigravity_cli_provider.go`). Crucially, [internal/config/meta_harnesses.go](https://github.com/kenn-io/agentsview/blob/main/internal/config/meta_harnesses.go) (lines 30–42) natively auto-discovers T3 Code's isolated Antigravity ACP container at `~/.t3/userdata/providers/antigravity` (`T3CODE_HOME`).
- **Priority #5 built in (zero LLM cost):** [internal/db/schema.sql](https://github.com/kenn-io/agentsview/blob/main/internal/db/schema.sql) stores per-message `model`, `reasoning_effort`, `token_usage`, `context_tokens`, `thinking_text`, and per-session quality/compaction/runaway-loop/secret-leak/friction metrics, with `source_missing_at` explicitly preserving archived rows if source files disappear. Its [Friction Log](https://github.com/kenn-io/agentsview/blob/main/docs/quality.md) computes daily deterministic digests of failing tools, recurring errors, workarounds, and interruptions linked to exact messages without calling an LLM.
- **Analytical read-only MCP server:** [docs/mcp.md](https://github.com/kenn-io/agentsview/blob/main/docs/mcp.md) (lines 429–525) exposes `get_activity_report` (agent minutes, sessions, tokens, cost by model/project/agent), `get_session_usage`, `compare_usage`, `get_quality_signals`, `get_tool_usage`, `get_tool_calls`, `get_child_sessions`, and experimental local `Recall` ([docs/recall.md](https://github.com/kenn-io/agentsview/blob/main/docs/recall.md)).

**Trade-offs to verify locally on Windows 11:** `agentsview` is a larger system than `ccrider` (90 open issues, 32 open PRs, background daemon + web UI + optional desktop app). Its `go.mod` includes CGO SQLite (`github.com/mattn/go-sqlite3`) alongside `modernc.org/sqlite` and `sqlite-vec-go-bindings`, and two open Windows issues warrant a pre-adoption smoke test: [#1599](https://github.com/kenn-io/agentsview/issues/1599) (Windows Sync CI hang in a SQLite cgo call) and [#1153](https://github.com/kenn-io/agentsview/issues/1153) (CrowdStrike false positive on the desktop `.exe` installer; the standalone CLI installs via `irm https://agentsview.io/install.ps1 | iex`).

## NN Findings: F4 Other active cross-agent alternatives (deja-vu and cass) were missed, with distinct trade-offs
category:: improvement
impact:: medium
effort:: low
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:31-73
recommendation:: Record `vshulcz/deja-vu` as the lightweight zero-LLM search runner-up (if analytics are handled separately) and explicitly reject `coding_agent_session_search` (`cass`) due to its non-OSI license rider.
tags:: [alternatives, deja-vu, cass, licensing]

Two other actively maintained cross-agent indexers support all four target harnesses and were absent from the brief:

1. **[vshulcz/deja-vu](https://github.com/vshulcz/deja-vu)** — MIT, Go single binary (~18.6 MB), 1,761 stars, created 2026-07-14, pushed 2026-12-07, Scoop/winget install on Windows. According to [docs/ARCHITECTURE.md](https://github.com/vshulcz/deja-vu/blob/main/docs/ARCHITECTURE.md), it covers 53 agents including Claude Code, Codex (including `.jsonl.zst`), OpenCode v1/v2 (`opencode.db`), and Antigravity (with a `DEJA_ANTIGRAVITY_ROOT` override in [internal/sources/antigravity.go](https://github.com/vshulcz/deja-vu/blob/main/internal/sources/antigravity.go)). It makes zero LLM calls and exposes a compact 1-tool MCP (477 schema tokens). However, it has two disadvantages for this use case: extreme bus-factor-1 concentration (`vshulcz`: 2,595 commits) and a custom binary index (`records.bin`, `buckets/*.bin`, `sessions.gob`) built for conversational recall rather than SQL analytics over model names, token spend, or turn durations ([internal/model/model.go](https://github.com/vshulcz/deja-vu/blob/main/internal/model/model.go)).
2. **[Dicklesworthstone/coding_agent_session_search](https://github.com/Dicklesworthstone/coding_agent_session_search) (`cass`)** — Rust, 1,332 stars, created 2025-11-21, pushed 2026-12-07, with connectors for `claude_code`, `codex`, `opencode`, and `antigravity` under `src/connectors/`. Despite strong engineering (atomic lexical index publishing, hybrid search), its [LICENSE](https://github.com/Dicklesworthstone/coding_agent_session_search/blob/main/LICENSE) appends an `"ADDITIONAL RIDER / RESTRICTION (OpenAI / Anthropic)"` stripping all rights from OpenAI, Anthropic, and anyone acting on their behalf (causing GitHub to classify the license as `NOASSERTION`). That non-OSI restriction makes it a poor fit as a clean, debt-free foundation compared with true MIT projects.

## NN Findings: F5 memsearch contradicts the anti-summarisation goal, is misdescribed in the brief, and is broken on Windows 11
category:: change
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:38-40, temp/analysis/session-memory-artifact/orchestrator-prompt.md:74-91
recommendation:: Drop `memsearch` from the proposed stack; store distilled lessons as plain cited Markdown in git and search them with ripgrep, SQLite FTS5, or `agentsview` Recall instead of adding Python, ONNX, and Milvus Lite.
tags:: [memsearch, windows, milvus-lite, architecture, factual-error]

The brief keeps `memsearch` as an optional distilled layer while rejecting `claude-mem`, yet primary-source verification exposes three serious issues:

1. **Direct factual error in the brief:** The brief asserts "**Only Claude Code has the raw-transcript layer**" (`orchestrator-prompt.md:85-86`). In [zilliztech/memsearch](https://github.com/zilliztech/memsearch), Codex ships `plugins/codex/scripts/parse-rollout.sh`, OpenCode ships `plugins/opencode/scripts/parse-transcript.py` and `opencode_turns.py`, DSH ships `plugins/dsh/scripts/parse-transcript.py`, and OpenClaw ships `plugins/openclaw/scripts/parse-transcript.sh`.
2. **Contradiction with the non-summarising requirement:** `memsearch`'s harness plugins are themselves LLM-summarising capture hooks. For example, [plugins/antigravity/README.md](https://github.com/zilliztech/memsearch/blob/main/plugins/antigravity/README.md) defaults to running `gemini-4-hydrogen-low` summaries after every completed turn, and its maintenance path defaults to OpenAI's `gpt-5-mini` (scheduled for shutdown on 2026-12-11, [#890](https://github.com/zilliztech/memsearch/issues/890)). That duplicates the observer-summarisation pattern for which `claude-mem` was rejected.
3. **Active Windows 11 breakage and review bottleneck:** All four Windows/runtime issues cited in the brief are verified open and currently have **0 comments** (no fix landed as of `v0.4.28` on 2026-12-07): [#914](https://github.com/zilliztech/memsearch/issues/914) (`onnxruntime` throws `InvalidArgument` on `int32` vs `int64` `input_ids` on Windows 11), [#911](https://github.com/zilliztech/memsearch/issues/911) (OpenCode plugin stuck in `v2_pending`, drops assistant text on OpenCode 2.4.x, flashes console windows every 15 s), and [#899](https://github.com/zilliztech/memsearch/issues/899) (Milvus Lite's non-blocking `flock` fails immediately when two hooks overlap). Furthermore, while open issues stand at 43, the repository has **226 open PRs** (`gh api search/issues?q=repo:zilliztech/memsearch+type:pr+state:open`), indicating severe maintainer triage congestion.

Using `memsearch` purely as a standalone CLI over hand-written Markdown still pulls in Python >= 3.10, `pymilvus>=2.6.11`, `milvus-lite>=3.1.1`, and `onnxruntime` (broken on Windows via `#914`). Nor is swapping `memsearch` for [tobi/qmd](https://github.com/tobi/qmd) (31,904 stars, MIT) trouble-free on Windows 11: `qmd` currently has 24 open Windows issues, including vector-search/embed hangs ([#482](https://github.com/tobi/qmd/issues/482), [#679](https://github.com/tobi/qmd/issues/679)), unsigned `llama-addon.node` blocked by Windows Smart App Control ([#1062](https://github.com/tobi/qmd/issues/1062)), and Git Bash/WSL assumptions ([#452](https://github.com/tobi/qmd/issues/452)). For a solo developer's curated Markdown knowledge layer (typically dozens to a few hundred notes), ripgrep or SQLite FTS5 is zero-dependency, instant, and immune to native-embedding breakage on Windows.

## NN Findings: F6 The architecture conflates a lossy search index with a faithful archive while Claude Code's 30-day deletion clock is active
category:: refactor
impact:: high
effort:: low
risk:: high
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:28-29, temp/analysis/session-memory-artifact/orchestrator-prompt.md:112-113
recommendation:: Add an explicit Layer 0 (raw preservation) before choosing any indexer: set `cleanupPeriodDays` to a large value (e.g. `99999`) in `~/.claude/settings.json` and schedule periodic read-only snapshots of raw transcript roots.
tags:: [architecture, retention, data-loss, claude-code]

The proposal decomposes the system into "archive/index (`ccrider`), distil (`memsearch`), retrospective skill," treating the indexer's SQLite database as the archive. That conflation causes irreversible data loss on this machine:

- The brief notes that Claude Code's `cleanupPeriodDays` defaults to 30 and is currently **UNSET** (`orchestrator-prompt.md:112-113`), meaning Claude Code actively deletes JSONL session files older than 30 days.
- Although `ccrider` does not delete previously imported rows when source files vanish ([internal/core/importer/importer.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/importer/importer.go), lines 56–57), its import is **lossy**: it discards `model`, `requestedModel`, `usage`, `thinkingDurationMs`, `effort`, subagent JSONLs, raw `toolUseResult` payloads, and Antigravity `transcript_full.jsonl` (F1, F2). Once Claude Code purges a 31-day-old JSONL file, any field `ccrider` did not parse is gone permanently and cannot be recovered if the developer later migrates to `agentsview` or a newer schema.
- Even with a richer indexer like `agentsview` (which tracks missing sources via `source_missing_at` in `internal/db/schema.sql` without deleting archived sessions), format churn across four rapidly evolving agents makes raw source files the only truly lossless fallback for re-parsing after parser bug fixes.

Preserving raw transcripts (disabling Claude Code's 30-day purge plus cheap compressed backups/snapshots of the four source stores) costs near zero disk and effort while eliminating migration lock-in when any indexer breaks or gets abandoned.

## NN Findings: F7 The 2.1 GB T3 Code store is the largest session store on disk and is unaddressed by the stack
category:: change
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:104-111
recommendation:: Audit what `~/.t3/userdata/statev2.sqlite` holds versus underlying provider transcripts, and ensure the chosen indexer covers T3-isolated provider directories (natively supported for Antigravity in `agentsview`) without double-counting delegated sessions.
tags:: [t3-code, architecture, antigravity, coverage]

The brief measures `~/.t3/userdata/statev2.sqlite` at **2.1 GB** — larger than Claude Code (1.56 GB), OpenCode (1.2 GB), Antigravity (179 MB), and Codex (127 MB) — yet the candidate stack ignores T3 Code completely.

None of `ccrider`, `agentsview` (0 matches for `statev2` in `kenn-io/agentsview`), `deja-vu`, or `memsearch` imports `statev2.sqlite`. More urgently, T3 Code acts as a meta-harness that launches provider runtimes inside isolated directories under `~/.t3/userdata/providers/` — specifically launching Antigravity ACP with `--gemini-dir ~/.t3/userdata/providers/antigravity/<sha256(instanceId)>` and `--app-data-dir antigravity-acp`, as documented in [agentsview/internal/config/meta_harnesses.go](https://github.com/kenn-io/agentsview/blob/main/internal/config/meta_harnesses.go) (lines 32–41).

This creates two failure modes the brief missed:

1. **Silent omission of T3-hosted Antigravity work:** Any tool that only checks `~/.gemini/antigravity*` (including `ccrider`) misses every Antigravity session run through T3 Code.
2. **Missing orchestration lineage:** T3 Code's own thread hierarchy (parent threads delegating to child threads across different models/providers) lives in `statev2.sqlite`. Ignoring it disconnects cross-model reviews and delegated runs from the parent session's wall-clock time and error trail.

## NN Findings: F8 ccrider lacks fingerprinting on OpenCode's 1.2 GB database and degrades on Windows liveness and file identity
category:: improvement
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:54-63, temp/analysis/session-memory-artifact/orchestrator-prompt.md:110
recommendation:: Benchmark `ccrider sync` and background MCP sync against the live 1.2 GB `opencode.db` on Windows before adoption, or avoid `ccrider` in favor of a daemon with stat-based provider freshness tracking (such as `agentsview`).
tags:: [ccrider, opencode, performance, windows, failure-modes]

While the brief highlights that `ccrider` fixed Windows OpenCode DSN errors in `#38` (`v1.14.1`), reading the source reveals three Windows and scale failure modes that remain in `v1.20.1`:

1. **Un-fingerprinted full re-parse of `opencode.db`:** In [internal/core/importer/sync.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/importer/sync.go), Antigravity registers a `FingerprintFn` (lines 155–157) to skip unchanged stores, whereas OpenCode (lines 124–134) registers only `EnumerateFn: opencodesessions.ParseAll(path)` with **no `FingerprintFn`**. [pkg/opencodesessions/parser.go](https://github.com/neilberkman/ccrider/blob/main/pkg/opencodesessions/parser.go) (lines 143–204) reads and materializes every root session and its messages/parts from `opencode.db` before [ImportEnumerated](https://github.com/neilberkman/ccrider/blob/main/internal/core/importer/importer.go) (lines 476–506) hashes each session to skip unchanged rows. On a 1.2 GB `opencode.db`, combined with background MCP syncs (PR #52), every sync pass repeatedly scans a gigabyte-scale SQLite database — and can contend on locks (`busy_timeout(5000)`) while OpenCode is actively writing.
2. **Windows file-identity stub:** [internal/core/importer/file_identity_windows.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/importer/file_identity_windows.go) returns `(0, 0, nil)`, disabling inode/device tracking on Windows.
3. **Windows liveness degradation:** [internal/core/liveness/tty_other.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/liveness/tty_other.go) and [locks_other.go](https://github.com/neilberkman/ccrider/blob/main/internal/core/liveness/locks_other.go) explicitly note that Windows has no TTY concept and limited open-file detection, making `ccrider ps` and `list_open_sessions` partial on Windows.

## NN Findings: F9 An MCP-only bridge over ccrider adds ceremony and fails 30-day multi-GB analytical workflows
category:: refactor
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:22-26, temp/analysis/session-memory-artifact/orchestrator-prompt.md:41-43, temp/analysis/session-memory-artifact/orchestrator-prompt.md:59-62
recommendation:: Split retrospective analysis into two phases: deterministic SQL/CLI aggregation (over SQLite or `agentsview` analytics endpoints) to compute 30-day metrics and rank outlier sessions, followed by targeted transcript reads via MCP or CLI only for flagged sessions.
tags:: [architecture, mcp, scalability, retrospective-analysis]

The proposed skill reads `ccrider` through MCP to run 30-day retrospectives over ~3 GB of native transcripts (plus 2.1 GB in T3 Code). Inspecting [cmd/ccrider/mcp/server.go](https://github.com/neilberkman/ccrider/blob/main/cmd/ccrider/mcp/server.go) (lines 55–59, 212–287), [anchors.go](https://github.com/neilberkman/ccrider/blob/main/cmd/ccrider/mcp/anchors.go), and [watch.go](https://github.com/neilberkman/ccrider/blob/main/cmd/ccrider/mcp/watch.go) shows why MCP-over-`ccrider` is the wrong abstraction for retrospective analytics:

- `ccrider` exposes 8 retrieval/coordination tools (`search_sessions`, `list_recent_sessions`, `get_session_messages`, `list_open_sessions`, `generate_session_anchor`, `list_session_anchors`, `wait_for_session`, `send_session_signal`) with a hard `MaxResponseTokens = 9000` budget per response and **zero** aggregation tools (no grouping by model, tool failure rate, duration, project, or error signature).
- Asking an LLM agent to discover recurring errors, friction, and timing across hundreds of sessions via paginated `list_recent_sessions` + `get_session_messages` calls either samples blindly or burns massive token budgets doing work a single SQL query does deterministically in milliseconds.
- By contrast, `agentsview` exposes both local CLI/SQL reports (`agentsview report usage daily`, `report activity`, Friction Log) and analytical MCP tools (`get_activity_report`, `get_session_usage`, `compare_usage`, `get_quality_signals`, `get_tool_usage` in [docs/mcp.md](https://github.com/kenn-io/agentsview/blob/main/docs/mcp.md), lines 466–515), keeping LLM token spend focused strictly on diagnosing the worst sessions and distilling cited Markdown lessons.

Even without `agentsview`, an MCP bridge only adds value for interactive, mid-session recall across harnesses; for retrospective analysis, direct read-only SQL queries against the archive DB are faster, cheaper, and reproducible.

## NN Findings: F10 Factual audit of baseline claims in the brief (corrections and confirmations)
category:: improvement
impact:: low
effort:: low
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:48-103
recommendation:: Correct the inaccurate `memsearch`, `ccx`, `ccrider`, and `claude-mem` claims in the working brief before finalizing the stack decision.
tags:: [verification, brief-audit, ccx, claude-mem, ccrider, memsearch]

Independent verification via the GitHub API on 2026-12-07 confirmed most headline metrics in the brief (`ccrider` created 2025-11-11, `v1.20.1` on 2026-12-06, 139 stars, 0 open issues, 1 open PR [#65](https://github.com/neilberkman/ccrider/pull/65), `#38` fixed same day 2026-10-26; `ccx` `v0.18.0` on 2026-10-17, 13 stars; `memsearch` `v0.4.28` on 2026-12-07, 3,012 stars, 189 total / 43 open issues, 29 commits in 30 days, `#914`/`#911`/`#899`/`#890` all open), while identifying four inaccuracies or omissions:

1. **`memsearch` raw-transcript layer (wrong):** As detailed in F5, Codex, OpenCode, DSH, and OpenClaw also ship raw-transcript/rollout parsers — not only Claude Code (`orchestrator-prompt.md:85-86`).
2. **`ccx` issue #36 "still unanswered" (wrong):** [thevibeworks/ccx#36](https://github.com/thevibeworks/ccx/issues/36) was answered on 2026-08-25 by maintainer `lroolle`, explaining that OpenCode is on the roadmap behind `docs/design/0004-transcript-adapter-contract.md` because `parser.Session` is still Claude-shaped. Rejecting `ccx` remains justified (stalled since 2026-10-17, no OpenCode or Antigravity support), but not because `#36` was ignored.
3. **`ccrider` MCP tool list and commit metrics (incomplete):** `ccrider` registers **8** MCP tools, omitting `list_open_sessions` ([cmd/ccrider/mcp/server.go:280](https://github.com/neilberkman/ccrider/blob/main/cmd/ccrider/mcp/server.go)), and has 36 commits in the last 30 days (brief: 35) with 244 of ~269 commits from sole owner `neilberkman` (10 contributors total — severe bus-factor-1 risk if the author moves on).
4. **`claude-mem` dedup issues #3163 and #3038 (stale status):** Both [#3163](https://github.com/thedotmack/claude-mem/issues/3163) and [#3038](https://github.com/thedotmack/claude-mem/issues/3038) were closed on 2026-08-16, and [#5023](https://github.com/thedotmack/claude-mem/issues/5023) was closed on 2026-11-12. Rejecting `claude-mem` remains architecturally sound because continuous LLM-observer summarisation conflicts directly with the developer's free, non-summarising, lossless-archive priorities, regardless of those closed bugs.
