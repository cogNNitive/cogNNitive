---
name: nn-dev-modernize
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers. Brings an old PR or branch up to date and first decides whether it should still exist - MODERNIZE, REWORK or CLOSE - because a clean update does not prove the change still belongs. Never merges, never closes on its own. Trigger: modernize, stale PR, old branch, update this PR, rebase an old PR, is this PR still needed.
---

# nn-dev-modernize

Derived from [tstack](https://github.com/t3dotgg/tstack) `modernize` (MIT).

Modernize the idea, not just the branch. A PR that merges cleanly can still restore a
removed behaviour or add a second way to do one thing. Decide first, push second.

## Greeting (once per conversation)

```
🔄 You're using skill: nn-dev-modernize
```

## Guardrails

- **Your own worktree only** (`nn-dev-development` §1). If the PR branch is checked out in
  a worktree another thread owns, do not touch it: read the four liveness signals in
  `nn-dev-development` §7 and hand the question to the orchestrator.
- **Never merge, close, retarget or comment unasked.** Merge authority is
  `nn-dev-orchestrator`'s (`nn-dev-integration`); closing is the maintainer's or the
  orchestrator's call. This skill only authorises updating the PR branch.
- **One sync rule.** Update by merging `origin/main` into the PR branch
  (`allow_update_branch: false`, merge commits only, no force push). Rebase only when the
  orchestrator ruled this PR the loser of an intent conflict (`nn-dev-orchestrator` §2.2)
  or the maintainer asked; then push with `--force-with-lease=<branch>:<pre-update 40-char SHA>`.
- Never use the git commands AGENTS.md lists as blocked (`reset --hard`, `stash`,
  `checkout .`); `git reset --soft` and `git worktree add --detach` cover the same needs.

## Steps

1. `git fetch origin`; record the **pre-update head SHA** (full 40 characters).
2. Read the PR goal, its reviews, and the full diff against `git merge-base origin/main <head>`.
3. Read what landed on `main` since that merge-base (`git log <base>..origin/main -- <touched paths>`)
   and which open PRs touch the same files (`node scripts/pr/pr-overlap.mjs`). Ask:
   - Was the problem already solved or replaced?
   - Did an API, schema or ownership boundary change under this diff?
   - Was the touched code deleted, moved or deliberately simplified?
   - Would landing this leave two ways to do the same thing?
4. **Choose the disposition before any push.**

| Disposition | When | Then |
|---|---|---|
| `MODERNIZE` | Goal and shape still fit | Merge `origin/main`, compare with `git range-diff`, regenerate with `node scripts/regen.js --must-commit` (never hand-resolve a conflicted bundle), run the focused checks, push |
| `REWORK` | Goal holds, the design no longer fits | Describe the smallest credible rewrite and stop; rewrite only if asked |
| `CLOSE` | Superseded or obsolete | Cite the evidence (commit, PR, `file:line`) and stop; closing needs permission |

## Report

Lead with the disposition and the reason, then:

- the PR link and the pre-update head SHA;
- the changes on `main` that mattered, and any conceptual conflict a clean merge hid;
- what was pushed (new head SHA) and which checks ran;
- the decision still open and anything left unverified.
