# Review brief — cross-harness session memory for four coding agents

You are one of three independent analysts. Read `review-panel_spec_NN.md` in this
folder first: it is the format contract. Then answer the question below.

## The question

A solo developer runs four coding agents on Windows 11:

- Claude Code
- Codex CLI
- OpenCode
- Antigravity (CLI, IDE and desktop app)

He wants ONE persistent memory system, shared across all four, that depends on
none of them. His stated priorities, in his own ranking:

1. **Free.** No account, no subscription, no hosted service.
2. **Independent of the four agents.** Not a plugin that only works inside one.
3. **Recent and debt-free.** He values recency, a clean architecture and
   frequent commits more than star count.
4. **Lossless enough.** He will run retrospective analyses over at most the last
   30 days, but wants older sessions preserved if the cost is low.
5. **Analysis sessions.** He wants to run sessions that read his own past
   sessions to find errors, recurring friction, and better practices — and to
   see how long things took and which models were used.

His goal is NOT a summarising memory. It is a faithful archive plus a distilled
knowledge layer on top.

## The candidate stack under test

The current proposal, from earlier research in this thread:

- **ccrider** (MIT, Go single binary) as the single indexer. It reads each
  harness's own transcript folder read-only and indexes everything into one
  local SQLite FTS5 database. It also exposes an MCP server.
- **memsearch** (MIT, Zilliz) as the optional distilled layer: Markdown as
  source of truth, Milvus as a rebuildable shadow index, progressive recall
  going back to the raw transcript.
- A thin project-local **skill** (not a parser) that reads ccrider through MCP
  and writes cited lessons, so a retrospective session can produce durable,
  auditable knowledge.

Facts gathered on 2026-12-07, which you must treat as CLAIMS TO CHALLENGE,
not as given truths. Verify them yourself against primary sources.

### ccrider
- https://github.com/neilberkman/ccrider — MIT, Go, single binary, no runtime deps.
- Created 2025-11-11. Last release v1.20.1 on 2026-12-06. 35 commits in the last
  30 days, 50 in the last 90.
- 14 issues total, **all 14 closed, 0 open**. 1 open PR. 139 stars, 10 forks.
- One maintainer (neilberkman), sole owner of the account; 244 of ~265 commits.
- Issue #38: on Windows, OpenCode sync always failed (`SQL logic error: out of
  memory`) because of a malformed SQLite DSN. Reported 2026-10-26, fixed the
  same day in v1.14.1, with native Windows CI added.
- Supports Claude Code, Codex, OpenCode, Pi, Antigravity (CLI, IDE, desktop),
  Copilot CLI, Amp.
- MCP tools: `search_sessions`, `list_recent_sessions`, `get_session_messages`,
  `generate_session_anchor`, `list_session_anchors`, `wait_for_session`,
  `send_session_signal`. Provider filter accepts `claude`, `codex`, `copilot`,
  `opencode`, `pi`, `antigravity`, `antigravity-ide`, `antigravity-desktop`, `amp`.
- Claimed read-only over source transcripts.

### ccx (rejected)
- https://github.com/thevibeworks/ccx — Apache-2.0, Go.
- Last commit 2026-10-17 (51 days before the research date). **Zero commits in
  the last 30 days.** Last release v0.18.0 on 2026-10-17. 13 stars.
- One contributor: 175 of 177 commits.
- Its own issue #36 ("would you welcome support for opencode sessions?"), opened
  2026-08-12, still unanswered.
- Only covers Claude Code, Codex and Grok, not OpenCode or Antigravity.

### memsearch
- https://github.com/zilliztech/memsearch — MIT, Python.
- 3,011 stars, 303 forks. Created 2026-02-09. Last release v0.4.28 on 2026-12-07,
  five releases in 24 days. 29 commits in the last 30 days.
- 189 issues total, 43 open. 413 of 526 commits by one Zilliz engineer.
- Backed by Zilliz, the company behind Milvus.
- Ships plugins for Claude Code, Codex, Antigravity, OpenCode, DSH, OpenClaw,
  Pi, WorkBuddy.
- Markdown is the source of truth; Milvus is a rebuildable shadow index.
- Progressive recall: `search` -> `expand` -> `parse-transcript` (raw dialogue).
  `plugins/claude-code/transcript.py` implements the Claude JSONL parser, and
  `parse-transcript.sh` is a hook. **Only Claude Code has the raw-transcript
  layer.**
- Open issues that matter on Windows: #914 (ONNX `int32` breaks on Windows),
  #911 (OpenCode on Windows: capture stays pending, assistant text missing,
  console flashes), #899 (Milvus Lite lock under concurrent hooks), #890 (the
  default OpenAI model shuts down 2026-12-11).
- Requires Python, uv, ONNX (~558 MB download) and Milvus Lite.

### claude-mem (rejected)
- https://github.com/thedotmack/claude-mem — Apache-2.0, TypeScript. 122k stars.
- Rejected because its architecture is "an LLM observer reads every tool call and
  summarises it", which costs tokens continuously and discards fidelity.
- Issue #5023: the observer re-read up to ~100,000 tokens per tool call and
  silently drained a subscription quota (~$17.72 in 3 hours reported). Fixed in
  November 2026: observer budget 400k -> 100k chars, Edit payload trimming,
  per-turn usage logging, and backlog discarded after a quota reset since
  v15.11.0.
- Issues #3163, #3038: near-duplicate observations accumulate indefinitely.

### Facts about the developer's machine (measured 2026-12-07)
- `~/.claude/projects/`: 1.56 GB, 2,813 files, 358 sessions including subagents
  under `<session-id>/subagents/agent-*.jsonl`.
- `~/.codex/sessions/` + archived: 127 MB, 134 rollouts.
- `~/.gemini/antigravity/brain/`: 503 conversations, 179 MB of
  `transcript_full.jsonl`.
- `~/.local/share/opencode/opencode.db`: 1.2 GB.
- `~/.t3/userdata/statev2.sqlite`: 2.1 GB.
- Claude Code deletes session transcripts after `cleanupPeriodDays`, default 30,
  and the setting is currently UNSET on this machine.
- Per-event metadata available in Claude Code JSONL includes `message.model`,
  `requestedModel`, `usage.input_tokens`, `cache_creation_input_tokens`,
  `cache_read_input_tokens`, `output_tokens`, `thinkingDurationMs`, `effort`,
  `timestamp`, `gitBranch`, `isSidechain`, `entrypoint`.

## What you must do

Do NOT simply agree with the proposal. Your job is to find where it is wrong.

1. **Verify the claims independently**, using the web: the official repos, their
   issue trackers, their docs, the GitHub API, and credible community
   discussion (Hacker News, Reddit, blog posts). If a claim above is wrong, say
   so and cite the source that contradicts it.
2. **Look for a better candidate we have not considered.** Search actively. If a
   tool exists that is free, independent of the four agents, recent, debt-free,
   and actually used, that beats this stack, name it and justify it.
3. **Attack the architecture itself.** Is "archive, index, distil" the right
   decomposition? Is ccrider's read-only copy model sound? Does an MCP bridge
   add value or just ceremony? Is the 30-day analysis window realistic given the
   measured data volumes?
4. **Name the failure modes we have not named.** What breaks first? What is the
   migration cost if a harness changes its on-disk format? What happens when the
   maintainer of a 139-star project walks away?

## Rules

- Every finding needs evidence: a URL you actually opened, or a `path:line` you
  actually read. Mark each one `verified`, `inferred` or `unverified`.
- Prefer primary sources: official repositories, issue trackers, official docs,
  the GitHub API. Do not cite aggregator blog posts as authority.
- 5 to 12 findings. Do not invent problems to fill a quota, and do not pad with
  praise.
- If the proposal is broadly correct, say so clearly and spend your effort on the
  parts that are wrong or missing. Agreement is allowed; vague agreement is not.
- Write only your own file. Do not create a worktree of your own, do not load
  skills, do not run the AGENTS.md session ritual, do not edit any other
  analyst's report.
- Write the report section by section rather than in one huge write.
- UTF-8 without BOM, LF line endings.
