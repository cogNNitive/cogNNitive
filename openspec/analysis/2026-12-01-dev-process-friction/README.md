# Development process friction: multi-model review

Date: 2026-12-01. This folder archives, unedited, a three-phase review of the development and
release process, by two independent models plus a consolidation by a third. It supports the
backlog entries whose ids start with `dev-process-friction-`.

Scope: `.agents/skills/nn-dev-development/SKILL.md`, `.github/workflows/ci.yml`,
`scripts/regen-writeback.js`, and `diagnosis.md` (an input diagnosis built from an audit of
~59 T3 Code threads, 2026-11-29..12-01, plus GitHub API measurements).

## Provenance

- **Analyzed code:** session worktree `cogNNitive-mm-dev-friction` at `a1a930bf`. Later commits
  may shift line numbers: re-locate a line before acting on it.
- **Analysts (phase 1) and critics (phase 2):**

| Key | Provider | Model | Setting |
|---|---|---|---|
| `terra` | Codex | `gpt-6.1-terra` | `reasoningEffort: high` |
| `neon` | Antigravity | `gemini-4-neon` | `thought_level: high` |

- **Orchestrator and consolidator (phase 3):** `claude-opus-5-5`. It verified every disputed
  claim in code before deciding.
- **Roster change:** `gpt-6.2-sol` was proposed and removed by the maintainer before launch.
- **Cost:** estimate ~$0.32 plus `gemini-4-neon` (unknown price); real spend not measured.

## Files

- `diagnosis.md`: the input (measured facts, observed friction, six candidate improvements).
- `independent-analysis-<key>.md`, `cross-critique-<key>.md`: model output, verbatim.
- `consolidated-plan-and-verdict.md`: decisions D1-D9, deferred items and their triggers.
- `review-panel_spec_NN.md`, `orchestrator-prompt.md`: the format contract and the brief.

## Deviations

- Analysts ran as `delegate_task` children with isolation `shared` (parent cwd = primary
  checkout) and wrote by absolute path into the session worktree; integrity checks after both
  phases showed no change outside the review folder.
