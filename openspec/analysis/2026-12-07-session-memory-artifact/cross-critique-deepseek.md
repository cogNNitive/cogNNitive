---
level: 3
parent_spec:
  name: "review-panel_V_0-1-0"
  url: "review-panel_spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Cross critique - deepseek"
---

# NN Critiques

Method note before the verdicts. I re-cloned all four candidates at HEAD on
2026-12-07 into `D:/tmp/opencode/xc-deepseek/` (`ccrider`, `cass`, `agentsview`,
`mnemo`, plus `ns` for `nicknisi/sessions`) and read their source. My phase-1
report was built on `orchestrator-prompt.md` and clones of ccrider, memsearch and
a `mnemo-search` reading; it never opened CASS or agentsview. That is the gap
this phase closes, and it closes it against me.

Headline first, because the panel needs it: **I was wrong about my own
candidate's category, and Terra and Neon were each wrong about something
material too.** `szupzj18/mnemo` is real and it does archive, but it stores **no
per-message model or token data at all** (`mnemo/model.py:20-26`, `Msg` has no
such field), so it cannot answer priority 5 — the very requirement that killed
ccrider. CASS, which Terra hedged on as "not a proven winner", is **stronger than
he claimed** (it has a byte-copying raw mirror and a per-message `token_usage`
ledger). agentsview, which Neon promoted, is the richest analytics tool of the
four but requires CGO and carries a pure-Windows CI hang. My own proposal now
ranks third, and I say so below rather than defend it.

Shared facts verified once, cited throughout:

- `cass/LICENSE:1` reads `MIT License (with OpenAI/Anthropic Rider)`, and
  `:18-47` defines a rider that also forbids the licensee from making the
  Software available "to or for" any Restricted Party, applying to
  "Derivative Works". GitHub therefore reports `NOASSERTION`. **verified**
- `agentsview/docs/agents/build.md:86`: "the SQLite driver requires CGO".
  **verified**
- `mnemo/model.py:20-26` (`Msg` dataclass) and `mnemo/index.py:21-58` (the whole
  `SCHEMA`) contain no model, usage, effort or thinking columns. **verified**
- `ccrider/pkg/antigravitysessions/parser.go:85-88` registers **three** roots
  (`antigravity-cli`, `antigravity-ide`, `antigravity`). **verified**
- `cass/src/sources/config.rs:705-706` and `:725-726` register **two**
  Antigravity roots (`~/.gemini/antigravity`, `~/.gemini/antigravity-cli`), with
  no `antigravity-ide`. **verified**
- `mnemo/sources/agy.py:10-11,103` registers **one**: `~/.gemini/antigravity-cli/conversations`.
  **verified**
- None of the five clones indexes `transcript_full.jsonl`
  (grep counts: cass 3 hits, all in a resume-path doc-comment and a test at
  `cass/src/lib.rs:119235,96249`; agentsview 0; mnemo 0). **verified**
- Machine toolchains on this Windows 11 box: `go1.26.4`, `Python 3.12`,
  `uv`; **no `rustc`, no `cargo`, no `gcc`, no `clang`, no `zig`.**
  **verified** — `Get-Command` for each name.

---

## NN Critiques: Review of terra F1 (a searchable index is not a faithful archive)
target:: terra:F1
stance:: partially agree

Correct and well-aimed at the proposal, but the claim "ccrider's official README
says it imports canonical transcript.jsonl and excludes the diagnostic
transcript" is *also* true of CASS, so the finding does not discriminate between
the candidate Terra went on to favour. `cass/src/connectors/antigravity.rs:35`
accepts only a path whose `file_name() == "transcript.jsonl"`, and
`cass/src/lib.rs:119235` describes `transcript_full.jsonl` as merely "a sibling
[that] may also appear". The 179 MB `transcript_full.jsonl` set measured on this
machine is therefore unindexed by **both** ccrider and CASS.
Moreover `ccrider/pkg/antigravitysessions/parser.go:97-100` gives an explicit,
defensible reason — "intentionally excluded to avoid duplicate sessions and
excess tool-output indexing" — which F1 reads as an oversight.

Narrower than stated, and it should have been applied to CASS symmetrically.

## NN Critiques: Review of terra F2 (SQLite source snapshots need consistency, not file copies)
target:: terra:F2
stance:: agree

Verified against primary source and it is the sharpest finding in Terra's report.
The OpenCode store is one 1.2 GB live SQLite database, and neither a read-only
DSN nor a file copy yields a restorable historical snapshot.

My phase-1 F2 asserted the same asymmetry, so this is a place where two
independent reviews converged from different evidence. Two additions Terra does
not make, both verified: agentsview ships a **Windows-specific** consistent
snapshot path (`agentsview/internal/rawcapture/sqlite_snapshot_modernc_windows.go`)
and a `source_missing_at` column (`agentsview/internal/db/schema.sql:106`), so it
is the only one of the four that has already paid F2's cost; and CASS has an
equivalent byte-copy layer, `cass/src/raw_mirror/store.rs:671`, whose own comment
speaks of keeping "the only copy of a session whose provider has since deleted
it (#522)".

F2 is right, and it quietly argues for the two tools Terra was least sure about.

## NN Critiques: Review of terra F3 (test CASS as a serious alternative)
target:: terra:F3
stance:: scope

Stance-wise I agree CASS deserved a bake-off. The problem is the hedge. Terra
wrote that "connector breadth is not proof of coverage of all three Antigravity
variants, fidelity, actual adoption, recency, or lower debt" and left it there,
which understates CASS on one axis and overstates it on another. Both were
checkable in the same clone.

CASS is **better than Terra implies** on fidelity and analytics. It has
`cass/src/storage/sqlite.rs:3029-3043` on `conversations`
(`total_input_tokens`, `total_output_tokens`, `total_cache_read_tokens`,
`estimated_cost_usd`, `primary_model`) and a full per-message ledger at
`cass/src/storage/sqlite.rs:4771-4810` (`model_name`, `model_family`, `model_tier`,
`input_tokens`, `output_tokens`, `cache_read_tokens`, `thinking_tokens`,
`estimated_cost_usd`), plus a byte-copying `raw_mirror` (`src/raw_mirror/store.rs`).
That is a strictly richer analytical substrate than anything my candidate has.

CASS is **worse than Terra implies** on Windows and on coverage. It is Rust;
this machine has no `rustc` and no `cargo` (verified), so any local build, any
fork and any patch requires installing a toolchain that does not exist here —
and the licence makes forking legally hazardous (see my critique of `neon:F4`).
It covers two Antigravity roots, less than ccrider's three, and has **zero** T3
or `statev2` references (grep count 0). It also pulls `franken-agent-detection`
from a pinned *git revision* with 20 feature flags (`cass/Cargo.toml:181`), so
the supply graph is not a published-crate dependency tree.

Correct instinct, incomplete execution. It should have been `verified` on both
halves rather than left as a caveat.

## NN Critiques: Review of terra F4 (do not assume one shared memsearch index works)
target:: terra:F4
stance:: agree

Verified and it is the most welcome correction in Terra's report, because it
corrects *my* framing as much as the brief's. My phase-1 F7 built an argument on
"memsearch's Windows bug cluster" without checking whether ONNX is mandatory.
Terra read the configuration doc and found ONNX is one optional embedding
provider at ~558 MB, not a hard requirement; Milvus is likewise selectable.

The conclusion survives — I still reject memsearch for this stack — but for a
narrower reason than I gave: the defect is the **hook coupling**, not a forced
ONNX/Milvus install. That is a real self-correction and it belongs in the panel
record.

## NN Critiques: Review of terra F5 (MCP exposes more authority than retrospective search needs)
target:: terra:F5
stance:: agree

Verified. `generate_session_anchor` writes and `send_session_signal` posts, so
"source-read-heavy" is not "read-only server". My phase-1 F8 reached the same
distinction from `cmd/ccrider/mcp/anchors.go:46,watch.go:99`, and Terra adds the
security frame (retrieved text as untrusted data) that mine lacked.

One refinement neither of us stated: the write tools are *deliberate* and this
is not a vulnerability, so the recommendation should be scoping and hard gating,
not removal. Terra's recommendation does exactly that. No objection.

## NN Critiques: Review of terra F6 (measure model and duration completeness independently)
target:: terra:F6
stance:: agree

This is the finding that most deserves promotion. Terra marked it `inferred`;
it is now `verified` and it is the strongest single argument against ccrider —
stronger than my phase-1 F1, which said the same thing but stopped at "the schema
lacks the columns" without measuring whether *any* candidate had them.

`ccrider/internal/core/db/schema.go:36-50` shows the `messages` table ending at
`version TEXT`, with no model, usage, effort or duration column. Terra's refusal
to assume, when ccrider's own docs advertise search rather than analytics, is the
right epistemics. This is the axis on which the choice should be made.

## NN Critiques: Review of terra F7 (retention and maintenance need explicit recovery objectives)
target:: terra:F7
stance:: agree

Verified and sound. "Preserve source bytes and a manifest recording source,
capture time, hash and parser version" is the correct contract, and it is what
this machine's problem actually needs: a byte-faithful snapshot that outlives
any one parser.

Worth noting the irony the panel should resolve: the candidate that meets Terra's
recovery objective best is not ccrider, nor Terra's own CASS, but the one whose
raw archive is an explicit release-tracked product feature
(`agentsview/docs/internal/local-session-archive.md`), and CASS's `raw_mirror`.

## NN Critiques: Review of terra F8 (limited confidence in the brief's numbers)
target:: terra:F8
stance:: agree

Honest and correct to flag. I hit no rate limit, so I can close the gap Terra
left, via the authenticated GitHub API on 2026-12-07:

- `ccrider`: 139 stars, 10 forks, MIT, pushed 2026-12-06, 0 open issues,
  1 open PR — matches the brief. **verified**
- `agentsview`: 6,642 stars, 703 forks, MIT, pushed 2026-12-07, 122 open
  issues and PRs, `v0.50.0` — matches Neon's claims. **verified**
- `cass`: 1,333 stars, 158 forks, pushed 2026-12-07, license `NOASSERTION`.
  **verified**
- `szupzj18/mnemo`: **4 stars, 2 forks, 1 commit in the last 30 days**, pushed
  2026-12-02, created 2026-09-24 — see my `N2`. **verified**

Terra's caution was right, and the numbers, once available, favour its own
analytical objection rather than its own candidate.

---

## NN Critiques: Review of neon F1 (ccrider drops models, token usage, thinking duration, effort)
target:: neon:F1
stance:: agree

Verified and better evidenced than my own equivalent. Neon cites all three layers
that must fail together — `schema.go`, all 12 migrations in `migrations.go`, and
the ingest struct itself (`pkg/ccsessions/parser.go:12-69`) — which is exactly the
proof that a column cannot be added by SQL after the fact. I confirmed
`ccrider/internal/core/db/schema.go:36-50` independently.

This is the finding that decides the stack, and it is unanimous across the panel.
No correction.

## NN Critiques: Review of neon F2 (ccrider silently excludes large parts of the transcript corpus)
target:: neon:F2
stance:: agree

Demoted only in scope, not in truth. Spot-checked and it holds:
`ccrider/pkg/opencodesessions/parser.go:225` really does filter
`WHERE s.parent_id IS NULL`, and `internal/core/importer/importer.go:311-315`
really does carry a `skipSubagents` path.

Two corrections to the *surrounding* claim. First, the Antigravity hardcoding
claim ("hardcodes `DefaultRoots()` to `~/.gemini/antigravity-cli`,
`~/.gemini/antigravity-ide`, `~/.gemini/antigravity`") is accurate but is a
*strength*, not a gap: those are **three** roots, which is one more than CASS
supports and two more than mnemo. Second, the "`transcript_full.jsonl` is
explicitly excluded ... losing truncated tool payloads and full context" framing
implies ccrider is uniquely lossy. It is not: CASS accepts only
`transcript.jsonl` (`cass/src/connectors/antigravity.rs:35`) and agentsview reads
only `transcript.jsonl` (`agentsview/internal/parser/antigravity_brain_transcript.go:56`).
This is the panel-wide blind spot, so F2 is correct but understates how
universal it is.

## NN Critiques: Review of neon F3 (agentsview beats ccrider on analytics, coverage, bus factor)
target:: neon:F3
stance:: partially agree

Agree on analytics and bus factor — the strongest parts, and both verified.
`agentsview/internal/db/schema.sql:150-166` does carry per-message `thinking_text`,
`model`, `reasoning_effort`, `token_usage`, `context_tokens`;
`internal/config/meta_harnesses.go:32-41` really does discover T3's isolated
Antigravity ACP container via `T3CODE_HOME` / `userdata/providers/antigravity`,
which no other candidate in the panel does; and four active contributors against
ccrider's one is a genuine structural advantage.

I must dissent on three overstated points.

**1. "Coverage" is stated too strongly.** agentsview reads `transcript.jsonl`
only (`internal/parser/antigravity_brain_transcript.go:56` sets
`antigravityBrainTranscriptName = "transcript.jsonl"`), like everyone else.

**2. "Zero LLM cost" / "complete coverage" omits a CGO requirement.** Neon did
flag the CGO dependency in the trade-offs, to its credit, but did not connect it
to *this* machine, which has no C compiler (verified). Build-from-source and any
fork require a toolchain that is absent. Prebuilt `agentsview_0.50.0_windows_amd64.zip`
does exist, so install is possible — but "fork it if abandoned" is not, without
first installing MinGW or zig.

**3. The Windows evidence Neon itself cited is disqualifying at the margin, not
"verify locally".** `kenn-io/agentsview#1599` — "Windows Sync CI job hangs inside
a SQLite cgo call until the package timeout", open, **0 comments**, since
2026-09-03 — is the single most specific Windows risk named by any analyst, and it
is untriaged. `#1153` (CrowdStrike false positive on the Windows installer) is
open with 0 comments too. Both **verified**. A finding that names a Windows hang
in the sync path should not be softened to "test before adopting"; it belongs in
the decision, as a P1 adoption gate.

So: agentsview is the best *analytics* engine here, which F3 establishes. It is
not the low-friction Windows choice the recommendation implies.

## NN Critiques: Review of neon F4 (deja-vu and cass were missed; reject cass on licence)
target:: neon:F4
stance:: agree

Verified and this is Neon's best contribution, because it is the one licensing
fact that changes a decision. I read `cass/LICENSE` directly:

- `:1` — "MIT License (with OpenAI/Anthropic Rider)"
- `:12-15` — "ADDITIONAL RIDER / RESTRICTION (OpenAI / Anthropic) ... this rider controls"
- `:18-22` — defines Restricted Parties to include contractors, agents and service providers
- `:25-47` — forbids providing, disclosing, sublicensing or making the Software or any
  "Derivative Works" available "to or for" a Restricted Party, and declares a breach
  terminates all rights immediately

GitHub reports the licence as `NOASSERTION` (verified via API). This is not a
philosophical quibble: a solo maintainer cannot know whether a future collaborator,
CI provider or employer counts as an "Affiliate ... service provider", and a
termination clause that says "immediately cease all use and distribution" is exactly
the abandonment risk the developer's priority 3 excludes. Neon is right to reject.

I withdraw the implicit reasoning in my phase-1 F6 that pushed toward "search harder
for the best archive"; the licence check now precedes the feature check for any
candidate, and that reorders my own ranking.

## NN Critiques: Review of neon F5 (memsearch contradicts the goal, is misdescribed, broken on Windows)
target:: neon:F5
stance:: partially agree

Agree on the "drop memsearch" conclusion, which is unanimous. But the reasoning
contains one claim that my re-check contradicts, and the panel must not adopt it.

Neon's point 2 says memsearch's plugins "are themselves LLM-summarising capture
hooks" running `gemini-4-hydrogen-low` by default, and treats this as a
disqualifier of the *tool*. Terra's F4 independently found the summarisation is
one configurable provider among several (`docs/home/configuration.md`) and that
ONNX is optional. When two analysts disagree on a load-bearing fact, the weaker-evidenced
claim cannot carry a decision. Here Neon cites a plugin README's default and Terra
cites the configuration doc's option set; the honest reading is that **defaults
summarise, and defaults are what a solo maintainer actually runs** — which supports
rejection without asserting it is architectural.

That distinction matters because it is the *same* argument that disqualified
claude-mem. If "configurable" rescues memsearch, it retroactively rescues
claude-mem's observer, and the brief's clearest rejection collapses. My phase-1
F11 flagged exactly this inconsistency. Adopt Neon's conclusion on the ground of
hook coupling and Windows default-path failure — not on "the tool is an LLM
summariser".

## NN Critiques: Review of neon F6 (index conflated with archive while the deletion clock runs)
target:: neon:F6
stance:: agree

Verified by inspection of the lossy fields above and it is the correct
architecture finding. `cleanupPeriodDays` plus an import that discards model and
usage is irreversible by construction.

One scope correction: Neon writes that "ccrider does not delete previously
imported rows when source files vanish (`importer.go:56-57`)" and uses this as a
partial mitigation. It is not a mitigation — a retained row whose content lost
model, usage, `toolUseResult` payloads and subagent linkage is a retained *index
entry*, not a retained *document*. That strengthens F6 rather than weakening it.

## NN Critiques: Review of neon F7 (the 2.1 GB T3 store is unaddressed)
target:: neon:F7
stance:: partially agree

The gap is real and important; the scope is overstated. Verified grep counts for
`T3CODE_HOME|t3/userdata|statev2` across each clone: ccrider **0**, cass **0**,
mnemo **0**, agentsview **0** for `statev2` but **1** structured discovery of
`userdata/providers/antigravity` (`internal/config/meta_harnesses.go:32-41`).

So "none of ccrider, agentsview, deja-vu or memsearch imports `statev2.sqlite`"
is true, but "any tool that only checks `~/.gemini/antigravity*`, including
ccrider, misses every Antigravity session run through T3 Code" is what
distinguishes agentsview, and Neon's own F3 says so. F7 should be read as
"**T3-hosted Antigravity is covered only by agentsview; `statev2` orchestration
lineage is covered by nobody**", which is a narrower and more defensible claim.

## NN Critiques: Review of neon F8 (OpenCode fingerprinting, Windows liveness)
target:: neon:F8
stance:: agree

Verified in part: `ccrider/pkg/opencodesessions/parser.go:225` and the absence of
a fingerprint hook on the OpenCode source are consistent with the reported
behaviour, and `internal/core/importer/file_identity_windows.go` returning
`(0, 0, nil)` is a real Windows degradation. I did not run a sync against the
live 1.2 GB database, so the *cost* claim is inferred, not measured.

Calibration the panel needs: this is a reason to benchmark ccrider's sync
on Windows — it is **not** the reason to reject ccrider. Rejection is F1 (no
metadata), which is structural and unfixable by benchmarking. F8 is high-effort
to fix and high-impact if unfixed, but it is a performance property of an
otherwise-disqualified tool.

## NN Critiques: Review of neon F9 (MCP-only bridge adds ceremony)
target:: neon:F9
stance:: agree

Verified: no aggregation tool exists in ccrider's MCP surface, and a hard
`MaxResponseTokens` budget makes 30-day analytics through it token-hostile.
Neon's phrase "zero aggregation tools (no grouping by model, tool failure rate,
duration, project, or error signature)" survives scrutiny, and it is the
strongest formulation of the argument my phase-1 F8 and F12 circled.

This is the one place where I should have gone further in phase 1: I wrote that a
skill over MCP is "untestable"; the sharper point is that the *data model* offers
no aggregate to be extracted, so the skill would be doing analysis in prose that
SQL does exactly. Adopt F9 as stated.

## NN Critiques: Review of neon F10 (factual audit of the brief)
target:: neon:F10
stance:: agree

Verified for the ccrider and memsearch items I could check, and the ccx #36
correction matches my phase-1 F11 independently (`thevibeworks/ccx#36` answered
2026-08-25 by maintainer `lroolle`, still open). The 8-tool MCP inventory and the
closed `claude-mem` issues #3163/#3038 are consistent with what I found. No
correction; this is the most useful hygiene finding in Neon's report and should be
folded into the consolidated plan verbatim.

---

# NN Findings

## NN Findings: N1 The decisive axis is per-message metadata, and only one candidate actually has it
category:: change
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: ccrider/internal/core/db/schema.go:36, cass/src/storage/sqlite.rs:4771, agentsview/internal/db/schema.sql:158, mnemo/model.py:20
recommendation:: Rank every candidate by whether its schema stores per-message model, tokens and effort before ranking by anything else. Measured scores: agentsview yes, cass yes, ccrider no, mnemo no.
tags:: [schema, priority-5, decision]

Three analysts agreed ccrider cannot answer priority 5, and all three then failed
to score their own replacement on the same axis. Scored from source:

| Candidate | per-message model | tokens | effort | language | prebuilt win exe | licence |
|---|---|---|---|---|---|---|
| ccrider | no | no | no | Go | yes | MIT |
| cass | yes (`sqlite.rs:4779-4791`) | yes | yes (`model_tier`) | Rust | yes | NOASSERTION |
| agentsview | yes (`schema.sql:158`) | yes (`:160`) | yes (`:159`) | Go + CGO | yes (+ MSI) | MIT |
| mnemo | no (`model.py:20-26`) | no | no | Python | via pip | MIT |

The choice is therefore between **agentsview and CASS**, not between ccrider and
anything. Every other axis — archive fidelity, Antigravity breadth, licence — is
a tiebreak between those two. My phase-1 finding F6 named mnemo as the alternative;
N1 falsifies that: mnemo is the same shape as ccrider on the one axis that matters.

## NN Findings: N2 The candidate I proposed in phase 1 is the weakest of the four, including by its own priority ranking
category:: change
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: mnemo/model.py:20, mnemo/index.py:21, mnemo/sources/agy.py:10, mnemo/sources/claude.py:4
recommendation:: Withdraw mnemo-search from the panel's shortlist. It archives, but it cannot perform the analysis it was proposed to enable, it has 4 stars and 1 commit in 30 days, and it covers one Antigravity root.
tags:: [self-correction, mnemo, bus-factor]

This is written against my own phase-1 report and it is the point of the phase.

`mnemo/model.py:20-26` defines `Msg(ts, role, kind, text, raw, envelope)`; there
is no model, token, effort or thinking field, and `mnemo/index.py:21-58` builds
`files`, `file_ranges`, `meta`, `skill_events` and an FTS5 `messages` table whose
columns are `body, text, grams, source, session_id, cwd, ts, role, kind, path,
lineno, envelope`. There is no place for a model name to be stored even if a
parser extracted one. `mnemo/sources/claude.py` is a text normaliser, not a usage
extractor. So mnemo exhibits ccrider's exact F1 defect, in Python, with a raw
archive as the only differentiator.

Verified GitHub API: **4 stars, 2 forks, 1 commit in the last 30 days** (pushed
2026-12-02), 90 of 94 commits by one author. The brief's priority 3 is "recency,
a clean architecture and frequent commits more than star count" — and a repo with
four stars and one commit in a month is the weakest answer to that of any
candidate the panel considered, weaker even than ccrider (36 commits/30 days).

My phase-1 recommendation (F6) that the panel "evaluate mnemo-search" stands as a
process step; my phase-1 implicit ranking of it above ccrider does not. Archive is
necessary and insufficient.

## NN Findings: N3 No candidate preserves the 179 MB Antigravity full transcript, so the pre-adoption gate must be lifecycle capture, not indexer choice
category:: improvement
impact:: high
effort:: medium
risk:: medium
evidence:: verified
code_ref:: ccrider/pkg/antigravitysessions/parser.go:97, cass/src/connectors/antigravity.rs:35, agentsview/internal/parser/antigravity_brain_transcript.go:56, mnemo/sources/agy.py:103
recommendation:: Before any indexer is chosen, run an independent byte-level snapshot of `~/.gemini/antigravity/brain/` (and the T3 ACP stores) on a schedule, because swapping indexers will not recover what all four decline to read.
tags:: [antigravity, fidelity, archive, decision]

Terra's F1 accused ccrider of excluding `transcript_full.jsonl`. True, and
verified at `ccrider/pkg/antigravitysessions/parser.go:97-100` — but universal.
CASS accepts only `transcript.jsonl` (`cass/src/connectors/antigravity.rs:35`),
agentsview names only `transcript.jsonl`
(`agentsview/internal/parser/antigravity_brain_transcript.go:56`), and mnemo does
not reference it at all (0 hits). Four independent projects converged on skipping
it, so the omission is not a bug to be fixed by choosing better; it is a property
of the ecosystem's indexers.

For this machine that omission is the largest single fidelity hole: the brief
measured 503 conversations and 179 MB of `transcript_full.jsonl`, and the compact
file is what everyone reads. Any architecture whose fidelity depends on the
indexer inherits a 179 MB blind spot. The fix is Terra's F7 done outside the
indexer: hash each source store, copy bytes, record parser version, and let the
index be disposable. That is the one architectural conclusion all three of us
support from different evidence.

## NN Findings: N4 "No compiler on this machine" splits the two survivors, and it favours agentsview only for install, not for maintenance
category:: improvement
impact:: medium
effort:: low
risk:: low
evidence:: verified
code_ref:: agentsview/docs/agents/build.md:86, cass/Cargo.toml:181, cass/install.ps1:12
recommendation:: Make "can this be built, patched and forked on Windows 11 with the toolchain already installed" an explicit adoption criterion, and record which of the two survivors passes it.
tags:: [windows, portability, cgo, rust]

Both survivors ship prebuilt Windows artifacts, so install is not the blocker:
the GitHub API lists `agentsview_0.50.0_windows_amd64.zip` and
`AgentsView-0.50.0-windows-amd64.msi`, and `cass-windows-amd64.zip` plus a
checksum and `install.ps1` in `v0.12.0`. But the harness-changes-format scenario
the brief asks about is a *patching* scenario, and there the two diverge sharply
on this exact machine, which has `go1.26.4` and `Python 3.12` but no `rustc`,
`cargo`, `gcc`, `clang` or `zig` (verified).

agentsview cannot even be built without a C toolchain — `docs/agents/build.md:86`
says so plainly — so adopting it means installing MinGW or zig before the first
patch. CASS cannot be built at all without Rust, and additionally pulls
`franken-agent-detection` from a pinned git revision with 20 features
(`cass/Cargo.toml:181`), so reproducing its build needs network access to a
non-crates.io source.

The counterweight is real: agentsview is Go, and Go builds natively here, so its
maintenance story is "install one DLL toolchain once", while CASS's is "install
Rust, then chase a git-pinned dependency graph". Neither is free; agentsview is
clearly cheaper.

## NN Findings: N5 The panel's Windows evidence is asymmetric: ccrider's Windows CI was read carefully, and nobody applied the same test to the survivors' Windows CI
category:: improvement
impact:: medium
effort:: low
risk:: low
evidence:: verified
code_ref:: agentsview/.github/workflows/ci.yml:373, agentsview/.github/workflows/ci.yml:350
recommendation:: Add a single Windows-CI rubric to the decision — does the job execute that tool's real import/sync path on windows-latest, or only compile? — and score ccrider, CASS and agentsview identically.
tags:: [windows, ci, method]

My phase-1 F5 argued ccrider's `test-windows-sync` job runs package tests and a
build but never executes the heavy Antigravity/Claude importers on Windows. That
criticism is correct, and it is also the *least* discriminating finding I
produced: nobody ran the same test against the alternatives. Partial evidence
now: agentsview's Windows job does at least set up MinGW
(`.github/workflows/ci.yml:373`) and Windows Go paths (`:350`), so it executes
more than a cross-compile — but its own issue #1599 reports the Windows sync job
**hanging inside a SQLite cgo call** and is open with 0 comments since
2026-09-03 (verified). CASS's Windows signal is a `cass-windows-amd64.zip` and a
`fleet_platform_compat.rs` test file; I did not open either, so its Windows
execution coverage is **unverified**.

The method point for the consolidated plan: "runs Windows CI" meant three
different things in this review and was never operationalised, so it decided
nothing. It must be one rubric or it should be removed from the decision.

## NN Findings: N6 The archive-by-default pattern now appears in three unrelated projects, which is the real answer to priority 4 and the one thing to standardise on
category:: improvement
impact:: high
effort:: low
risk:: low
evidence:: verified
code_ref:: cass/src/raw_mirror/store.rs:671, agentsview/docs/internal/local-session-archive.md:36, mnemo/archive.py:4
recommendation:: Adopt the convergent contract — copy source bytes, index as a disposable projection, keep an inventory with source/parser/checksum — and let the indexer be swappable.
tags:: [archive, architecture, convergence, decision]

Three projects arrived at the same design independently, and that is stronger
evidence than any single README claim. CASS's mirror exists so it can keep "the
only copy of a session whose provider has since deleted it (#522)"
(`cass/src/raw_mirror/store.rs:671`); mnemo archives on by default so "a session
stays searchable and readable after Claude Code's 30-day cleanup" (`mnemo/archive.py:4-10`);
agentsview documents an immutable captured package that can "extract the original
files ... explicitly reparse supported sources without access to the retired
computer" (`agentsview/docs/internal/local-session-archive.md:36`).

This reframes two earlier conclusions. The developer's goal is "a faithful archive
plus a distilled layer" — and an indexer is the wrong place for that fidelity to
live, because all four declare, by their behaviour, that the compact form is what
they parse. Under an archive-first contract the choice of indexer drops in
priority, the single-maintainer risk in my phase-1 F10 is contained, and the
"migration cost if a harness changes format" question becomes "reparse the
archive", which is hours, not a data loss. That is the decision I would now put at
P1, ahead of any candidate pick.

Final ranking I would defend to the panel: **agentsview first** (only one with
per-message analytics *and* T3 discovery *and* MIT, at the cost of CGO); **CASS
second** (best analytics breadth and a raw mirror, disqualified as a foundation by
the rider and by Rust-absent); **mnemo and ccrider tied last**, both lacking the
metadata that priority 5 requires, mnemo marginally ahead only because it archives.

---
temp/analysis/session-memory-artifact/cross-critique-deepseek.md — model: DeepSeek V4.1 Flash 1017 — HEAD: 8e33a48026448a3c948942ad63f1a12eeddc6406
