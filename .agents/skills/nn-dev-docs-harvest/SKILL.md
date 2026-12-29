---
name: nn-dev-docs-harvest
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers. Turns scattered session rationale into verified public documentation — harvests recent session transcripts, PRs, commits, and issues, extracts the WHY behind product decisions, verifies every claim against current code (parser, validator, MCP, console, spec), then writes and registers pages under docs/documentation/ in the Docsify suite. Read-only harvest before any write; user-facing why/how content only; every published claim verified; generated artifacts never hand-edited. Trigger: harvest docs, session rationale to docs, document decisions, why/how documentation, write docs from sessions, turn sessions into documentation.
---

# nn-dev-docs-harvest Skill (Session Rationale to Verified Docs)

## Overview

`nn-dev-docs-harvest` is an internal maintenance skill for maintainers of `cogNNitive`.
It closes the gap between what sessions decide and what the product documents: it
harvests recent session transcripts, PRs, commits, and issues, extracts the **WHY**
behind product decisions, **verifies each claim against the current code**, and
writes/registers public pages under `docs/documentation/`.

The recurring failure it fixes: rationale lives in session transcripts, PR threads, and
commits (why the validator infers a version, why consoles boot offline, why a field is
optional) while the published docs only describe surface behavior. Re-deriving that
rationale later is expensive; publishing an unverified guess as fact is worse. This skill
makes the pipeline **harvest → extract → verify → publish** repeatable.

This skill is maintainer-only. It is **not** distributed: it is not under
`actioNN/skills/` and is not registered in `manifest/source.yaml`. It is a sibling of
`nn-dev-development`.

Scope: all operations limited to the cogNNitive repository root (`cogNNitive`).

---

## Greeting Protocol (MANDATORY)

When this skill is loaded or activated, the agent MUST print as its very first line:

```
🔧 You're using skill: nn-dev-docs-harvest (📚)
```

Session-scoped: once per conversation.

---

## Inputs (fill before starting)

| Input | Default | Meaning |
|-------|---------|---------|
| `window_days` | `14` | How far back the harvest looks (PRs, commits, issues, session transcripts). |
| `sources` | `git+gh` | Primary sources to scan (`git log`, merged PRs, closed/open issues, and any session transcript paths supplied by the maintainer). |
| `doc_root` | `docs/documentation/` | Where public pages live and are registered. |
| `focus` | *(optional)* | Subsystem/topic to prioritize, e.g. `validator`, `offline consoles`. |

State the resolved values in one line before harvesting.

---

## 0. Preconditions

1. Load and obey `nn-dev-development` **before any write**: isolate work in a dedicated
   session worktree cut from `origin/main` and run its collision check (`nn-session status`
   and `pr-overlap.mjs`).
2. Harvest is **read-only first** — Sections 1–3 mutate nothing on disk.
3. Confirm the tree state so new pages are attributable: `git status -sb`.

---

## 1. Harvest (read-only)

1. Scan merged PRs and recent commits over `window_days` (`git log --since="<window_days> days ago" --oneline`, `gh pr list --state merged --limit 50 --json number,title,body,mergedAt`).
2. Inspect relevant GitHub Issues / decision records (`openspec/decisions/`, `git log -- openspec/changes/`) and any local session transcript or session-viewer exports supplied by the maintainer, focusing on `focus` and product surfaces (validator, MCP tools, offline consoles, blueprints).
3. Read the full source (PR body/comments, commit message, issue thread, or transcript excerpt) before extracting a claim — never rely on titles alone.
4. Record a raw candidate list: `{ claim, source_ref }` (PR `#n`, commit SHA, issue `#n`, or transcript path). Do not filter yet.

Completion criterion: every merged PR and supplied session source in the window reviewed,
and every candidate triaged (kept or dismissed).

---

## 2. Extract — EDITORIAL CRITERIA (the core rule)

Include a candidate **only** when it answers, for an iNNfo **USER**:

- **"Why the app works this way"** — design rationale, tradeoffs, constraints that
  shaped a decision; or
- **"How X works"** — behavior, semantics, integration, edge cases of a feature.

Exclude internal process and release mechanics — branches, tags, CI, manifests, version
bumps, concurrency incidents, refactor bookkeeping. Those are maintainer history, not
user documentation.

For each surviving candidate, record the full triple:

| claim (one sentence) | source reference | target doc page (slug) |
|----------------------|------------------|------------------------|
| | | |

Completion criterion: every candidate either has a triple or is explicitly excluded, and
each target page is an existing page or a justified new slug.

---

## 3. Verify against current code (MANDATORY)

Never publish an unverified claim. For **every** claim, locate the authoritative source
and confirm the claim still holds today:

| Claim about | Authoritative source |
|-------------|----------------------|
| Parsing / semantics | `iNNfo/packages/nn-core/src/` |
| Validation rules | validator in `nn-core` |
| MCP behavior / tools | `iNNfo/packages/nn-mcp/src/server.ts` + tool handlers |
| Format / templates | `iNNfo/specs/` (Level 1 spec, Level 2 templates) |
| Console / runtime | console generator + runtime sources |

- Discard or flag stale claims — memory can outlive the code.
- Watch three traps: (a) behavior that exists only **uncommitted** in the working tree,
  (b) claims true only for **some** templates/versions, (c) "source of truth" claims
  contradicted by duplicated code elsewhere.
- If a claim cannot be verified, drop it or escalate it as a question to the maintainer —
  do not soften it into vague prose.

Completion criterion: every published claim cites a file (and symbol/line) that proves
it; every unverifiable claim removed or escalated.

---

## 4. Write + register in the Docsify suite

1. Create or edit the page at `<doc_root><slug>.md`.
2. Register a page block in `docs/documentation/documentation_NN.md` inside the
   correct `## NN Section:` (e.g. `Components`, `Architecture`, `Guides`,
   `Runtime & Internals`):

```
## NN Page: <Title>
title:: <Title>
source:: <slug>.md
route:: <slug>
order:: <N>
parent:: [[<Section>]]
description:: <one line>
```

3. Regenerate the suite — never hand-edit generated files. The docs-only command is:

```powershell
node scripts/generate/generate-docsify-suite.mjs docs/documentation/documentation_NN.md
```

   Sidebar-only refresh (the model path is required):
   `node scripts/generate/generate-docsify-suite.mjs docs/documentation/documentation_NN.md --sidebar-only`.
   `npm run build:docs` also regenerates the suite, but it is a **heavier full build**: it
   first builds nn-core / nn-mcp and restages the CDN bundle and
   template catalog before running the generator. Use it only when those artifacts need
   rebuilding.
4. **Verify link integrity**:
   Run `npm run check:docs-links` to guarantee all internal markdown links resolve to existing files.
5. **NEVER hand-edit** `_sidebar.md`, `_navbar.md`, `llms.txt`, `ai-index.yaml` — they are
   generated by the script.
6. Re-check `git status -sb`: only the intended page(s) plus `documentation_NN.md` should
   be authored; regenerated suite files may change as a build side effect.

Completion criterion: the generator exits 0, `npm run check:docs-links` passes with 0 broken links, and the new page resolves in the generated sidebar/index.

---

## 5. Close-out

1. Open the PR to `main` (`nn-dev-development` §4) summarizing which claims were harvested,
   verified, and published; CI checks the docs build and generated drift, and merging
   releases.

---

## Core Rules

1. **Read-only harvest before any write** — Sections 1–3 mutate nothing.
2. **Only user-facing why/how content** — no process, release, or git mechanics.
3. **Every published claim verified** — cite the file/symbol that proves it; drop what you
   cannot verify.
4. **Generated artifacts are never hand-edited** — regenerate via
   `node scripts/generate/generate-docsify-suite.mjs docs/documentation/documentation_NN.md`.
5. **Scratch under `temp/`** — throwaway notes/fixtures live in the gitignored repo-root
   `temp/`, never beside source.
6. **Monorepo scope** — cogNNitive repository root only.
