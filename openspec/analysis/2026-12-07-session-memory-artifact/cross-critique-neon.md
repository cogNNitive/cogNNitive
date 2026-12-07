---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Cross critique - neon"
---

# NN Critiques

## NN Critiques: Review of deepseek:F1
target:: deepseek:F1
stance:: agree
verdict:: agree
evidence:: verified

Confirmed independently in `neon:F1` by reading `neilberkman/ccrider` source directly: `internal/core/db/schema.go` (lines 36-52) and `pkg/ccsessions/parser.go` (lines 12-69) omit `model`, `requestedModel`, `usage.*`, `effort`, and `thinkingDurationMs` completely, and `internal/core/db/migrations.go` adds none of them across all 12 migrations. DeepSeek's extra citation of `pkg/opencodesessions/v2_test.go:53` strengthens the finding by proving OpenCode's model metadata is also discarded on ingest. One minor precision note: `ccrider` does store per-message `timestamp`, so coarse turn-to-turn wall-clock gaps exist, but active thinking duration, model switches, token spend, and reasoning effort are structurally absent and unrecoverable from the index.

## NN Critiques: Review of deepseek:F2
target:: deepseek:F2
stance:: partially agree
verdict:: scope
evidence:: verified

The core claim holds: opening a live 1.2 GB WAL SQLite database (`~/.local/share/opencode/opencode.db`) with `mode=ro` and `busy_timeout(5000)` (`https://github.com/neilberkman/ccrider/blob/main/pkg/opencodesessions/parser.go`, lines 258-283) is not equivalent to reading immutable JSONL files, because WAL readers still coordinate via `-wal`/`-shm` and can block or observe mid-flight transactions.

However, the scope is wider on two axes DeepSeek omits:
1. In `ccrider`, the immediate Windows scale hazard is ingest-side read amplification: `internal/core/importer/sync.go` (lines 124-134) registers **no `FingerprintFn`** for OpenCode, forcing a full re-parse of the 1.2 GB database on every sync (`neon:F8`).
2. Antigravity's `conversations/<uuid>.db` stores are also live WAL SQLite databases (`https://github.com/kenn-io/agentsview/blob/main/internal/parser/antigravity.go`, lines 35-44), not just OpenCode and T3 Code. Moreover, DeepSeek's own recommended replacement (`mnemo-search`) does not fix OpenCode archival either: `mnemo/sources/opencode.py` explicitly sets `ARCHIVABLE = False` (`https://github.com/szupzj18/mnemo/blob/main/mnemo/sources/opencode.py`), performing live `mode=ro` queries without snapshotting `opencode.db`.

## NN Critiques: Review of deepseek:F3
target:: deepseek:F3
stance:: agree
verdict:: agree
evidence:: verified

Independently confirmed in `neon:F5` and `neon:F10` against `https://github.com/zilliztech/memsearch`. The brief's assertion that only Claude Code has a raw-transcript layer (`orchestrator-prompt.md:85-86`) is factually false: `zilliztech/memsearch` ships transcript/rollout parsers for Codex (`plugins/codex/scripts/parse-rollout.sh`), OpenCode (`plugins/opencode/scripts/parse-transcript.py`), DSH (`plugins/dsh/scripts/parse-transcript.py`), OpenClaw (`plugins/openclaw/scripts/parse-transcript.sh`), and Antigravity (`plugins/antigravity/`). DeepSeek's added verification that `src/memsearch/cli.py` exposes no standalone `parse-transcript` subcommand is a sharp catch: progressive recall is wired through per-agent plugin hooks rather than an agent-independent CLI.

## NN Critiques: Review of deepseek:F4
target:: deepseek:F4
stance:: agree
verdict:: agree
evidence:: verified

Verified against the Claude Code settings documentation (`cleanupPeriodDays` defaults to `30`, minimum `1`, `0` fails validation, and `3650` is the documented long-retention setting; `desktopSessionCleanupPeriodDays` is a separate key governing transcripts started or continued in Claude Desktop or Cowork, which are otherwise kept past `cleanupPeriodDays`). This strengthens `neon:F6` with two operational details Phase 1 did not spell out: never set `cleanupPeriodDays` to `0`, and do not assume a single setting governs every transcript under `~/.claude/projects/`. DeepSeek's conclusion — that an uncopied lossy index cannot survive background sweeps — is completely sound.

## NN Critiques: Review of deepseek:F5
target:: deepseek:F5
stance:: agree
verdict:: agree
evidence:: verified

Verified directly in `https://github.com/neilberkman/ccrider/blob/main/.github/workflows/pr-test.yml`. Although DeepSeek's cited line numbers (`60`, `72`) are shifted by roughly 29 lines relative to HEAD (the `test-windows-sync` job starts around line 89), the substantive finding is 100% accurate: `test-windows-sync` on `windows-latest` executes only `go test -v ./pkg/opencodesessions ./internal/core/db`, `go test -v ./internal/core/watch ./pkg/sessionevents`, and `go build -o ccrider.exe ./cmd/ccrider`. It never executes tests for `./pkg/ccsessions`, `./pkg/codexsessions`, `./pkg/antigravitysessions`, or `./internal/core/importer` on Windows. Combined with Windows file-identity and liveness stubs (`neon:F8`), "native Windows CI added" overstates Windows safety.

## NN Critiques: Review of deepseek:F6
target:: deepseek:F6
stance:: disagree
verdict:: refute
evidence:: verified

DeepSeek's architectural instinct — that raw-file preservation should be a first-class feature rather than an afterthought — is genuinely valuable and highlights a real gap in both `ccrider` and `agentsview`. However, recommending `mnemo-search` (`https://github.com/szupzj18/mnemo`, PyPI `mnemo-search` `0.7.0` uploaded `2026-10-26`) as a viable candidate does not survive primary-source inspection across the six core axes:

1. **Faithful archive vs. index:** Mixed. `mnemo/archive.py` (`https://github.com/szupzj18/mnemo/blob/main/mnemo/archive.py`) genuinely copies file-based session logs (Claude, Codex, Pi, Grok) and `agy` `.db` snapshots into `~/.mnemo/archive/` with `origin.json` so deleted sessions stay readable and rebuildable — an idea worth borrowing. However, `mnemo/sources/opencode.py` (`https://github.com/szupzj18/mnemo/blob/main/mnemo/sources/opencode.py`) explicitly declares `ARCHIVABLE = False`, so the developer's 1.2 GB `opencode.db` is NOT archived at all.
2. **Model, tokens, effort, and per-message timing:** Fails completely. Inspecting `mnemo/index.py` (`SCHEMA`), `mnemo/model.py` (`Msg` dataclass: `ts, role, kind, text, raw, envelope`), and `mnemo/sources/claude.py` (`https://github.com/szupzj18/mnemo/blob/main/mnemo/sources/claude.py`) confirms **zero** columns or parsed fields for `model`, `input_tokens`/`output_tokens`/`cache_*`, `effort`, or `thinkingDurationMs`. `mnemo-search` fails DeepSeek's own `F1` (`Priority #5`) just as completely as `ccrider`.
3. **Coverage of Claude Code, Codex, OpenCode, and all three Antigravity variants:** Fails Antigravity and T3 Code. `mnemo/sources/agy.py` (`https://github.com/szupzj18/mnemo/blob/main/mnemo/sources/agy.py`) hardcodes `LOG_DIRS = (os.path.join("antigravity-cli", "conversations"),)` and reverse-engineers undocumented protobuf fields from `agy 1.3.6`. It completely misses `~/.gemini/antigravity/` (where the brief measures 503 conversations and 179 MB of `transcript_full.jsonl`), `~/.gemini/antigravity-ide/`, and T3 Code's isolated Antigravity ACP container (`~/.t3/userdata/providers/antigravity/`).
4. **Windows 11 without CGO, Milvus, ONNX, or daemon:** Pure Python stdlib + built-in `sqlite3` avoids CGO, Milvus, ONNX, and a mandatory local daemon — a real runtime advantage. **But Windows 11 is untested and unverified**: `.github/workflows/ci.yml` (`https://github.com/szupzj18/mnemo/blob/main/.github/workflows/ci.yml`) runs exclusively on `ubuntu-22.04` and `ubuntu-latest` (zero Windows jobs); `mnemo/service.py` supports only `launchd` and `systemd`; `mnemo/archive.py` relies on `os.link` and POSIX `0o600` modes; and `mnemo/xdg.py` assumes `$XDG_DATA_HOME` / `.local/share`.
5. **License and solo-maintainer forkability:** MIT license (permissive), **but extreme obscurity and bus-factor-1 risk**. GitHub API inspection of `szupzj18/mnemo` shows **4 stars, 2 forks, 1 open issue**, created `2026-09-24`, with **90 of 99 commits** from sole author `szupzj18` (`sd0ric4`: 3, `SeasonWoo`: 1, `github-actions[bot]`: 5). DeepSeek omitted the repository URL, star count, and contributor counts while rejecting `OpenSessionLog` for 0 stars and criticizing `ccrider` for 139 stars.
6. **Maintenance burden on harness format changes:** High. Because `mnemo/sources/agy.py` hand-decodes undocumented protobuf wire field numbers from `agy 1.3.6` and `szupzj18/mnemo` has virtually no user base to detect upstream breakage, any harness format change will immediately fall on the solo developer.

Verdict: borrow `mnemo-search`'s raw-file archive pattern for Layer 0, but reject `mnemo-search` itself as an indexer.

## NN Critiques: Review of deepseek:F7
target:: deepseek:F7
stance:: agree
verdict:: agree
evidence:: verified

Fully agrees with `neon:F5` on dropping `memsearch` for v1 in favor of plain, git-versionable Markdown lessons with explicit citations and zero-dependency lexical/FTS5 search. Verified in `https://github.com/zilliztech/memsearch` that open Windows issues `#914` (ONNX `int32` vs `int64`), `#911` (OpenCode plugin stuck in `v2_pending`, console flashing), and `#899` (Milvus Lite lock failure) remain unresolved with 0 comments, and `plugins/antigravity/README.md` runs per-turn LLM summarization by default. One nuance (matching `terra:F4`): `memsearch` can be invoked as a standalone CLI (`memsearch index` / `search`) over hand-written Markdown without agent hooks, so its distilled layer is not strictly hook-only — yet even standalone CLI usage pulls in Python, Milvus Lite, and (for free local embeddings) the broken Windows ONNX path, leaving rejection completely justified.

## NN Critiques: Review of deepseek:F8
target:: deepseek:F8
stance:: partially agree
verdict:: scope
evidence:: verified

Agree with the operational conclusion for `ccrider`: retrospective 30-day analysis should run through SQL/CLI rather than an MCP-only loop over paginated retrieval tools (`neon:F9`).

Two scope and factual corrections are needed:
1. **Minor internal miscount:** DeepSeek writes "ccrider registers seven MCP tools" (`temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:156`) and then lists **eight** tools (`search_sessions`, `list_recent_sessions`, `get_session_messages`, `list_open_sessions`, `generate_session_anchor`, `list_session_anchors`, `wait_for_session`, `send_session_signal`). Verified **8** in `https://github.com/neilberkman/ccrider/blob/main/cmd/ccrider/mcp/server.go` (lines 212-280), `anchors.go`, and `watch.go`.
2. **Over-generalized headline ("earns its place for writing, not for reading"):** That is an artifact of `ccrider`'s retrieval-only read tools. A strictly read-only MCP server that exposes **analytical aggregation tools** — such as `kenn-io/agentsview`'s `get_activity_report`, `get_session_usage`, `compare_usage`, `get_quality_signals`, and `get_tool_usage` (`https://github.com/kenn-io/agentsview/blob/main/docs/mcp.md`, lines 466-515) — genuinely earns its place for interactive cross-harness reading without needing write or signal-mutation authority (cf. `terra:F5`).

## NN Critiques: Review of deepseek:F9
target:: deepseek:F9
stance:: partially agree
verdict:: scope
evidence:: verified

Agree that raw volume (~3 GB across native stores plus 2.1 GB in T3 Code) is well within SQLite's comfort zone, that unindexed `tool_uses.output` in `ccrider` (`https://github.com/neilberkman/ccrider/blob/main/internal/core/db/schema.go`, lines 62-71) forces linear scans when hunting recurring errors, and that T3 Code's 2.1 GB `statev2.sqlite` is an unaddressed blind spot (`neon:F7`).

Two scope refinements apply:
1. **Ingest-side read amplification is the sharper bottleneck in `ccrider`:** Because `ccrider` defines no `FingerprintFn` for OpenCode (`internal/core/importer/sync.go:124-134`), every sync pass re-reads and materializes the entire 1.2 GB `opencode.db` before hashing sessions (`neon:F8`).
2. **Customizing `ccrider`'s schema adds maintenance debt:** Adding a third FTS5 table over truncated `tool_uses.output` means forking `ccrider`'s schema and migrations. By contrast, `agentsview` already stores structured tool-call records and computes deterministic Friction Log digests of failing tools and recurring errors without modifying an upstream schema (`https://github.com/kenn-io/agentsview/blob/main/docs/quality.md`).

## NN Critiques: Review of deepseek:F10
target:: deepseek:F10
stance:: agree
verdict:: agree
evidence:: verified

Verified via GitHub API on `2026-12-07`: `neilberkman/ccrider` has 139 stars, 10 forks, MIT license, last push `2026-12-06`, 36 commits in 30 days, 0 open issues, 1 open PR, and 244 of ~269 commits by sole owner `neilberkman` (`neon:F10`). DeepSeek's architectural framing — *"a bus factor of one is cheap to absorb only if the artifact is recoverable without the maintainer"* — is exact and applies equally to `ccrider`, `deja-vu`, `mnemo-search` (where `szupzj18` holds 90 of 99 commits at 4 stars), and `CASS` (where `Dicklesworthstone` holds 6,908 commits). Treating any indexer DB as a disposable cache rebuilt from an independent Layer-0 raw archive is the right structural defense.

## NN Critiques: Review of deepseek:F11
target:: deepseek:F11
stance:: partially agree
verdict:: scope
evidence:: verified

Agree with the methodological critique: the brief rejected `ccx` for single-author concentration while overlooking the same single-author shape in `ccrider`, and rejected `claude-mem` for near-duplicate observation drift without applying a dedup check to the distilled Markdown layer. Also agree strongly that rejecting `claude-mem` (verified 122,082 stars) on architectural grounds — continuous LLM-observer summarization — is completely sound.

Two factual precision updates from `neon:F10`:
1. DeepSeek noted `thevibeworks/ccx#36` has 1 comment without inspecting its content; primary-source verification confirms maintainer `lroolle` answered on `2026-08-25` explaining OpenCode is blocked behind `docs/design/0004-transcript-adapter-contract.md`.
2. DeepSeek did not note that `claude-mem` issues `#3163` and `#3038` (dedup) were closed on `2026-08-16` and `#5023` (quota drain) was closed on `2026-11-12` — reinforcing that the rejection must rest on architecture, not stale bug citations.

## NN Critiques: Review of deepseek:F12
target:: deepseek:F12
stance:: partially agree
verdict:: scope
evidence:: verified

Agree with the core principle — do not write a fifth parser, and keep retrospective analysis reproducible via CLI/SQL scripts rather than unverified MCP chatter. DeepSeek's closing observation that skill folders are not standardized across Claude Code, Codex, OpenCode, and Antigravity is a genuinely useful catch that `neon`'s Phase 1 missed.

Scope disagreement on the citation anchor: DeepSeek recommends building citations around `ccrider`'s `generate_session_anchor` (`https://github.com/neilberkman/ccrider/blob/main/cmd/ccrider/mcp/anchors.go`, lines 46-56). That couples durable Markdown lessons to `ccrider`'s proprietary database table and relies on a state-mutating MCP call (cf. `terra:F5`). If Layer 0 preserves immutable raw snapshots, citations should use indexer-independent tuples (`<provider>:<session_id>:<line_or_step>` + archived relative path) so lessons remain resolvable even if `ccrider` is replaced tomorrow.

## NN Critiques: Review of terra:F1
target:: terra:F1
stance:: agree
verdict:: agree
evidence:: verified

Fully verified and matches `neon:F2` and `neon:F6`. Inspecting `https://github.com/neilberkman/ccrider/blob/main/pkg/antigravitysessions/parser.go` (lines 99-103) confirms `ccrider` reads only compact `transcript.jsonl` and explicitly skips `transcript_full.jsonl`. Phase-2 inspection reveals Terra's warning also applies to my own Phase-1 candidate: `kenn-io/agentsview` likewise hardcodes `antigravityBrainTranscriptName = "transcript.jsonl"` (`https://github.com/kenn-io/agentsview/blob/main/internal/parser/antigravity_brain_transcript.go`, line 32) and does not copy raw files. Treating every search index as a disposable projection over independently preserved raw snapshots (including both `transcript.jsonl` and `transcript_full.jsonl`) is essential.

## NN Critiques: Review of terra:F2
target:: terra:F2
stance:: agree
verdict:: agree
evidence:: verified

Verified against `https://www.sqlite.org/backup.html`. A plain file copy of a live WAL SQLite database (`~/.local/share/opencode/opencode.db` at 1.2 GB, `~/.t3/userdata/statev2.sqlite` at 2.1 GB, and Antigravity `conversations/<uuid>.db`) risks torn pages or missing WAL frames while an agent is writing. Using SQLite's online backup API (e.g. `sqlite3 <src> ".backup '<dst>'"` or `VACUUM INTO`) plus periodic restore verification is a concrete operational requirement that `neon:F6` stated too loosely ("periodic read-only snapshots").

## NN Critiques: Review of terra:F3
target:: terra:F3
stance:: disagree
verdict:: refute
evidence:: verified

Terra deserves credit for careful scoping ("a serious alternative, not a proven winner") and for noticing CASS's heavy machinery. However, primary-source inspection of `https://github.com/Dicklesworthstone/coding_agent_session_search` (`v0.12.0`, 1,333 stars, 158 forks, pushed `2026-12-07`) shows that a bake-off is unnecessary — CASS fails hard on license and solo-maintainer viability — while also revealing two important architectural facts Terra's README-only review missed. Evaluated across the six core axes:

1. **Faithful archive vs. index:** Stronger than Terra realized! Unlike `ccrider` and `agentsview`, CASS actually ships a built-in compressed raw-file archive (`https://github.com/Dicklesworthstone/coding_agent_session_search/blob/main/src/raw_mirror.rs` and `src/raw_mirror/policy.rs`): `CASS_RAW_MIRROR` defaults to enabled and stores bounded zstd chunks (8 GiB default cap) so sessions survive source deletion (failing closed on mixed-credential SQLite containers such as `zcode`).
2. **Model, tokens, effort, and per-message timing:** Partial. Via `https://github.com/Dicklesworthstone/franken_agent_detection/blob/main/src/connectors/claude_code.rs`, CASS extracts `model` and API `usage` (`input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`) into `extra_json` and computes daily token rollups (`src/analytics/`). However, code searches across both `coding_agent_session_search` and `franken_agent_detection` return **0 matches** for `thinkingDurationMs` and `reasoning_effort`, so reasoning effort and thinking duration are not captured as first-class analytics columns (unlike `agentsview`).
3. **Coverage of Claude Code, Codex, OpenCode, and all three Antigravity variants:** Incomplete on Antigravity and T3 Code. Reading `https://github.com/Dicklesworthstone/franken_agent_detection/blob/main/src/connectors/antigravity.rs` confirms CASS probes only `~/.gemini/antigravity/` (IDE) and `~/.gemini/antigravity-cli/` (CLI), missing `~/.gemini/antigravity-ide/` and T3 Code's isolated Antigravity ACP container (`~/.t3/userdata/providers/antigravity/`). It reads `transcript.jsonl` and falls back to `transcript_full.jsonl` only when primary is absent. Native T3 Code SQLite history remains an open unimplemented request (`https://github.com/Dicklesworthstone/coding_agent_session_search/issues/575`).
4. **Windows 11 without CGO, Milvus, ONNX, or daemon:** Terra's description of Tantivy is partially stale. Inspecting `Cargo.toml` and `src/search/tantivy.rs` (`https://github.com/Dicklesworthstone/coding_agent_session_search/blob/main/Cargo.toml`) shows CASS removed `fastembed`/ONNX-Runtime (`cass #308`), migrated active lexical indexing off Tantivy (`v8`) to pure-Rust `frankensearch`/`quill` (`v9-quill`, keeping legacy Tantivy helpers only for shard metadata), and replaced production C-SQLite (`rusqlite`) with pure-Rust `frankensqlite` (`fsqlite =0.4.12`). Thus CASS genuinely runs on Windows 11 with **zero CGO, zero Milvus, and zero ONNX** — a real technical advantage over `agentsview`! However, it remains a massive multi-subsystem binary (`src/storage/sqlite.rs` alone is 2.27 MB, `src/daemon/`, open memory-budget/checkpoint issue `#496`, and extensive Windows `fsqlite` workaround history documented in `Cargo.toml` lines 65-95: GH#333, GH#438, GH#410).
5. **License and solo-maintainer forkability (DISQUALIFIER):** Fails outright. Terra never opened `https://github.com/Dicklesworthstone/coding_agent_session_search/blob/main/LICENSE`. It is `"MIT License (with OpenAI/Anthropic Rider)"` (GitHub SPDX: `NOASSERTION`). The rider strips all rights from OpenAI, Anthropic, and anyone acting directly or indirectly on their behalf or for their benefit; prohibits permitting access to the Software or Derivative Works to or for them; requires carrying the rider unmodified in every derivative work; and triggers automatic license termination on breach. That non-OSI restriction is a hard blocker for a solo maintainer who wants a clean, forkable foundation — especially one running Claude Code (Anthropic) and Codex (OpenAI) directly against it.
6. **Maintenance burden if abandoned:** Unviable for a solo developer. GitHub contributor statistics show **`Dicklesworthstone`: 6,908 commits** (and 23 by `github-actions[bot]`) — strict bus factor 1 across not only CASS, but an entire bespoke single-author ecosystem pinned to exact versions in `Cargo.toml` (`frankensqlite`, `frankensearch`, `franken_agent_detection`, `asupersync`, `frankentui`). If the author stops maintaining that stack, a solo developer cannot realistically carry a custom SQLite engine, custom search engine, and 30-agent connector crate.

Verdict: CASS has genuinely impressive pure-Rust engineering (no CGO, no ONNX, built-in `raw_mirror`), but its non-OSI OpenAI/Anthropic license rider, incomplete Antigravity/T3 coverage, missing effort/thinking-duration columns, and extreme single-author custom-stack risk disqualify it without needing a bake-off.

## NN Critiques: Review of terra:F4
target:: terra:F4
stance:: agree
verdict:: agree
evidence:: verified

Verified directly in `https://github.com/zilliztech/memsearch/blob/main/docs/home/configuration.md`. Plugins derive separate collections per directory unless `[milvus].collection` is explicitly unified across projects, and `onnx` (~558 MB) is listed as one optional embedding provider alongside paid/hosted providers (`openai`, etc.) — making the brief's blanket claim "Requires ... ONNX" technically overstated. In practice, however, because Priority #1 requires a free, local, zero-account stack, `onnx` is the default local provider selected by the plugins and immediately hits open Windows bug `#914`, so Terra's recommendation (plain cited Markdown + lexical search, no `memsearch`) aligns cleanly with `neon:F5` and `deepseek:F7`.

## NN Critiques: Review of terra:F5
target:: terra:F5
stance:: agree
verdict:: agree
evidence:: verified

Verified against `https://github.com/neilberkman/ccrider/blob/main/cmd/ccrider/mcp/anchors.go` and `watch.go`. Terra makes an important security and least-privilege distinction that neither `neon` nor `deepseek` explicitly highlighted: `ccrider` mixes read tools with state-mutating tools (`generate_session_anchor`, `send_session_signal`), so "read-only over source files" does not mean "read-only MCP server." Terra's warning that historical transcripts contain secrets and untrusted repo/tool text (a real prompt-injection vector during retrospective sessions) is essential operational advice. Notably, `kenn-io/agentsview` enforces this boundary better: `https://github.com/kenn-io/agentsview/blob/main/docs/mcp.md` documents that every `agentsview mcp` tool is strictly read-only, non-destructive, and idempotent, and `agentsview` tracks secret-leak signals in its quality schema.

## NN Critiques: Review of terra:F6
target:: terra:F6
stance:: partially agree
verdict:: scope
evidence:: verified

Terra marked this `inferred` because it only read `ccrider`'s README. Primary-source inspection in `neon:F1` and `deepseek:F1` already resolved the uncertainty for `ccrider`: it is not merely "unestablished" — `ccrider` definitively discards `model`, `requestedModel`, `usage.*`, `effort`, and `thinkingDurationMs` (`pkg/ccsessions/parser.go`, `internal/core/db/schema.go`).

However, Terra's broader audit recommendation remains directly applicable to **any** replacement indexer, including `agentsview`: for instance, `agentsview`'s Antigravity brain-transcript fallback explicitly notes that brain-only sessions carry no token usage (`https://github.com/kenn-io/agentsview/blob/main/internal/parser/antigravity.go`, line 93), and distinguishing active execution time from wall-clock span while preserving explicit `unknown` values is still necessary across all four harnesses.

## NN Critiques: Review of terra:F7
target:: terra:F7
stance:: agree
verdict:: agree
evidence:: verified

Strong operational engineering that sharpens `neon:F6` and `deepseek:F10`. Defining explicit snapshot cadence, lag detection, capture manifests (source path, capture timestamp, SHA-256 hash, parser version), anonymized regression fixtures, and a periodic rebuild-from-raw test turns "lossless enough" and "debt-free" from slogans into verifiable invariants.

## NN Critiques: Review of terra:F8
target:: terra:F8
stance:: partially agree
verdict:: scope
evidence:: verified

Terra transparently disclosed hitting GitHub's unauthenticated rate limit and rightly refused to rubber-stamp unverified numbers. That gap is now closed on the repository/issue side: both `neon:F10` and `deepseek:F10-F11` verified all GitHub metrics, release dates, contributor counts, and issue states via authenticated GitHub API calls on `2026-12-07` (confirming the headline numbers while correcting four specific brief inaccuracies: `memsearch` multi-agent raw parsers, `ccx#36` answered on `2026-08-25`, `ccrider` 8 MCP tools / 36 commits, and `claude-mem` `#3163`/`#3038`/`#5023` already closed). What remains legitimately unverified across all three reports is the developer's private local transcript corpus on Windows 11, which still requires a local smoke test before final commitment.

# NN Findings

## NN Findings: N1 None of the three proposed replacements satisfies all six axes alone; agentsview has real raw-archive and Windows-CGO gaps that Phase 1 understated
category:: change
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/independent-analysis-neon.md:51-69, temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:104-121, temp/analysis/session-memory-artifact/independent-analysis-terra.md:36-47
recommendation:: Pair an independent Layer-0 raw archive (JSONL mirror + SQLite Online Backup API) with `kenn-io/agentsview` ONLY if a local Windows 11 smoke test confirms CGO SQLite sync (`#1599`) does not hang on this machine's 1.2 GB `opencode.db`; if it hangs, fall back to Layer-0 raw archive + `ccrider` or `deja-vu` for search plus a small read-only analytics script, rather than adopting `mnemo-search` or `CASS`.
tags:: [comparison, agentsview, mnemo-search, cass, windows, cgo]

Putting my own Phase-1 candidate (`kenn-io/agentsview`) under the exact same six-axis scrutiny applied to `mnemo-search` and `CASS` surfaces two genuine weaknesses that `neon:F3` understated:

1. **No raw-file byte archive (and `transcript_full.jsonl` is skipped):** Unlike `mnemo-search` (`mnemo/archive.py`, for file-based agents) and `CASS` (`src/raw_mirror.rs`), `agentsview` does NOT mirror raw transcript bytes; it preserves normalized SQLite rows via `source_missing_at`. Moreover, `https://github.com/kenn-io/agentsview/blob/main/internal/parser/antigravity_brain_transcript.go` (line 32) hardcodes `transcript.jsonl` and ignores `transcript_full.jsonl`. If a parser bug drops a field and Claude Code sweeps the source file, `agentsview` alone cannot recover the raw bytes.
2. **Mandatory CGO SQLite on Windows 11:** Inspecting `https://github.com/kenn-io/agentsview/blob/main/internal/db/db.go` (line 18) and `https://github.com/kenn-io/agentsview/blob/main/.github/workflows/ci.yml` confirms that `agentsview` compiles with `CGO_ENABLED=1` (`github.com/mattn/go-sqlite3` and `mingw-w64-x86_64-gcc` on Windows). That directly explains open issue `#1599` (Windows Sync CI intermittently hanging inside `sqlite3_step` / `sqlite3_close_v2` on OpenCode sync tests). Both `CASS` (pure-Rust `frankensqlite`) and `mnemo-search` (Python stdlib `sqlite3`) avoid CGO; `agentsview` does not.

Head-to-head summary across the six decision axes (all verified from primary repos on `2026-12-07`):

| Axis | `mnemo-search` (`szupzj18/mnemo`) | `CASS` (`coding_agent_session_search`) | `agentsview` (`kenn-io/agentsview`) |
|---|---|---|---|
| 1. Faithful raw archive? | Partial: mirrors JSONL + `agy` `.db`, but `ARCHIVABLE = False` on `opencode.db` | **Yes** (`src/raw_mirror.rs`, zstd chunks, default on) | **No** (normalized SQLite rows only; skips `transcript_full.jsonl`) |
| 2. Model, tokens, effort, timing? | **No** (none in `mnemo/index.py` or `model.py`) | Partial (model + API tokens; 0 matches for effort / `thinkingDurationMs`) | **Yes** (per-message model, tokens, `reasoning_effort`, timing, Friction Log) |
| 3. All 4 agents + 3 Antigravity variants + T3 ACP? | **No** (`agy` CLI only; misses IDE, Desktop, T3 ACP) | Partial (misses `antigravity-ide`, T3 ACP, T3 `statev2.sqlite` `#575`) | **Best** (Claude+subagents, Codex+archived, OpenCode v1/v2, all 3 Antigravity dirs + T3 ACP auto-discovery; misses `statev2.sqlite`) |
| 4. Windows 11 without CGO / Milvus / ONNX / daemon? | No CGO/Milvus/ONNX/daemon, **but 0 Windows CI** and POSIX-only service/archive code | **No CGO/Milvus/ONNX** (`frankensqlite` + `frankensearch`), heavy binary + daemon/budget `#496` | **Requires CGO** (`mattn/go-sqlite3`, open Windows hang `#1599`); no Milvus/ONNX; CLI/read-only MCP usable without daemon |
| 5. Forkable license & bus factor? | MIT, **4 stars / 90 of 99 commits by 1 author** | **DISQUALIFIED** (`NOASSERTION` OpenAI/Anthropic rider; 6,908 commits by 1 author + bespoke stack) | **MIT**, 6,635 stars, **4 active core maintainers** |
| 6. Format-churn maintenance burden? | High (hand-rolled `agy 1.3.6` protobuf parser, tiny community) | Extreme (1-author custom SQLite + search + connectors) | Lowest among candidates (multi-maintainer Go team, explicit `GenMetadataWithoutUsage` drift detectors in `internal/parser/types.go`) |

Plain verdict: neither `mnemo-search` nor `CASS` beats `agentsview` overall — `CASS` is disqualified by its viral non-OSI OpenAI/Anthropic license rider and single-author custom stack, while `mnemo-search` fails analytics (`Priority #5`), Antigravity coverage, OpenCode archival, Windows CI, and community viability. However, `agentsview` is **not** a complete archive on its own and carries a real Windows CGO risk (`#1599`) that must be smoke-tested before adoption.

## NN Findings: N2 Layer-0 archival must split file mirroring from SQLite Online Backup API snapshots and account for both Claude retention keys
category:: refactor
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/independent-analysis-neon.md:103-120, temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:68-83, temp/analysis/session-memory-artifact/independent-analysis-terra.md:24-35
recommendation:: Implement Layer 0 as a small scheduled Windows task combining (a) atomic mirror copies of file-based transcript trees (including Claude subagents, Codex `archived_sessions`, and Antigravity `transcript_full.jsonl`), (b) `sqlite3 .backup` snapshots of `opencode.db`, `statev2.sqlite`, and Antigravity `.db` files, and (c) setting `"cleanupPeriodDays": 3650` (never `0`) while documenting `desktopSessionCleanupPeriodDays`.
tags:: [architecture, archive, sqlite, retention, layer-0]

Synthesizing `neon:F6`, `deepseek:F4`, `terra:F2`, and our Phase-2 inspection of `mnemo/sources/opencode.py` (`ARCHIVABLE = False`) shows why a naive "copy everything" backup step fails on this machine:

- **File-based stores** (`~/.claude/projects/` including `subagents/`, `~/.codex/sessions/` + `archived_sessions/`, and `~/.gemini/antigravity*/brain/` including both `transcript.jsonl` and `transcript_full.jsonl`) can be safely mirrored with atomic copy + manifest hashing.
- **Live WAL SQLite stores** (`~/.local/share/opencode/opencode.db` at 1.2 GB, `~/.t3/userdata/statev2.sqlite` at 2.1 GB, and Antigravity `conversations/<uuid>.db`) cannot be reliably snapshotted with plain file copies while agents are running (`https://www.sqlite.org/backup.html`) and are skipped outright by file-only archivers like `mnemo-search`. They require SQLite's online backup API (`sqlite3 <src> ".backup '<dst>'"`) plus periodic `PRAGMA quick_check` / restore verification.
- **Retention clocks:** Setting `cleanupPeriodDays` to `0` fails Claude Code validation; use `3650` (or similar positive integer) and note that Claude Desktop/Cowork sessions follow `desktopSessionCleanupPeriodDays` separately.

## NN Findings: N3 Retrospective workflows need harness-independent CLI entrypoints and untrusted-transcript guardrails
category:: improvement
impact:: medium
effort:: low
risk:: medium
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/independent-analysis-deepseek.md:226-242, temp/analysis/session-memory-artifact/independent-analysis-terra.md:60-71
recommendation:: Package the retrospective pipeline as a repo-local deterministic CLI/SQL script plus strict read-only query interface (treating transcript excerpts as untrusted data with secret redaction and human-reviewed Markdown writes), invoked via thin agent-specific pointers rather than harness-locked skills or write-capable MCP tools.
tags:: [security, mcp, skills, prompt-injection, portability]

Combining `deepseek:F12` and `terra:F5` exposes two design gaps in `neon`'s Phase-1 recommendation:

1. **Harness-independent invocation (`Priority #2`):** Skill discovery directories differ across Claude Code, Codex, OpenCode, and Antigravity. Placing retrospective logic in a plain script inside the repository — emitting Markdown lessons with indexer-independent citations (`<provider>:<session_id>:<line_or_step>` + Layer-0 archive path) — keeps the workflow portable across all four agents without duplicating complex skill logic four ways.
2. **Prompt-injection and secret boundary:** Historical transcripts embed raw tool outputs, third-party repository files, and potentially leaked credentials. Any retrospective query path should be strictly read-only (no write/signal MCP tools such as `ccrider`'s `send_session_signal`), treat retrieved transcript slices as untrusted quoted data, redact common secret patterns, and require explicit developer review before committing distilled Markdown lessons.

temp/analysis/session-memory-artifact/cross-critique-neon.md | Gemini 4 Neon | 8e33a48026448a3c948942ad63f1a12eeddc6406
