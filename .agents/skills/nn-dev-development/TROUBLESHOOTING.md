# nn-dev-development — troubleshooting and recovery

Incident history, measurements and recovery playbooks. The skill itself is the operating
rules; this file is what to read when one of them misfires, and the evidence behind each
rule. Nothing here is a precondition for normal work.

## What actually collided (measured 2026-11-19/20, keep this before changing the rules)

Thirty PRs landed in 34 hours, +22.5k/-9.9k authored lines, up to **five open at once**.
89 files were touched by two or more of them, and the eight most shared were *all*
generated or metadata: `catalog.json` in 17 PRs, the mcp bundle and the console export in
15, `package.json` 14/14/13. Only a handful of hand-written files were shared —
`canonical-registry.ts` (6), `procedure-runner.test.ts`, `nn-runtime.js`,
`render-procedure-stepper.js` (5 each).

The conclusion is not "agents were careless". **Nobody collided on a decision; they
collided on build output.** A per-PR version bump drags three `package.json` files and the
lock into every branch, and the pre-commit hook stages the regenerated artifacts into every
diff, so any two live branches overlap by construction. The rules in the skill follow from
that:

- a collision is only a coordination problem when the file is hand-written;
- everything else is regenerated after the rebase, never negotiated;
- what was *invisible* is now printed by `status` and `pr-overlap`.

`openspec/claims/` was the previous answer: a file an agent had to remember to write before
its first edit, checked by nothing. It got 2 adoptions in 30 PRs and was deleted on
2026-11-21 with `claim-audit`, `claim-check` and the CI job that watched them.

## Two worktrees, one file

Observed 2026-11-29, twice inside twenty minutes: two worktrees held the same `SKILL.md` —
one dirty with no PR, one merged four minutes earlier — and both `pr-overlap` runs produced
a false clean. The second reached an open PR before the collision surfaced.

`pr-overlap` compares against **open** PRs only. A worktree with no commits yet, and a PR
that merged this morning, are both invisible to it, while `no other open PR: nothing can
collide` reads like a verdict on everything. Treat `exit 0` as "nothing **published and
still open** collides", never as "nothing collides". `nn-session status` is the only one of
the two that sees a neighbour with no PR.

## The write-back pull request that could never land

A pull request opened with `GITHUB_TOKEN` is authored by `app/github-actions`. GitHub holds
that author's `pull_request` run for approval: all five required checks were absent,
`gh pr merge` answered `5 of 5 required status checks are expected`, and dispatching did not
help — a `workflow_dispatch` run's check runs are not counted as the PR's checks (measured
on #878, where the dispatch completed `success` and the PR stayed `BLOCKED`). The lane now
opens it with `REGEN_PR_TOKEN`, so a fresh write-back gets a real `pull_request` run.

A pull request left over from the old contract is **closed once**: do not push an empty
commit to force checks on it, and do not merge it — the next regeneration opens a new one
under the maintainer identity.

## A red `main`: who repairs it

A red `main` is fixed forward. A failure that also reproduces on the previous `main` is
pre-existing: file an issue, do not fix it as a rider.

**Read the run's `verify:failure-class` before deciding who repairs it.** The `regen` lane
is admitted for two classes, `derived-artifact-drift` and `must-commit-artifact-stale`
(`ci.yml`), so drift of either kind is repaired by the `chore/regen` PR. Any other class
(`other`) leaves the lane skipped and `main` red until a one-file PR regenerates the
artifact **with its generator**, never by hand.

Measured 2026-11-30 on #1141: #1117 changed `scripts/lib/blueprint-channels.js` and did not
rebuild its vendored mirror `skills/nn-preflight/scripts/lib/blueprint-channels.generated.cjs`;
`build-preflight-primitives --check` failed with class `other`, and the repair was manual.
Before you push a change under `scripts/lib/`, grep its filename under
`skills/*/scripts/lib/*.generated.cjs` and run the matching `scripts/build-*.mjs`.
(That mirror is also missing from the `preflight-primitives` outputs in
`artifact-lanes.js`: an unclassified output is how a stale one goes unnoticed.)

## A stale must-commit artifact

`scripts/lib/stale-must-commit.js` names the path when a must-commit artifact does not
reproduce from its source. Fix it with `node scripts/regen.js --must-commit` and commit only
the paths it lists: the command runs the full pass and restores every lane-owned output, so
the rest of your tree comes back untouched. `npm run regen && commit` would instead dirty
the lane-owned artifacts you must not commit.

## Chained pull requests

The repo has `deleteBranchOnMerge: true`, so merging a PR deletes its head branch. If
another open PR had that branch as its **base**, GitHub does not retarget the child: it
**closes** it, and a closed PR cannot be reopened or have its base changed while its base
ref is missing. Before merging the parent run `gh pr edit <child> --base main`. If it
closed anyway: recreate the base ref at its merged tip
(`git push origin <tip-sha>:refs/heads/<base>`), `gh pr reopen <child>`, then
`gh pr edit <child> --base main`.

## Green must also mean *yours*

`git diff origin/main --stat` lists only files the PR declares. A branch that also rewrote a
test to match its own rewritten behaviour is green against a contract `main` does not have —
the test passes and measures nothing. Read the comparison from the remote
(`git show origin/main:<path>`), never from the checkout: a session worktree carries the
branch's own rewrite and reads as if it were `main`. Measured 2026-11-28: three rounds of
diagnosis on one renderer, wrong every time the evidence came from the working tree instead
of `origin/main`.

## PowerShell redirection

PowerShell `>` writes UTF-16. For a byte-exact patch:
`cmd /c "git diff -- <path> > out.patch"`, and to revert one file:
`cmd /c "git show HEAD:<path> > <path>"`.
