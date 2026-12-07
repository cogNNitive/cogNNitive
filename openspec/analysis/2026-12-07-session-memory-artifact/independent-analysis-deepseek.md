---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Independent analysis - deepseek"
---

# NN Findings

## NN Findings: F1 The proposed indexer cannot answer the developer's own priority-5 questions
category:: change
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: internal/core/db/schema.go:36, pkg/ccsessions/parser.go:1
recommendation:: Do not use ccrider as the analysis substrate; add a second, metadata-aware extractor or choose an indexer whose schema carries model and usage.
tags:: [schema, analysis, ccrider]

The brief ranks analysis sessions fifth but describes them with the highest information demand: "find errors, recurring friction, and better practices — and to see how long things took and which models were used." That is a query over per-message metadata. I cloned `neilberkman/ccrider` at HEAD and read the storage layer.

The `messages` table is: `uuid, session_id, parent_uuid, type, sender, content, text_content, timestamp, sequence, is_sidechain, cwd, git_branch, version` (`internal/core/db/schema.go:36-52`). There is no model column, no `input_tokens`, no `output_tokens`, no cache-token column, no cost, no `effort`, no `thinkingDurationMs`. The Go struct that feeds it, `ParsedMessage`, has exactly the same shape (`pkg/ccsessions/parser.go`), ending at `Version string`.

The data exists upstream. The brief itself lists `message.model`, `usage.input_tokens`, `cache_read_input_tokens`, `output_tokens`, `thinkingDurationMs` and `effort` as present in Claude Code JSONL. The OpenCode plugin's own test fixtures carry `map[string]any{"model": map[string]any{"id": "m", "providerID": "p"}}` (`pkg/opencodesessions/v2_test.go:53`), and the parser drops it.

The consequence is concrete: a retrospective over ccrider can say "the session took 40 minutes" from `created_at`/`updated_at`, but it CANNOT say "the model was Opus for turns 1-20 and switched to Sonnet at turn 21", nor "this session burned 180k cache-read tokens", nor "effort was high, which is why it was slow". The single most useful friction signal in agent retrospectives — cost and latency per model — is structurally absent, and no amount of SQL recovers it from the index. This is an index schema limitation, not a bug, and not something a thin skill layer can patch.

---

## NN Findings: F2 "Read-only" is true of files and misleading for OpenCode, where the source is a live SQLite database
category:: change
impact:: medium
effort:: low
risk:: medium
evidence:: verified
code_ref:: pkg/opencodesessions/parser.go:258, pkg/opencodesessions/parser_test.go:204
recommendation:: Treat the OpenCode and T3 stores as live databases, not files: archive a consistent snapshot before indexing and verify the busy/locked path on Windows.
tags:: [read-only, sqlite, windows, opencode]

The brief asserts "Claimed read-only over source transcripts." That is accurate for the JSONL providers. It is a different guarantee for OpenCode, whose entire 1.2 GB history is one SQLite file, `~/.local/share/opencode/opencode.db`.

ccrider opens it with `mode=ro` plus `busy_timeout(5000)` (`pkg/opencodesessions/parser.go:258-283`) — correct, and there is a test asserting writes are rejected (`parser_test.go:138-146`). But `mode=ro` on a WAL database is not the same as reading an immutable file. A reader still has to consult the `-wal` sidecar and the shared-memory index; if OpenCode is mid-write, the reader either blocks up to 5 s or fails. The test suite itself opens the fixture with `PRAGMA journal_mode=WAL` (`parser_test.go:215`), acknowledging the mode.

This matters for the developer's stated goal of a faithful archive. A read-only view of a live WAL database captures whatever transaction happened to be committed at that instant. Sessions in flight are partially visible, and on Windows the 1.2 GB file plus 2.1 GB T3 store are the two places where file locking and AV scanning are most likely to interact badly. The brief's own ccrider issue #38 (`SQL logic error: out of memory`) was exactly a SQLite DSN problem on Windows. The architecture "read-only copy model" is sound for append-only JSONL and needs an explicit snapshot step for the database providers. Neither the brief nor the proposal names that asymmetry.

---

## NN Findings: F3 The brief's claim that only Claude Code has raw-transcript recall in memsearch is false
category:: change
impact:: medium
effort:: low
risk:: low
evidence:: verified
code_ref:: src/memsearch/transcript.py:380, plugins/opencode/scripts/parse-transcript.py, plugins/codex/scripts/parse-rollout.sh
recommendation:: Correct the memo: memsearch spans six transcript formats; reject it on the Windows bug list and Python/Milvus weight, not on a parsers gap that does not exist.
tags:: [memsearch, fact-check]

The brief states emphatically: "`plugins/claude-code/transcript.py` implements the Claude JSONL parser, and `parse-transcript.sh` is a hook. **Only Claude Code has the raw-transcript layer.**"

I cloned `zilliztech/memsearch` and listed the tree. Raw-transcript parsing exists for at least six agents. `src/memsearch/transcript.py` dispatches through a `_PARSERS` registry with `_parse_claude`, `_parse_codex`, `_parse_openclaw`, `_parse_workbuddy`, `_parse_antigravity` (lines 111, 163, 207, 271, 325), and `detect_format` recognises each. The per-plugin scripts are `plugins/codex/scripts/parse-rollout.sh`, `plugins/openclaw/scripts/parse-transcript.sh`, `plugins/opencode/scripts/parse-transcript.py`, plus a `plugins/antigravity` tree and a general `parse-transcript.py` for dsh. The test suite has `tests/test_antigravity_transcript.py`, `tests/test_codex_parse_rollout.py`, and `tests/test_opencode_parse_transcript.py`.

There is a real and opposite finding here, which the brief missed. `parse_transcript` is a library function with a per-plugin hook wrapper; the `memsearch` CLI commands are `index, search, expand, watch, compact, summarize, stats, reset, config, skills` — there is NO `parse-transcript` subcommand (`src/memsearch/cli.py`). So progressive recall is only reachable when a plugin hook is wired into that specific agent. That is precisely the argument FOR the developer's priority 2 (independent of the four agents) and AGAINST memsearch as the capstone of a tool-independent stack. The brief reached the right conclusion from a factually wrong premise, which is dangerous: the premise would not survive one copy of the repo, and it makes the rejection unreviewable.

---

## NN Findings: F4 Claude Code's 30-day sweep is not the only expiry clock, and the brief models only one
category:: change
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:112
recommendation:: Set cleanupPeriodDays to 3650 on every machine today, and add an independent archive step so retention does not depend on any agent's settings surviving an upgrade or a reinstall.
tags:: [retention, losslessness, claude-code]

The brief says: "Claude Code deletes session transcripts after `cleanupPeriodDays`, default 30, and the setting is currently UNSET on this machine." I verified this against the official settings reference. The default is `30`; type is a whole number with minimum `1`; `0` fails validation; the documented long-retention recipe is `"cleanupPeriodDays": 3650`. Deletion runs as a silent background sweep after a session starts. So the brief's fact is correct.

What the brief omits is that `cleanupPeriodDays` is not the whole retention surface. The same page documents `desktopSessionCleanupPeriodDays` as a SEPARATE key, and states that by default Claude Code keeps transcripts of sessions started or most recently continued in Claude Desktop or Cowork PAST the `cleanupPeriodDays` period, even when that key is set explicitly. The developer's measured `~/.claude/projects/` (1.56 GB, 2,813 files, 358 sessions) therefore mixes at least two retention regimes with different and not fully knowable deletion behaviour. "Older sessions preserved if the cost is low" cannot be answered by flipping one boolean.

There is a second, sharper problem for the archive thesis. An index built from a directory that is being swept is a lossy index that cannot be repaired: once ccrider has imported a transcript and Claude Code deletes it, the only surviving copy is ccrider's excerpted `text_content`, which has already lost model and usage (F1) and is not byte-faithful. The proposal has no copy step. Any snapshot-based indexer is strictly better here, and this is where the archive claim actually gets tested.

---

## NN Findings: F5 ccrider's Windows coverage is narrower than "native Windows CI added" implies
category:: improvement
impact:: medium
effort:: low
risk:: low
evidence:: verified
code_ref:: .github/workflows/pr-test.yml:60, .github/workflows/pr-test.yml:72
recommendation:: Budget for Windows breakage in the Antigravity and importer paths, which are not exercised by CI, and run one manual end-to-end import on this machine before committing to the stack.
tags:: [windows, ci, coverage]

The brief sells issue #38's fix as "fixed the same day in v1.14.1, with native Windows CI added." Both halves are partly true and together they overstate safety.

The `test-windows-sync` job does run on `windows-latest` (`pr-test.yml:60-61`). But it executes three commands: `go test -v ./pkg/opencodesessions ./internal/core/db` (line 73), `go test -v ./internal/core/watch ./pkg/sessionevents` (line 76), and `go build`. The `go build` for `cmd/ccrider` does compile the tree. What it does not do is EXECUTE the importers for Claude, Codex, Antigravity or Pi on Windows. The heavy providers — the 1.56 GB Claude tree and the Antigravity `transcript_full.jsonl` stores, which are exactly the developer's largest inputs — run nowhere in Windows CI.

That is a design choice, defensible for speed, and it is the right thing to know before betting a lossless archive on it. The bug that motivated the CI (a malformed DSN producing "out of memory") was a cross-cutting configuration bug that a package test happened to catch. A path-handling or encoding bug inside `pkg/antigravitysessions` would not be caught by this job. Of the four findings about ccrider, this is the least dramatic and the most likely to actually bite.

---

## NN Findings: F6 A better candidate exists in the "copy, do not excerpt" category, and the brief did not look for it
category:: improvement
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:31
recommendation:: Evaluate mnemo-search against ccrider on one axis above all: whether it keeps a byte-faithful archive of each transcript, because that is the developer's actual losslessness requirement.
tags:: [alternatives, archive, candidate]

The brief compares ccrider against ccx, memsearch and claude-mem, all of which are index-or-summarise tools. It never searches for the category the developer actually described: an ARCHIVE with a distilled layer on top. I searched and found several, and one warrants the panel's attention.

`mnemo-search` (MIT, PyPI) covers Claude Code, Codex, OpenCode, Pi, Antigravity CLI (`agy`) and Grok CLI in one SQLite FTS5 index, with the same `search_sessions` / `get_context` / `get_session` MCP shape ccrider offers. The discriminating feature is that it "copies each session log into `~/.mnemo/archive`, so a session stays searchable and readable after Claude Code's 30-day cleanup, a deleted Codex thread, agy conversation or grok session". That is F4's missing step, built in. It is pure Python standard library plus FTS5 — no Milvus, no ONNX, no uv, which directly addresses the memsearch Windows bug cluster (#914, #899) that the brief lists.

Two honest limits. First, mnemo documents Antigravity CLI and OpenCode but I did NOT find the Antigravity IDE and desktop app stores there, while ccrider is explicit about all three (`~/.gemini/antigravity-cli/brain`, `~/.gemini/antigravity-ide/brain`, `~/.gemini/antigravity/brain`, `README.md:100`). The developer has 503 desktop conversations and 179 MB of `transcript_full.jsonl`; if that is the desktop app store, mnemo would need a contribution before it covers the machine. Second, "installs via `curl | sh` and clones to `~/mnemo`" implies no tracked release pipeline on Windows — I did not verify a Windows install path.

I also evaluated and REJECT `OpenSessionLog/opensessionlog`, which is the closest match on paper (vendor-agnostic SQLite, usage aggregation and reporting, the exact F1 capability ccrider lacks). The GitHub API gives it **0 stars, 0 forks, 4 open issues, and a last push of 2026-07-20** — five months of silence at the time of this review. A 2026-06-26 repo with no users is the precise debt the developer's priority 3 excludes. Naming it matters: it proves the category exists and that its incumbents are not viable yet.

---

## NN Findings: F7 The "distilled layer" is the weakest link, and memsearch's own transaction model is a regression against the stated goal
category:: refactor
impact:: medium
effort:: medium
risk:: medium
evidence:: inferred
code_ref:: plugins/opencode/scripts/parse-transcript.py, plugins/claude-code/transcript.py
recommendation:: Drop the memsearch dependency for v1. Put the distilled layer in plain Markdown files with explicit `path:line` citations into ccrider's rows, and add Milvus only if full-text recall measurably fails.
tags:: [architecture, memsearch, over-engineering]

Attacking the architecture as instructed: "archive, index, distil" is the right decomposition, and the proposal gets the first two orders right. The third is where it spends complexity without buying fidelity.

Every memsearch path the brief describes is fed by a HOOK. `parse_transcript` is a library function that a plugin hook calls with a path; there is no CLI command to run it against an arbitrary file (`src/memsearch/cli.py` has no `parse-transcript` command). Its `index` command is hook-driven and its `watch` command is a daemon. So the "optional distilled layer" is not independent of the four agents — it is the most agent-coupled component in the stack, and it is the one that the developer's priority 2 is most hostile to. The brief lists memsearch's per-agent plugin matrix as a feature. For this specific developer, it is the defect: an indexer should not need eight plugins to be useful.

Add the Windows evidence the brief itself gathered. #911 is OpenCode-on-Windows failing to capture at all. #914 is ONNX `int32` breaking on Windows. #899 is the Milvus Lite lock failing under concurrent hooks instead of waiting. Each is an independent way for the distilled layer to be empty or wrong on this exact machine, and an empty distilled layer silently degrades to "nothing found" rather than an error. The developer's priority 1 (free, no hosted service) is satisfied by all of them, so the tie-breaker is operational reliability on Windows, and memsearch loses it badly.

The thinner alternative is not nothing: Markdown files, one per lesson, each with a `source_session_id` and a `path:line` anchor into the archived transcript, indexed by the same SQLite FTS5 instance the archive already uses. It is auditable, greppable, diffable, `git`-versionable, and has zero new runtime.

---

## NN Findings: F8 The MCP bridge earns its place for writing, not for reading
category:: refactor
impact:: low
effort:: low
risk:: low
evidence:: verified
code_ref:: cmd/ccrider/mcp/anchors.go:46, cmd/ccrider/mcp/watch.go:99
recommendation:: Use ccrider as a CLI in retrospective scripts and keep MCP only for in-session recall; do not build an MCP-only analysis pipeline.
tags:: [mcp, cli, analysis]

The brief asks whether "an MCP bridge adds value or just ceremony". The answer differs by direction, and the proposal picks the wrong one for analysis.

ccrider registers seven MCP tools: `search_sessions`, `list_recent_sessions`, `get_session_messages`, `list_open_sessions`, `generate_session_anchor`, `list_session_anchors`, `wait_for_session`, `send_session_signal` (`cmd/ccrider/mcp/server.go:212-280`, `anchors.go:46-56`, `watch.go:99-128`). Note the brief omits `list_open_sessions` from its list — minor, but it means the brief's MCP inventory was not read from source.

For the LIVING case — an agent mid-task asking "did we solve this before" — MCP is the right transport, because the harness already speaks it, and `wait_for_session` plus signals is genuinely novel work that no competitor I found offers.

For the RETROSPECTIVE case, MCP is overhead with no upside. A retrospective is a batch job over 30 days of history: it wants `SELECT`, joins, aggregates, and the ability to write a regression test that replays the same query. Every one of those goes through `sqlite3` or the `ccrider` CLI, not through a JSON-RPC tool designed to keep an LLM's context small. A retrospective pipeline that is MCP-only is a pipeline the developer cannot test deterministically — and priority 3 ("debt-free") is precisely a complaint about things that cannot be verified.

---

## NN Findings: F9 The 30-day analysis window is realistic; the binding constraint is read amplification, not volume
category:: improvement
impact:: medium
effort:: low
risk:: low
evidence:: inferred
code_ref:: internal/core/importer/importer.go:50, internal/core/db/schema.go:62
recommendation:: Size the analysis path by messages and tool outputs, not by megabytes; scope every retrospective query to a project path and a provider, and never scan a whole table.
tags:: [performance, analysis, sqlite]

The brief asks whether the 30-day window is realistic given the measured volumes (1.56 GB Claude, 127 MB Codex, 179 MB Antigravity, 1.2 GB OpenCode, 2.1 GB T3). Mostly yes, but not for the reason the brief implies.

Volume is not the problem. SQLite handles a few GB comfortably, and ccrider already keeps two FTS5 shadows (`messages_fts` with porter, `messages_fts_code` without) so code symbols stay searchable (`schema.go:92-105`). The problem is that the largest and most interesting slice is TOOL OUTPUT. ccrider stores tool input and output verbatim in `tool_uses` (`schema.go:62-71`) and never indexes them. So a retrospective that asks "where did the assistant keep fighting the same failing test" — the single most valuable friction signal the developer described — cannot use FTS at all for the error text; it must scan `tool_uses.output` linearly.

At the developer's scale, with thousands of sessions, that scan is the real cost, and it degrades quadratically if the retrospective is written as a per-session query in a loop. The fix is cheap and belongs in the design now: add a third FTS5 table over `tool_uses.output` (truncated, which ccrider already does not do) and constrain every retrospective query by `sessions.project_path` and `provider` first.

Also worth flagging: the T3 store (2.1 GB `statev2.sqlite`) is not in ccrider's provider list at all. If the developer uses T3 Code as a harness, the largest single artifact in the measured set is invisible to the proposed indexer. The brief lists it in machine facts and never asks whether the stack covers it.

---

## NN Findings: F10 A 139-star single-maintainer indexer is a more serious concentration risk than the brief's star-count dismissal admits
category:: change
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: internal/core/session/provider.go:77
recommendation:: Treat ccrider's SQLite file as a disposable cache, keep raw transcripts and the distilled Markdown as the assets, and add a rebuild-from-scratch test so an abandoned maintainer costs an evening, not the archive.
tags:: [bus factor, risk, architecture]

The brief asks the question directly: "What happens when the maintainer of a 139-star project walks away?" The numbers make this the dominant architectural risk, and the proposal's answer is not good enough.

Verified via the GitHub API: 139 stars, 10 forks, MIT, not archived, last push 2026-12-06. Recent commit counts are 36 in the last 30 days and 50 in the last 90 — the brief's 35 and 50 are close enough to be noise, and I confirmed 52 total PRs with only 1 open and 14 issues with 0 open. Those are healthy numbers, and I am not arguing the project is dying. I am arguing the opposite of what the numbers suggest at first glance: **a bus factor of one is cheap to absorb only if the artifact is recoverable without the maintainer.**

Six provider parsers and three Antigravity stores sit behind a single author (`internal/core/session/provider.go:77-228` is the whole registry). Harness on-disk formats change on the harness's schedule, not ccrider's. When Claude Code or Antigravity renames a field, ccrider emits zero messages for that provider until the maintainer ships a fix, and if the maintainer has stopped, that is permanent. Meanwhile the transcripts keep being written and, per F4, keep being swept.

This is the strongest argument in the whole review for a snapshot-first architecture. If the raw transcripts are archived byte-for-byte by an independent process, ccrider's outage is an inconvenience and a re-index. If ccrider is the only place the data is normalised, its parser regression silently becomes data loss on everything it failed to read. The proposal's "read-only, no copy" design is elegant precisely until it isn't, and it concentrates the single-maintainer risk across the entire system instead of confining it to the index layer.

---

## NN Findings: F11 The brief's own rejections are inconsistent, and the inconsistency hides a real risk
category:: improvement
impact:: low
effort:: low
risk:: low
evidence:: verified
code_ref:: temp/analysis/session-memory-artifact/orchestrator-prompt.md:65, temp/analysis/session-memory-artifact/orchestrator-prompt.md:49
recommendation:: Apply one explicit scorecard — independence, Windows health, archive fidelity, bus factor — to every candidate including ccrider, and publish the scores so the rejections are falsifiable.
tags:: [method, fact-check]

The brief rejects ccx for having "Zero commits in the last 30 days" and a maintainer holding "175 of 177 commits", then accepts ccrider which is ALSO a single-author project ("244 of ~265 commits") with the same structural shape. It rejects claude-mem for token cost and for accumulating near-duplicate observations, but never applies an equivalent check to the proposed distilled layer, which will accumulate near-duplicate lessons for exactly the same reason.

Two smaller corrections, both verified:

ccx issue #36 is no longer "still unanswered". It has one comment as of this review, and it remains open. Whether the comment is a maintainer acceptance or a community "me too" changes the argument; the brief asserts a state of the world that has moved.

The brief's ccx figure of 4 open issues includes pull requests. GitHub's `search/issues?repo=thevibeworks/ccx&is:issue&is:open` returns 4 issues and 0 open PRs, but the repository's `open_issues_count` of 4 is coincidentally equal, so the two number families must not be mixed. The same trap applies to ccrider, whose `open_issues_count` of 1 is the open PR, not an open issue — the brief gets this one right, and it should be the only counting method used.

I also want to be explicit that the brief is RIGHT about claude-mem. 122,082 stars are verified, and the rejection reason — an LLM observer summarising every tool call — is the correct architectural disqualifier for a "faithful archive, not a summarising memory" requirement. That is the clearest call in the original research, and it should not be reopened.

---

## NN Findings: F12 A project-local skill is the right layer, but "reads ccrider through MCP" is the wrong contract
category:: refactor
impact:: medium
effort:: low
risk:: low
evidence:: inferred
code_ref:: cmd/ccrider/mcp/server.go:261, cmd/ccrider/mcp/anchors.go:46
recommendation:: Have the skill read the archive and the ccrider DB directly through a documented CLI plus `generate_session_anchor`, and treat MCP as one adapter among several rather than the skill's only input.
tags:: [skill, contract, architecture]

The brief proposes "a thin project-local skill (not a parser) that reads ccrider through MCP and writes cited lessons". The "not a parser" half is the wisest decision in the proposal and should be kept: writing a fifth transcript parser is the one thing a solo developer should never do.

The "through MCP" half is where it goes wrong. `get_session_messages` (`server.go:261`) is shaped for an agent exploring interactively. A skill that writes CITED lessons needs stable identifiers it can reproduce later, and the useful primitive for that already exists and is not the message reader: `generate_session_anchor` and `list_session_anchors` (`anchors.go:46-56`) produce durable references into a session. Those are what a citation should be, so that a lesson written in December still resolves in March after the session has fallen out of `cleanupPeriodDays` (F4) — and that only works if the archive exists (F6).

The through-MCP contract also makes the skill untestable. A skill that emits `path:line` citations into archived files can be verified by a script; a skill that depends on JSON-RPC tool output and on the assistant's compliance cannot. Given the developer's priority 3, the skill should be an ordinary file transformation with a CLI in front of it, and MCP should be the convenience wrapper — the inverse of the proposal.

One last point on the skill layer that the brief does not consider: the skill will live in exactly one harness's config directory unless it is duplicated four ways. `~/.agents/skills/` and per-harness skill folders are not standardised across Claude Code, Codex, OpenCode and Antigravity. The "independent of the four agents" goal, at the skill layer, is genuinely unsolved by the proposal, and a plain script plus a Markdown convention in the repository sidesteps it entirely.
