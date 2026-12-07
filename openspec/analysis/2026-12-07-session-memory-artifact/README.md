# Session memory artifact review — provenance

Date: 2026-12-07
Analysed SHA: `dcb2ee253249812de5e3a7fb99223c66e84fb570`
Branch: `analysis/session-memory-artifact`
Skill: `nn-dev-multimodel-review` (variant A — panel over an artifact, not a code diff)

## What was reviewed

Not a source file. The artifact under review was a **proposal**: a cross-harness
session-memory stack for a solo developer running Claude Code, Codex, OpenCode and
Antigravity on Windows 11.

The proposal, as it stood before the panel:

1. `ccrider` (MIT, Go) as the single read-only indexer over each harness's own
   transcript folder, exposed through MCP.
2. `memsearch` (MIT, Zilliz) as an optional distilled layer — Markdown as source of
   truth, Milvus as a rebuildable shadow index.
3. A thin project-local skill that reads the index and writes cited lessons.

The brief handed to the analysts is `orchestrator-prompt.md`. It presents every
numeric claim as a **claim to challenge**, not as a given.

## Roster actually run

| # | Role | Requested | Provider | Actually executed | Findings |
|---|---|---|---|---|---|
| A | analyst | `DeepSeek V4.1 Flash 1017` | `opencode` (`opencode-go/deepseek-v4.1-flash`) | same | 12 |
| B | analyst | `GPT-6.1 Terra` | `codex` (`gpt-6.1-terra`) | same | 8 |
| C | analyst | `Gemini 4 Neon` | `antigravity` (`gemini-4-neon`) | **`gemini-4-neon-high`** (provider-reported) | 10 |
| — | consolidator | not decided | — | — | — |

Three distinct providers. One deviation recorded: analyst C was requested as
`gemini-4-neon` and the provider reported running `gemini-4-neon-high`.

Model ids of the form `provider/label` in the capability list are **labels**, not
ids. `delegate_task` rejects them; the real ids are lowercase, for example
`gemini-4-neon`, `gpt-6.1-terra`, `opencode-go/deepseek-v4.1-flash`.

## Outcome of phase 1

The panel invalidated the proposal's core recommendation. Five findings were reached
independently by all three analysts:

- `ccrider`'s message schema carries no model, token usage, effort or per-message
  timing, so it cannot answer the developer's own priority-5 questions.
- A read-only view of a live SQLite database is not a consistent snapshot.
- The brief's claim that only Claude Code has raw-transcript parsers in `memsearch`
  is false; the real defect is hook-only recall with no CLI subcommand.
- A superior candidate existed outside the categories the brief searched.
- `memsearch` should be dropped from v1.

Candidates the panel proposed that the original research did not consider:
`kenn-io/agentsview`, `vshulcz/deja-vu`, `Dicklesworthstone/coding_agent_session_search`,
`mnemo-search`.

## Status when paused

Phase 2 (cross critique) **not run**. Consolidator **not chosen**, because the
Anthropic quota (5-hour limit) was exhausted and the consolidator must not have
proposed a candidate itself.

Open decision for the next session:

- **Option A** — two consolidators, `gpt-6.2-astra` (`codex`) and `gemini-4-carbon`
  (`antigravity`), recording disagreements between them instead of voting.
- **Option B** — a single consolidator, `gpt-6.2-astra`.

Deferred by the maintainer's instruction: a Windows smoke test of `agentsview`
against the real transcript corpus, run with `DeepSeek V4.1 Flash` **after** phase 2,
never in parallel with the panel.

## Phase 2 outcome

Cross critique ran with the same three models. Two of the three withdrew or degraded their
own phase-1 candidate:

- Analyst B withdrew `CASS` after reading its `LICENSE`: a **non-OSI OpenAI/Anthropic rider**
  that applies to derivative works. Terra's own words: "my phase-1 recommendation failed to
  consider it".
- Analyst A withdrew `mnemo-search` for **the same defect it was proposed to fix**: no
  model, token, `effort` or duration columns. 4 stars, 1 commit in 30 days.
- Analyst C accepted two real gaps in its own `agentsview` proposal: no raw-byte archive, and
  CGO-required SQLite linked to the still-open Windows hang issue #1599.

The consolidated verdict is `consolidated-plan-and-verdict.md`: adopt a two-layer contract
(raw archive plus rebuildable index), pick the indexer only after a Windows smoke test, and
note that **every candidate reads only `transcript.jsonl`**, leaving `transcript_full.jsonl`
unindexed — a finding nobody raised in phase 1.

## How to read these files

- `orchestrator-prompt.md` — the brief every analyst received.
- `review-panel_spec_NN.md` — the output format contract, copied unchanged.
- `independent-analysis-<key>.md` — **verbatim model output**, one file per analyst.
  These are evidence, not accepted conclusions. Every finding carries an `evidence`
  field (`verified`, `inferred`, `unverified`); treat `unverified` as a question.
- `cross-critique-<key>.md` — **verbatim model output**, phase 2. Each analyst judged the
  other two reports and the two foreign candidates.
- `consolidated-plan-and-verdict.md` — the orchestrator's consolidation. It is **not** an
  independent fourth voice: the Anthropic quota was exhausted, so no consolidator model was
  available. Read it with that discount, which the file itself declares.
- A finding that cites a URL was reachable when the analyst opened it. A finding that
  cites `path:line` refers to the SHA above.

## Known limitations

- Analyst B hit the unauthenticated GitHub API rate limit and marked several numeric
  claims `unverified`. Those figures were re-verified by the orchestrator through the
  API during the same session, but that re-verification is not part of this record.
- No analyst measured parser behaviour against the real corpus. Every fidelity claim
  is a reading of source, not a run.
- The panel does not instrument token spend; the preflight estimate is not a
  measurement.
