# nn-dev-development — troubleshooting and recovery

Incident history, measurements and recovery playbooks. `SKILL.md` is the operating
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
lock into every branch, and the pre-commit hook used to stage the regenerated artifacts
into every diff, so any two live branches overlapped by construction. The rules in the
skill follow from that:

- a collision is only a coordination problem when the file is hand-written;
- everything else is regenerated after the rebase, never negotiated;
- what was *invisible* is now printed by `status` and `pr-overlap`.

`openspec/claims/` was the previous answer: a file an agent had to remember to write before
its first edit, checked by nothing. It got 2 adoptions in 30 PRs and was deleted on
2026-11-21 with `claim-audit`, `claim-check` and the CI job that watched them.

## Primary checkout writes & cwd resets

- **Shared checkouts break live readers (2026-11-16):** five console threads read `main`
  while that tree was checked out on `fix/conntent-avatar-narration` and being rebased
  under them. One writer per worktree.
- **Unprotected build in primary (2026-11-29):** a build ran in the primary and emptied
  `iNNfo/packages/nn-core` and `iNNfo/packages/nn-mcp` while sessions were live (`687
  dirty`). Tracked content is recoverable via `git checkout -- <path>`, but the checkout
  is unusable until repaired. `scripts/verify.js` and `scripts/regen.js` now call
  `scripts/check/guard-primary-checkout.mjs` before mutating the tree; give any new mutating
  script the same guard.
- **Shell cwd resets leak writes into primary (2026-12-04):** sessions that ran
  `Set-Location <worktree>` and then edited by relative path wrote into the primary
  checkout instead (`content.ts`, `imported-issues.md`). "Nothing to commit" in the
  worktree after an edit is the symptom, never success. Under T3 Code, use
  `t3_worktree_handoff` / **New worktree**; otherwise pass literal absolute paths to every
  read/write and confirm with `git -C <worktree> diff --stat`.
- **OpenCode enforcement:** `.opencode/plugins/primary-readonly` enforces `edit: deny` and
  destructive shell rules using `scripts/lib/primary-checkout-policy.mjs` when sitting in
  the canonical checkout (`COGNNITIVE_PRIMARY_READONLY=off` is the escape hatch for
  deliberate recovery). OpenCode does not read `.claude/settings.json` or
  `.agents/hooks.json`.

## Missing dependencies, junctions, `tsc` and unbuilt `dist/`

- **Hand-repointed `node_modules` junctions (2026-11-22):** `rmdir` + `New-Item` inside a
  worktree repointed the shared `@cognnitive` scope so five checkouts silently tested one
  worktree's `nn-core`. Always use `node scripts/nn-session.mjs hydrate` (for a fresh
  worktree) or `relink` (to repair links).
- **Junctions break `tsup` during bundle regen (2026-11-25, #875):** a whole-directory
  junction to primary `node_modules` caused `tsup --config tsup.dist.config.ts` to fail
  with socket errors and misleading pre-push errors (`typecheck failed`, `generated docs
  facts are stale`). Fix: remove the junction, run `npm ci` in the worktree (its `prepare`
  re-points `core.hooksPath`), then rerun the generator.
- **Unbuilt `dist/` reads like a broken branch (2026-11-28):** `dist/` is gitignored; an
  unbuilt worktree reports `No matching export in dist/index.js` or `nn-mcp build artifact
  not found`. Run `npm run build` in `nn-core` and `nn-mcp` (or `nn-session hydrate
  --build`) before trusting a red `verify`.
- **Missing `tsc` reads like a clean typecheck (2026-11-30, #1104):** `npx --no-install
  tsc` printing `"this is not the tsc command you are looking for"` or `'tsc' is not
  recognized` means the check did not run — five TypeScript/JSDoc errors reached CI
  because it was read as clean. Repair with `hydrate` / `npm ci` (or install `typescript`
  + `@types/node` in a scratch dir outside the repo).
- **Primary `node_modules` out of sync (2026-12-04/05):** when the primary's own install
  misses a lockfile package (e.g., `@asamuzakjp/css-color`), hydrated worktrees inherit
  that gap and fail jsdom/console tests locally. Repair with a clean `npm ci` in the
  primary while no other session is actively running tests.

## Two worktrees, one file

Observed 2026-11-29, twice inside twenty minutes: two worktrees held the same `SKILL.md` —
one dirty with no PR, one merged four minutes earlier — and both `pr-overlap` runs produced
a false clean. The second reached an open PR before the collision surfaced.

`pr-overlap` compares against **open** PRs only. A worktree with no commits yet, and a PR
that merged this morning, are both invisible to it, while `no other open PR: nothing can
collide` reads like a verdict on everything. Treat `exit 0` as "nothing **published and
still open** collides", never as "nothing collides". `nn-session status` is the only one of
the two that sees a neighbour with no PR.

## Conflicting PR gets no CI & ignored pushes

- **A conflicting PR gets no `pull_request` CI run (2026-11-23, #818):** GitHub cannot
  build the test merge commit, so pushes produce zero runs (nothing red), which looks like
  a GitHub outage. Check `mergeable_state: dirty` and
  `gh api repos/<o>/<r>/git/ref/pull/<n>/merge`. Fix: merge `origin/main` into the branch
  and rebuild gated artifacts with the generators (never hand-resolve a bundle). Until the
  merge is buildable, `gh workflow run "CI & Verify" --ref <branch>` is the only way to
  test the head.
- **A PR whose push GitHub did not process is recreated, not repaired (2026-11-25, #873):**
  the remote branch moved while the PR stayed stuck on an old unreachable head SHA,
  `mergeable` stayed `unknown`, and `gh pr reopen` failed. Save the body
  (`gh pr view <n> --json body -q .body` via node/UTF-8 to `temp/pr.md`), open a fresh PR
  from the same branch (`gh pr create --base main --head <branch> --title <same>
  --body-file temp/pr.md`), and leave the old PR closed. A PR whose commits land via
  another branch marks itself merged automatically (#874 via #876).
- **Superseded PRs (2026-11-28, #966):** close or convert to Draft immediately so they
  never sit `OPEN + CLEAN`.

## The write-back pull request that could never land

A pull request opened with `GITHUB_TOKEN` is authored by `app/github-actions`. GitHub holds
that author's `pull_request` run for approval: all five required checks were absent,
`gh pr merge` answered `5 of 5 required status checks are expected`, and dispatching did not
help — a `workflow_dispatch` run's check runs are not counted as the PR's checks (measured
on #878, where the dispatch completed `success` and the PR stayed `BLOCKED`). The lane now
opens it with `REGEN_PR_TOKEN` and fails fast if authored by a bot or if the secret is
missing, so a fresh write-back gets a real `pull_request` run.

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
`skills/*/scripts/lib/*.generated.cjs` and run the matching `scripts/build/build-*.mjs`.

## A stale must-commit artifact

`scripts/lib/stale-must-commit.js` names the path when a must-commit artifact does not
reproduce from its source. Fix it with `node scripts/regen.js --must-commit` and commit only
the paths it lists: the command runs the full pass and restores every lane-owned output, so
the rest of your tree comes back untouched. `npm run regen && commit` would instead dirty
the lane-owned artifacts you must not commit.

Three must-commit outputs also have their own tests:
- `nn-console.bundle.js` (`scripts/lib/console-bundle.test.js`, `npm run build:console`);
- `test/fixtures/testlab/domaiNN_console.html` (`test/console-export.test.mjs`,
  `node scripts/export-console.mjs test/fixtures/testlab --domain --no-open`);
- `skills/nn-skills-lifecycle/scripts/skills-manager.js`
  (`scripts/build/build-skills-manager-bundle.test.mjs`, `node scripts/build/build-skills-manager-bundle.mjs`).

A fixture that differs only in `generated` / `citationsResolvedAt` timestamps (measured
2026-11-28, 4-byte diff) needs no commit if `node --test test/console-export.test.mjs
test/testlab-coverage.test.mjs` passes.

## Release edge cases

- **Orphan tags:** `auto-tag` invokes `release.yml` sequentially and stops at the first
  failure (`blueprints-v0.83.2`, `skills-v4.2.1`, `nn-mcp-v0.49.2` were pushed tags never
  published). Always check `release (<tag>)` jobs on `CI & Verify`. A leg assembles its
  manifest before pushing anything; a leg that fails after pushing its mirror tag resumes
  on re-run and publishes only the manifest. Never delete or move a published tag. Note
  that re-dispatching an older tag checks out that tag's code, not `main`'s fixes.
- **Scoped `!` rule (2026-11-28):** `skills-v5.0.0` was minted before `!` became scoped
  to the commit's scope (`refactor(nn-mcp)!:` no longer escalates `skills/`).
- **Bookkeeping loops & `catalog.json`:** `catalog.json` is stamped at publish time
  (`run-release.js` / `stampBlueprintCatalog`) and excluded from `blueprints` change
  detection (`release-keys.js`) so restamping cannot trigger an infinite release loop.
  `plan-auto-tags` drops `WRITE_BACK_SUBJECT` commits and version mirrors; under
  `countsBuiltArtifacts` (`skills`), a feature commit carrying a rebuilt
  `skills-manager.js` or `*.generated.cjs` is what triggers the skills release (#1222,
  #1227, #1228).
- **Batching arithmetic (2026-11-19/20):** landing 28 small PRs invalidated open branches
  quadratically (378 colliding pairs vs. 10 pairs across 5 fuller PRs) without needing a
  merge queue (~3.5 min serialized gate per PR).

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

Tests that pin exact `argv` or host env pass locally and fail in CI (measured 2026-11-30 on
#1103).

## Bulk worktree removal & sweep safety

- **"Nothing committed yet" reads as merged (2026-11-16):** `session/episode-layout` sat
  at `main`'s tip with 12 uncommitted edits while running `verify.js --fast`; `merge-base
  --is-ancestor` classified it as merged. `stop` and `sweep` now inspect the branch reflog
  and refuse any branch with no `commit` entry unless `--force` is passed.
- **Unscoped bulk cleanup (2026-11-30):** a thread run from primary looped over
  `git worktree list` removing entries (65 → 49 registered) until interrupted; 13 became
  orphan directories on Windows where `node_modules` could not be deleted. Deregistration
  keeps content on disk — stop, change nothing, report. Only the orchestrator sweeps with
  an explicit inventory after batches.

## PowerShell redirection & encoding

- PowerShell `>`, `Set-Content`, and `Out-File` write UTF-16 or UTF-8 BOM, silently
  breaking JSON, patches, Markdown frontmatter, and Unicode test assertions (measured
  2026-12-03/04 in two sessions). Use native edit tools, `node -e` (UTF-8 no BOM), or
  `cmd /c "git diff -- <path> > out.patch"` / `cmd /c "git show HEAD:<path> > <path>"`.
- PowerShell parses bare `stash@{0}` as a hashtable literal — always quote `"stash@{0}"`
  and drop stashes from highest index down.
- PowerShell marks `git push` red/exit 1 because git writes `remote:` lines to stderr —
  check `git ls-remote origin <branch>` before assuming failure.
