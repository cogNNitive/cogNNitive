# Orchestrator brief (filled) - dev-process-friction

Orchestrator and consolidator: claude-opus-5-5 (this T3 thread b1ec5e44). Worktree:
D:\Users\lucas\Documents\GitHub\cogNNitive-mm-dev-friction (branch session/mm-dev-friction).
Baseline SHA: a1a930bf77a900c8744b1557b894e6ba9adf0577. BASELINE `git status --porcelain`: empty.

Target (about 1,690 lines):
- .agents/skills/nn-dev-development/SKILL.md (622)
- .github/workflows/ci.yml (676)
- scripts/regen-writeback.js (271)
- temp/analysis/dev-process-friction/diagnosis.md (input diagnosis with measured facts)

Goal: concrete changes to the development/release process that make a few-line fix fast for a
solo maintainer driving parallel AI agents, accepting less defensiveness where worth it.

Confirmed roster (2026-12-01; maintainer removed gpt-6.2-sol):
| Key | Provider | Model | Setting | Estimate |
|---|---|---|---|---|
| terra | Codex (OpenAI) | gpt-6.1-terra | reasoningEffort high | ~$0.16 |
| neon | Antigravity (Google) | gemini-4-neon | thought_level high | unknown price |
| consolidator | Claude (Anthropic) | claude-opus-5-5 | this thread | ~$0.16 |
Estimate total ~$0.32 + Neon (orientative, rates verified 2026-11-15, not a quote). Real spend: not measured.
