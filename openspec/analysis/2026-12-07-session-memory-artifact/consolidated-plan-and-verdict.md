---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Consolidated plan and verdict - session memory artifact"
single_provider_panel: false
no_cross_critique: false
roster:
  analyst_a: "DeepSeek V4.1 Flash 1017 (opencode-go/deepseek-v4.1-flash)"
  analyst_b: "GPT-6.1 Terra (codex/gpt-6.1-terra)"
  analyst_c: "Gemini 4 Neon (antigravity/gemini-4-neon, provider ran gemini-4-neon-high)"
  consolidator: "orchestrator (no fourth model was available: Anthropic quota exhausted)"
consolidator_substitution: "The consolidator is the orchestrator of the parent thread, not an independent model. Read this report with that discount."
---

# NN Decisions

## NN Decisions: D1 Adopt the two-layer contract, not a single tool

decision:: adopt
status:: first batch
confidence:: high

The three analysts converged, each through a different candidate, on the same structural
correction: the proposal confused an **index** with an **archive**. Both must exist and they
are different contracts.

- **Layer 0 — raw archive.** Byte-faithful snapshots of what each harness already wrote,
  taken before any retention clock deletes them. No LLM, no rescoring, no derived schema.
  This is the only layer that is genuinely lossless, and it is the source of truth.
- **Layer 1 — index and analytics.** A rebuildable projection over Layer 0. Disposable by
  construction: if the tool is abandoned, Layer 0 still restores everything.
- **Layer 2 — distilled knowledge.** Cited lessons in Markdown, each pointing into Layer 0
  or Layer 1 by session id and line. This is the only layer that summarises, and it
  summarises on purpose.

Evidence: deepseek F1/F6/F7, terra F1/F2/F7, neon F1/F2/F6; `cross-critique-deepseek.md`
N2/N6, `cross-critique-neon.md` N1/N2.

## NN Decisions: D2 Pick the indexer second, and only after the smoke test

decision:: defer-until-evidence
status:: first batch
confidence:: high

`kenn-io/agentsview` is the leading candidate on three independent counts: per-message
`model`/token/`effort` columns, a deterministic zero-LLM Friction Log, and native discovery
of the T3 Code Antigravity roots. It is also the one whose two remaining gaps were exposed
by the panel itself:

- **No raw-byte archive**, and it skips `transcript_full.jsonl` (`cross-critique-neon.md` N1).
- **CGO-required SQLite**, tied to the still-open Windows hang issue #1599
  (`cross-critique-deepseek.md`, `docs/agents/build.md:86`).

Therefore agentsview may be adopted **only** together with an independent Layer 0 and only
after a Windows 11 smoke test against the real corpus. Not before.

Ranking recorded by the panel, with no majority vote applied:

1. `agentsview` — first, conditional on the smoke test and on Layer 0 existing independently.
2. `CASS` — best analytics schema, **disqualified as a foundation** by its non-OSI licence
   rider (`cass/LICENSE:12-47`); also needs a Rust toolchain absent from this machine.
3. `mnemo-search` — withdrew for the same defect it was proposed to fix: no
   model/token/effort schema. 4 stars, 2 forks, 1 commit in 30 days.
4. `ccrider` — last. Same missing-metadata defect, plus it skips subagents, Codex
   `archived_sessions`, OpenCode child sessions and Antigravity `transcript_full.jsonl`.

Minority objection to record: analyst C judged CASS "stronger than Terra noted" on pure-Rust
engineering before rejecting it on licence, while analyst A judged it "worse than he said on
Windows" because no Rust toolchain exists here. Both are true and neither changes the outcome.

## NN Decisions: D3 Every candidate misses `transcript_full.jsonl`

decision:: accepted-finding
status:: first batch
confidence:: high

`cross-critique-deepseek.md` N3, proposed by no one in phase 1: **all four candidate
indexers read only `transcript.jsonl`**. The 179 MB of `transcript_full.jsonl` measured on
this machine is unindexed by ccrider, CASS, agentsview and mnemo alike.

Consequence: swapping indexers cannot recover that data. Layer 0 must capture **both**
Antigravity files, and any indexer adopted later needs a mapping that includes the full
variant. This finding alone justifies the archive-first ordering of D1.

## NN Decisions: D4 Surviving agreements (five findings corroborated by all three)

decision:: accepted-finding
status:: first batch
confidence:: high

- A read-only handle on a live WAL SQLite database is not a consistent snapshot. Use the
  SQLite online backup API; a file copy is not a backup. (`terra:F2`, `deepseek:F2`, `neon:F2`)
- A larger `cleanupPeriodDays` is not a backup, and it is currently unset on this machine.
- MCP is convenient but is not read-only: `generate_session_anchor` writes and
  `send_session_signal` posts. Retrieved transcript text must be treated as untrusted data.
  (`terra:F5`)
- `memsearch` should be dropped from v1. The brief's premise for rejecting it was factually
  wrong (parsers exist for five formats); the real defect is hook-only recall with no CLI
  subcommand, which makes it the **most** agent-coupled component in the stack — the exact
  opposite of the requirement. (`deepseek:F3/F7`, `neon:F5/F6`)
- Every per-message claim about model, tokens and duration must be measured per provider
  before any analytics promise is made. (`terra:F6`)

## NN Decisions: Gaps the panel could not close

decision:: defer
trigger:: a Windows 11 smoke test and a per-provider metadata audit

- Nobody measured parser behaviour against the real corpus; every fidelity claim is a
  reading of source, not a run.
- Analyst B hit the unauthenticated GitHub API rate limit and marked its numeric claims
  `unverified`; those were re-verified by the orchestrator, but that re-verification is not
  part of this record.
- The consolidator is not an independent model. An Anthropic quota exhaustion removed the
  fourth voice, so this consolidation carries the orchestrator's own prior beliefs. This is
  the weakest link in the whole run and it is declared rather than hidden.
