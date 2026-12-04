---
name: nn-dev-development
version: "3.4.0"
description: Internal developer skill for cogNNitive maintainers. The whole development and release process for a single maintainer driving several AI agents - session worktrees cut from main, collision checks against open PRs and live dirty worktrees, the light/heavy lane, PRs to main, and release by merging (CI tags and publishes). Trigger: any development session, session start, branch decision, worktree, parallel sessions, release, version bump, UI feedback loop.
---

# nn-dev-development

One maintainer, several AI agents, no external users yet. The process exists to stop
agents from overwriting each other and to keep `main` releasable. Anything that does
not serve those two goals is friction: do not add it back.

## The light-lane path

Eight steps, in order. Everything else in this file is detail for the step that needs it;
`TROUBLESHOOTING.md` holds the incidents and recovery playbooks.

1. **Work in the thread's worktree, never the primary checkout.** One writer per worktree.
   Before the first write, compare Git's absolute worktree path and branch with the
   harness thread's workspace (§1). Hydrate a fresh one with
   `node scripts/nn-session.mjs hydrate` (§1).
2. **Check the brief against `main` before writing a line.** `git log origin/main --oneline -20`
   and `git grep` the symbol or message the brief changes. Work assigned from a stale tracker
   row may already be merged; if it is, report the commit that landed it and close — never open
   a tracker-only PR to record the discovery.
3. **Classify the lane (§2).** Heavy — public contract, stored-data migration, security, a
   major bump — adds one delta spec. Everything else is light and adds nothing.
4. **Ask who else is on these files** (§1a): `node scripts/nn-session.mjs status`, then
   `node scripts/pr-overlap.mjs`. A `BLOCKING` line means wait or join that branch.
5. **Write, test-first where a runnable test exists.** Observe the test fail, then pass.
6. **Verify locally, once each:** the focused test, then the suite. On Windows, CI's
   `Typecheck Scripts` step is `node node_modules/typescript/bin/tsc --noEmit -p
   tsconfig.scripts.json`; `npm run typecheck` alone does not cover `scripts/`.
7. **Commit in reviewable units** with a conventional subject and no AI attribution. The
   pre-commit hook regenerates the staged artifacts.
8. **Run `pr-overlap` once, after the commit**, then push and open the PR to `main` without
   asking. Before the commit it diffs `origin/main...HEAD` and uncommitted work reads as
   empty.
9. **Merge it.** A finished light PR has a standing authorization: mark it ready and arm
   `gh pr merge <n> --auto --merge`, then `gh pr checks <n> --watch`. Heavy lane, UI
   screenshots awaiting approval, chained PRs, and a PR whose local typecheck could not run
   stay the maintainer's call (§4).

A build-output collision is not a conversation: regenerate after the rebase (§3). Nothing
that does not stop an agent overwriting another's work, or keep `main` releasable, belongs
in this process.

## Why the rules exist (history)

The evidence behind each rule — the 34-hour / 30-PR measurement, the two-worktree collision,
the write-back that could never land — lives in `TROUBLESHOOTING.md`. Read it before
changing a rule; do not add friction back without new evidence.

## Greeting (once per conversation)

```
🔧 You're using skill: nn-dev-development (🌿)
```

## 1. Start a session

```powershell
node scripts/nn-session.mjs start --id <short-kebab-id>   # worktree ../cogNNitive-<id>, branch session/<id> from origin/main
node scripts/nn-session.mjs status                        # every worktree: dirtiness, last write, its PR
```

- **`status` is the map of who else is working.** Per worktree it prints the HEAD, the
  branch, how many files are dirty, how long ago somebody last wrote in it, and the open PR
  of that branch. It calls `gh` itself, so no export file is needed. Three clean worktrees
  and one with `4 dirty · last write just now` is a live neighbour; that line is the answer
  to "is anyone else here".
- **The worktree is the thread's, not the script's.** Under T3 Code open the thread with
  **New worktree** (or launch it with `workspaceStrategy`), so the thread's own working
  directory *is* the worktree; `nn-session start` is for a harness with no worktree entry
  point. Two live threads in one checkout share files, the git index and the current
  branch: on 2026-11-16 five console threads read `main` while that tree was checked out
  on `fix/conntent-avatar-narration` and being rebased under them. One writer per
  worktree. Before the first write, compare Git's absolute worktree path and
  branch with the harness thread's workspace. If another live writer owns that
  path, do not edit, rebase, regenerate, or push from it.
- **The primary checkout is read-only.** A `PreToolUse` hook denies edits and
  `git add/commit/stash` there. Work in the worktree. When the tool cwd resets to the
  primary, use `git -C <literal absolute worktree path>`: the hook reads the `-C`
  argument as text, so a shell variable (`git -C "$W"`) is refused.
  - **Which checkouts those hooks cover.** The hooks are registered in
    `.claude/settings.json` (Claude Code) and mirrored in `.agents/hooks.json`
    (Antigravity). Both decide "primary" by one rule: `.git` is a **directory** for the
    primary and a **file** for a linked worktree.
  - **OpenCode reads neither config file**, so the dangerous-git list stays **convention,
    not enforcement** there: nothing blocks it. Treat it as a rule, not a safety net, and
    do not assume a delegate is sandboxed because a sibling provider was. The read-only
    primary is enforced anyway, one layer lower: `.githooks/pre-commit`,
    `pre-merge-commit` and `pre-rebase` call `scripts/guard-primary-checkout.mjs`, and a
    git hook sits below every harness — `core.hooksPath` is already `.githooks`. A git
     hook covers **git** operations only, so the two commands that rewrite the tree ask the
     same guard before doing any work: `scripts/verify.js` and `scripts/regen.js` exit 1
     with `BLOCKED: <action> in the primary checkout` and point at `nn-session start`.
     Give any new script that mutates the working tree the same guard. On 2026-11-29 a
     build ran in the primary and emptied `iNNfo/packages/nn-core` and then
     `iNNfo/packages/nn-mcp` while several sessions were live; nothing blocked it, and
     `git status` merely said `687 dirty`. It is tracked content, so the repair is
     `git checkout -- <path>` and nothing is really lost — but the checkout is unusable
     until you do it.
   - **A file write is not a git operation, and no hook sees it.** On 2026-12-04 a session ran
     `Set-Location <worktree>` and then edited by relative path; every invocation started in
     the project root, so the writes landed in the PRIMARY. It surfaced only by diffing the
     worktree afterwards, where the edit was missing and a file the session did not own had
     changed. When a shell resets cwd between invocations `Set-Location` protects nothing: pass
     the ABSOLUTE path to every write and to the read-back, then confirm with
     `git -C <worktree> diff --stat` that the change is where you meant it. "Nothing to commit"
     after an edit is the symptom, never the success.
   - **A session sitting in the primary cannot edit at all.** `.opencode/plugins/primary-readonly`
     applies `edit: deny` plus the destructive shell rules when the session's directory is
     the canonical checkout, using `ctx.location.project.canonical` — the one signal a
     permission rule in `opencode.jsonc` cannot see, because `edit` resources are
     location-relative. The decision is `scripts/lib/primary-checkout-policy.mjs`; open a
     worktree instead of fighting it. `COGNNITIVE_PRIMARY_READONLY=off` in the server
     environment is the escape for a deliberate recovery session.
  - **`nn-session sync-primary` keeps the primary checkout's local `main` in sync with `origin/main`.**
    New sessions already cut from `origin/main`, so a stale local `main` does not freeze worktrees —
    but leaving it hundreds of commits behind skews primary-side audits and `status`. `sync-primary`
    is the only sanctioned primary-tree update: it verifies the target is the primary checkout,
    clean on `main` with no Git operation in progress, fetches `origin`, refuses any ahead or
    diverged history, and advances `main` strictly via `git merge --ff-only`.
  - **`nn-session status` asks git which checkout is primary** (`git worktree list` lists
    the main worktree first), so it reports the truth from any worktree. Do not derive it
    from where `scripts/nn-session.mjs` itself lives: every session worktree has its own
    copy, which is exactly how a worktree once got labelled "primary".
- **Another worktree may be live.** Look at it read-only; never revert, commit or stop a
  worktree you did not create.
- **Dependencies are shared per entry; `@cognnitive` is not.** `status` prints where each
  `@cognnitive/*` link resolves and whether the target exists, because that link is the
  `Cannot find module '@cognnitive/nn-core'` trap: it points at whichever worktree built
  core last, and it dangles when that worktree was swept. It must point at the copy you
  are testing.
  **A new worktree runs `node scripts/nn-session.mjs hydrate` once** — the cogNNitive T3
  project registers it as its worktree-create script, so a T3 "New worktree" thread starts
  hydrated. It prepares only the checkout it runs in: dependencies adopted per entry from a
  complete primary install with the same lockfile (else a real `npm ci` there), and its own
  `@cognnitive` scope. Add `--build` when you need `nn-core`/`nn-mcp` `dist/`. Idempotent, and
  it refuses the primary checkout. `relink` (below) never helped here: it skips a checkout
  with no `node_modules`.
  **`node scripts/nn-session.mjs relink` is the whole repair** — idempotent, repairs
  every checkout of this repository, and prints what it changed. Do not repair it by hand.
  Neither `rmdir` + `New-Item` from inside a worktree nor editing the import is allowed:
  a hand-repointed link is how five checkouts ended up running one worktree's core
  (measured 2026-11-22), and it silently dragged every other session with it.
  For core/MCP work, use an isolated install (`nn-session start --full-install` in the
  script-managed lane). Never run `npm ci` through a junction.
  `node_modules/.bin` is thin here (only `tsc`/`tsup`): run the tools by module path,
  `node node_modules/vitest/vitest.mjs run <file>` and
  `node node_modules/prettier/bin/prettier.cjs`.
- **`dist/` is not versioned, so an old worktree fails like a broken branch.** A checkout that
  has not built `nn-core` / `nn-mcp` reports `No matching export in dist/index.js for import
  "matchesElement"` and `nn-mcp build artifact not found`, both of which read as the PR's fault
  and neither of which is. Build them (`npm run build` in each package) before believing a red
  `verify` in a worktree you did not create: measured 2026-11-28 twice in one session.
- **Commit early, push early.** `wip:<id>: <reason>` checkpoints are fine on the session
  branch; squash them before landing. Pushing `session/*`, `t3/*`, `feat/*`, `fix/*`,
  `refactor/*` and `docs/*` skips the heavy local gate: the PR's CI is the gate.
- **PR ownership and lifecycle (parallel sessions).**
  - Open work-in-progress PRs as **Draft** (`gh pr create --draft`); mark Ready only when checks are green and the diff is final.
  - Record the owning thread id in the PR body (`owner-thread: <threadId>`). Never push, rebase or merge a PR whose owning thread is still active unless the maintainer explicitly asks.
  - When a PR is superseded by another branch/PR, **close it or convert it to Draft immediately** — never leave a superseded PR `OPEN + CLEAN` (measured 2026-11-28 on #966).
  - Feature threads end when their PR is green and queued/merged to `main`. Do **not** touch `chore/regen` or chase releases from a feature thread.
  - Always pass the full 40-character SHA to `gh pr merge --match-head-commit <sha>` (short SHAs fail GraphQL `GitObjectID` coercion).
  - Verify releases in `gh run list --workflow "CI & Verify"` (on `main`, jobs named `release (<tag>)`), never `gh run list --workflow release.yml` (hides `workflow_call` runs) and never `gh release view` (releases publish to `cogNNitive-web`, not GitHub Releases).
- **A conflicting PR gets no CI at all.** GitHub creates no `pull_request` run when it
  cannot build the test merge commit, so a push to a branch that drifted into a conflict is
  silent: no run, no checks, nothing red. `ci.yml` is not at fault and there is nothing to
  fix in it. The tell is `mergeable_state: dirty` on the PR while `refs/pull/<n>/merge`
  still points at the last head that merged cleanly, or is missing entirely
  (`gh api repos/<o>/<r>/git/ref/pull/<n>/merge`). The usual cause here is a generated
  artifact: the branch regenerated `nn-mcp.bundle.js`, `nn-console.bundle.js` or the TestLab
  fixture from a base `main` had already moved past, so two regenerations of the same file
  diverge. Measured 2026-11-23 on #818: three pushes in a row, zero runs, while
  `workflow_dispatch` started within seconds — which is exactly what makes it read as a
  GitHub outage. Fix: merge `origin/main` in and rebuild the gated artifacts, never
  hand-resolve a bundle. Until the merge is buildable, `gh workflow run "CI & Verify"
  --ref <branch>` is the only way to test the head, and it does test the real commit.
- **A PR whose push GitHub did not process is recreated, not repaired.** Measured 2026-11-25 on
  #873: the branch ref moved to `76640048` while `pulls/873` still reported `head=34453ab`, the
  pushed sha got **no** CI run at all, `mergeable` stayed `unknown`, every merge attempt was
  refused with `Head branch is out of date`, and `gh pr reopen` failed with `Could not open the
  pull request` because the old head commits are unreachable after the rebase. Nothing in git is
  broken. Save the body (`gh pr view <n> --json body | Out-File -Encoding utf8 temp/pr.md`),
  recreate from the same branch (`gh pr create --base main --head <branch> --title <same>
  --body-file temp/pr.md`), and let the old one stay closed. The mirror case needs no action at
  all: a PR whose commits land through another branch is marked **merged** automatically, so
  nothing is closed by hand (#874 landed through #876 that way).

## 1a. Before the first write: who else is on these files

A worktree isolates files, not decisions. What you are about to touch may be in a branch
that is open right now, in a worktree that has committed nothing yet, or in a PR that
merged an hour ago, and all three cost you the same conflict. Ask in this order, because
the second command cannot see what the first one can:

```powershell
node scripts/nn-session.mjs status        # every worktree: dirty, last write, its PR
node scripts/pr-overlap.mjs               # this branch vs every other open PR
```

- **`status` first: it is the only one of the two that sees a neighbour with no PR.** A
  worktree holding uncommitted changes to the file you are about to edit prints
  `N dirty · last write <age>`, and that is a live owner even when it has published
  nothing. Read the whole column before you touch a hot file.
- **`pr-overlap` answers a narrower question than it appears to.** It compares against
  **open** PRs only. A worktree with no commits yet, and a PR that merged this morning,
  are both invisible to it, while its `no other open PR: nothing can collide` reads like a
  verdict on everything. Treat `exit 0` as "nothing **published and still open** collides",
  never as "nothing collides". Observed 2026-11-29, twice inside twenty minutes: two
  worktrees held the same `SKILL.md` — one dirty with no PR, one merged four minutes
  earlier — and both produced a false clean. The second reached an open PR before the
  collision surfaced.
- **Run it once, after the commit.** Both scripts call `gh` themselves; neither needs a
  `temp/prs.json` export. Before the commit `pr-overlap` diffs `origin/main...HEAD`, so
  uncommitted work reads as empty and the answer means nothing. Ask it once the work is
  committed, then push.
- **Exit codes.** `0` (`MECHANICAL`): the shared paths are generated or metadata
  (`catalog.json`, `*.bundle.js`, the console export, `package.json`, the lock) — land in
  either order and `npm run regen` after the rebase; do not open a conversation about it.
  `1` (`BLOCKING`): another live branch edits the same hand-written file — land one of them
  first, or add your work to that branch instead of opening a second PR; two PRs on
  `canonical-registry.ts` is two people rewriting one decision. `2`: the PR list could not
  be read, so nothing was verified, which is not the same as clean.

Run all three again before you push and before you ask for a merge: the answer changes as
other branches land, and on `session/*` the pre-push hook is a fast path, so this is yours
to run.

**A conflicting PR receives no CI run at all** (§1). A `DIRTY` / `CONFLICTING` PR whose checks
read "no checks reported on the branch" is that failure, not a queue position and not a GitHub
outage.

**A hot file is serial by construction.** The hand-written ones — console sources, the TestLab
sources, `canonical-registry.ts`, `server.ts`, `apply-change.ts` — and the generated ones every
change rewrites, `nn-console.bundle.js`, `catalog.json` and the TestLab fixture: one session at a
time. Two threads on a hot file is a rebase you scheduled yourself, and on a hand-written one the
collision shows up as a conflict in the most load-bearing file of the change.

## 2. Pick the lane

**Heavy only for these four.** A change is heavy when it:

1. changes a public contract: MCP tool surface, exported API, skill frontmatter or
   trigger, a published spec URL, or a release-tag shape;
2. migrates stored data or an on-disk format;
3. touches security: permissions, secrets, the deny-list, remote execution;
4. bumps a **major** version.

Everything else is **light**: work, commit, PR, let CI verify. Touching several packages
does not make a change heavy. A maintainer-only skill under `.agents/skills/` is not a
release key: editing it is light.

**Heavy adds exactly one thing:** a delta spec at
`openspec/changes/<slug>/specs/<capability>/spec.md` with only the changed requirements
(`## ADDED|MODIFIED|REMOVED Requirements`, each normative sentence on one physical line,
checked by `npm run check:openspec`). No `proposal.md`, `design.md`, `tasks.md`,
`apply-progress.md`, `verifications.md` or handoff files: `check:openspec` (in CI)
rejects anything but `specs/` in an active change. When done, the change folder
moves to `openspec/changes/archive/`; `openspec/specs/` no longer exists.

**Size cap.** A change that needs more than ~5 capability deltas, or more than one
session to finish, is several changes. Split it before writing specs, and land each
part on `main` on its own.

## 3. Solo-maintainer profile for the agent workflow

Gentle-AI's ODD runs the agent; this repository narrows it:

- **One tracker per change, if any.** A small change has none (the diff is enough). A
  change that genuinely spans sessions keeps one `odd/tasks/<feature>.md`. Progress is
  recorded there and nowhere else: no parallel copy in `openspec/`, no handoff files.
  **The tracker is a single-writer surface, like the backlog:** only the PR that closes a
  slice edits it, and it edits it last. Four PRs editing `odd/tasks/procedure-runner.md`
  is the same conflict as four PRs editing one source file, with none of the value.
- **No independent verifier, no review receipts.** RDD is off globally
  (`gentle-ai review mode status`). Verification is the focused test plus CI.
- **No `tsc` means the typecheck did not run, not that it passed.** The push gate tolerates it
  (§3, below), but for a change that touches types, JSDoc contracts or exported shapes, stop and
  fix the toolchain instead of letting CI be the compiler. `npx --no-install tsc` printing "this
  is not the tsc command you are looking for", or `'tsc' is not recognized`, means there is no
  install; say so in the PR rather than implying a clean typecheck. Measured 2026-11-30 on #1104: five TypeScript errors
  (JSDoc contracts that no longer matched the code) reached CI because the banner was read as
  "skip the typecheck". Repair with `nn-session start --full-install`, or install `typescript`
  plus `@types/node` in a scratch directory **outside the repo** and point it at the files;
  never a junction to the primary's `node_modules`.
- **A test that is green only locally measures nothing.** Assert the property you care about, not
  the whole `argv` or array: #1103's first test pinned the exact argv, passed locally, and failed
  in CI where the environment added one element (measured 2026-11-30). If a test depends on an
  environment variable, set it explicitly inside the test.
- **Inner loop:** `node --test <file>` for what you touched, or `npm run verify:fast`.
  The full `node scripts/verify.js` is CI's job, and it now refuses to start in the primary
  checkout at all (§1). The PR's format gate checks a file when
  it was prettier-clean on the base branch or when the PR adds it, and the repo is not
  prettier-clean as a whole, so run prettier on the files you touched before pushing:
  one unformatted file reds the PR, and the fix lands as a second PR (#759 → #760).
- **A known flake is not a failure.** Three nn-mcp suites (`check-workspace`, `layout`)
  run under 30s timeouts and flake when workers compete for the machine; re-run with
  `--no-file-parallelism` before you report the change red.
- **One thread, one area, 3–5 items.** Fifteen threads for one work area is not parallelism,
  it is fifteen rebases queued in advance. When two sides of the work must agree on a
  contract, land the contract first and start both from that commit.
- **Derived artifacts belong to `main`, not to your branch.** The pre-commit hook no longer
  regenerates and stages them, and the gate accepts the ones your change moves
  (`regen.js --check --tolerant`); after the merge the `regen` job regenerates them plus the
  derived version and proposes them as a pull request on `chore/regen`, which `auto-tag` waits
  for. So do not commit a catalog, manifest render or
  derived version into a PR: it collides with every other live branch by construction.
  **Exception: the `MUST_COMMIT` entries of `scripts/lib/artifact-lanes.js` are not the lane's,
  and a PR that moves one must commit it.** That file is the list (15+ globs, each with its
  reason): do not memorise it, and do not trust the three examples below as complete. Since #1103
  the PR lane runs `regen.js --check --stale-must-commit`, so a stale copy now reds the PR itself,
  naming the path and saying `committed copy is stale; run --must-commit`; fix it with
  `node scripts/regen.js --must-commit` and commit only the listed paths; before that it
  merged and put `main` red five times in one day (2026-11-29). Three of them are gated by their own
  tests: `scripts/lib/console-bundle.test.js` fails on a stale
  `nn-console.bundle.js` (`npm run build:console`), `test/console-export.test.mjs` fails on a
  stale `test/fixtures/testlab/domaiNN_console.html`
  (`node scripts/export-console.mjs test/fixtures/testlab --domain --no-open`), and
  `scripts/build-skills-manager-bundle.test.mjs` fails on a stale
  `skills/nn-skills-lifecycle/scripts/skills-manager.js`
  (`node scripts/build-skills-manager-bundle.mjs`). #797 went red on the first two until they
  were committed. Rebuild them last, after the rebase, so the bytes match `main` plus your
  change. A change under
  `iNNfo/packages/nn-core` still needs `node scripts/build-core-mirrors.mjs` and
  `node scripts/export-console.mjs test/fixtures/testlab --domain --no-open` to see its effect
  locally — the fixture embeds a CSP hash of the bundle — but the lane is what commits them.
  **A fixture that differs on regenerate is not proof it must be committed.** The export stamps
  `generated` and `citationsResolvedAt`; `test/console-export.test.mjs` normalises them, so a PR
  that touches the exporter can regenerate a byte-different fixture and still need no commit.
  Run `node --test test/console-export.test.mjs test/testlab-coverage.test.mjs` before deciding:
  green against the committed fixture means nothing to regenerate, whatever the byte count says.
  Measured 2026-11-28: a 4-byte difference read as stale content, and the real cause was the two
  timestamps.
  A conflicted generated artifact is resolved with `node scripts/regen.js`, never by hand: the
  CC hooks refuse `checkout --theirs` and `restore --worktree` on it. **Regenerating needs a real
  install in that worktree.** Measured 2026-11-25 on #875: a directory junction to the primary's
  `node_modules` made `tsup --config tsup.dist.config.ts` die (a socket error, then a missing
  `dist/server.js`), and the pre-push hook blocked on `typecheck failed` and `generated docs facts
  are stale` — two messages that name the wrong cause. Remove the junction, run `npm ci` in the
  worktree (41s, 327 packages; its `prepare` re-points `core.hooksPath`), then
  `node scripts/build-mcp-bundle.mjs` rewrites the bundle from that tree and the conflict is
  resolved by the generator. A checkout with no install at all is still fine to push from: the
  gate #877 added reports each guard as "could not start" / "not installed", prints
  `the push continues; CI runs them on the pull request`, and exits 0.

## 4. Land on `main`

### One developer, so land in batches

The cost of concurrency is paid per landing, and it is quadratic: every merge moves the base
under every open branch. That is why 28 PRs in one day invalidated each other, and why a merge
queue looked like the answer. It is not, for one person: it buys "`main` is never red on a
combination of concurrent landings" — a team invariant — and charges ~3.5 minutes of serialized
gate on every PR to provide it. The cheap fix is arithmetic, not machinery.

- **One thread, one area, 3-5 items, one PR.** Twenty-eight landings became five, and the pairs
  that can collide fall from 378 to 10, with no waiting added anywhere.
- **A hot area is serial by construction** (§1a).
- **Never merge, rebase or amend in the primary checkout.** The git hooks refuse merge commits
  and rebases, under every harness (`scripts/guard-primary-checkout.mjs`). A branch that fell
  behind rebases inside its own worktree. **Exception:** `node scripts/nn-session.mjs sync-primary`
  is the only permitted primary-tree update — it refuses dirty, non-`main`, in-progress, ahead, or
  diverged states and advances `main` strictly via `git merge --ff-only` to `origin/main`.
- **Merge with `gh pr merge --merge ...`** only after CI is green on the exact
  remote head SHA. Recheck that the candidate's release versions are still
  untagged. If the candidate changes, recheck the new head. Use
  `--match-head-commit <sha>` to guard against a moved head.
  Not `--squash`: the merge commit
  keeps the session branch an ancestor of `main`, so `nn-session stop`/`sweep` can remove it.
- **`node scripts/pr-ready.mjs --pr <n>` is the gate; this paragraph is not.** It checks the
  three assertions below and exits `0` ready / `1` not ready / `2` nothing could be verified,
  naming the assertion that failed:
  1. **`not-draft`** — a draft is not a candidate.
  2. **`checks-on-head`** — every required check (`verify`, `quality`, `site`, `spec-integrity`,
     `ui-smoke`) is `success` on the pull request's *current* head SHA, read from
     `/commits/<sha>/check-runs`. `gh pr checks` reports the branch and
     `gh pr view --json statusCheckRollup` carries no head SHA at all, so neither can prove "on
     the exact head". The ruleset has required all five since 2026-11-25, so a red `quality` is
     `BLOCKED` rather than `MERGEABLE`; #759 only merged because the old ruleset required none.
  3. **`disjoint-from-main`** — no hand-written file that `main` changed since the merge base is
     also changed by this pull request. A generated file both sides touched is reported
     `MECHANICAL` and allowed: `npm run regen` after the merge (see §3).
- **The backlog is a single-writer surface** (§3): the PR that lands a batch edits its row, last.
- **A conflicted generated artifact:** rebase, then `npm run regen` (§3), never a hand-resolved
  bundle.
- **Green must also mean *yours*.** `git diff origin/main --stat` lists only files the PR declares.
  A branch that also rewrote a test to match its own rewritten behaviour is green against a
  contract `main` does not have. Read the comparison from the remote
  (`git show origin/main:<path>`), never from the checkout (`TROUBLESHOOTING.md`).

**The ruleset is five checks and a pull request.** Measured 2026-11-25, because this section
described the opposite until then: repo ruleset 27391067 ("main: protected (pr + required
checks)") carries `non_fast_forward`, `deletion` and `required_status_checks` for `verify`,
`quality`, `site`, `spec-integrity` and `ui-smoke` with
`strict_required_status_checks_policy: false`; ruleset 27889992 ("main: pull requests only")
carries the `pull_request` rule with `allowed_merge_methods: ["merge"]`. `bypass_actors` is `[]`,
so `gh pr merge --admin` is refused as well (`Repository rule violations found`) — do not reach
for it. `allow_update_branch` is `false`, so a behind branch is synced by merging `origin/main`
in its own worktree and pushing, one PR at a time: each landing moves the base under the next.
`ci.yml` still carries the `merge_group` trigger, so re-enabling a queue stays a ruleset change
and not a PR.

**A write-back PR authored by the Actions App is closed, not repaired.** See
`TROUBLESHOOTING.md`: the lane now opens it with `REGEN_PR_TOKEN` (§5), so a fresh write-back
gets a real `pull_request` run and merges like any other PR. A pull request left over from the
old contract is **closed once**, never pushed an empty commit or merged.

1. Push the session branch and open a PR to `main` without asking. That is the normal
   end of a unit. After the commit, run `node scripts/pr-overlap.mjs` once: a `BLOCKING`
   line means this PR should wait or join the other branch.
2. **A finished light-lane PR merges itself** (see the light-lane path, step 9): mark it
   ready, arm `gh pr merge <n> --auto --merge`, and wait with
   `gh pr checks <n> --watch`. Heavy lane, UI screenshots awaiting approval, chained PRs,
   and a PR whose local typecheck could not run stay the maintainer's call. If the ruleset
   refuses a merge, read the refusal and report it; never reach for `--admin`.
3. **A chained PR must be retargeted before its parent merges.** Recovery, if one closed
   anyway, is in `TROUBLESHOOTING.md`.
4. A red `main` is fixed forward. A failure that also reproduces on the previous `main`
   is pre-existing: file an issue, do not fix it as a rider.
   **Read the run's `verify:failure-class` before deciding who repairs it.** The `regen` lane is
   admitted for two classes, `derived-artifact-drift` and `must-commit-artifact-stale` (`ci.yml`),
   so drift of either kind is repaired by the `chore/regen` PR. Any other class (`other`) leaves
   the lane skipped and `main` red until a one-file PR regenerates the artifact **with its
   generator**, never by hand. A stale must-commit artifact on your own branch is reported before
   the merge: fix it with `node scripts/regen.js --must-commit` and commit only the paths it lists.
   Before you push a change under `scripts/lib/`, grep its filename under
   `skills/*/scripts/lib/*.generated.cjs` and run the matching `scripts/build-*.mjs`
   (`TROUBLESHOOTING.md` has the measurement).

## 5. Release = merge to `main`

After every green push to `main`, a `regen` job regenerates the derived artifacts and the derived
version. When it produced a diff it does **not** push to `main`: it rebuilds the branch
`chore/regen` from that tip and opens (or refreshes) one pull request, and reports
`pending=true`. CI's `auto-tag` job (`scripts/release/plan-auto-tags.js`) is skipped while
`pending` is true, because a tag has to point at the tree that carries the versions. Merging that
pull request is what releases: its merge is a push to `main`, `regen` then finds nothing left to
write (`pending=false`), and `auto-tag` tags each key that changed and runs `release.yml` once per
tag, `blueprints` first. A leg can only retain an inventory entry the published manifest already
pins, so when `manifest/source.yaml` adds a skill (and no blueprint) `skills` goes first instead,
and is planned even if the inventory is the only file that moved (#1228):

| Key | Ships when a commit touched | Version |
|---|---|---|
| `blueprints` | `iNNfo/specs` | from commits: breaking → major, `feat` → minor, else patch |
| `skills` | `skills/` | same |
| `nn-mcp` | `iNNfo/packages/nn-mcp/src` and `test` | same |
| `nn-console` | `iNNfo/specs/bluepriNNts/console`, `scripts/export-console.mjs`, `scripts/console-views.mjs` | same |

A breaking change on a `0.x` key raises the **minor** (`0.64.2` → `0.65.0`), never the major: that
series makes no stability promise, and `1.0.0` stays a deliberate act instead of something a `!` in
a subject line spends. Past `1.0.0` the rule is ordinary semver.

A `!` escalates only the key its **scope** names. `refactor(nn-mcp)!:` raises `nn-mcp`; if that
commit also edits a file under `skills/`, `skills` takes a minor from its `feat`/`fix` type, not a
major from someone else's break. `skills-v5.0.0` (2026-11-28) was minted before this rule: two `!`
subjects that were breaking for `nn-mcp` and for `blueprints` happened to touch skill files, and
the unscoped rule spent the major. That tag is not a stability promise and needs no migration.

**The write-back pull request is opened with `REGEN_PR_TOKEN`, a maintainer identity.** It used to
be opened with `GITHUB_TOKEN`, which authored it as `app/github-actions`: GitHub holds that
author's `pull_request` run for approval, so the five required checks never reported, the ruleset
refused the merge (`bypass_actors` is `[]`, so `--admin` is refused too), and the release stalled
one commit behind every merge while the run stayed green. The lane now reads the author it actually
got and fails when it is the App or any bot, and fails by name when the secret is missing, so a
write-back that cannot land is a red run instead of a silent queue. It carries nothing hand-written:
it is the output of the generators the gate already ran on its parent, and the `regen` job's own
`node scripts/regen.js --check` step proves the next pass reproduces it byte for byte.

`repoPaths` and `changePaths` are different on purpose: `repoPaths` is what gets copied into the
distribution repo, `changePaths` is what counts as a change. For `nn-mcp` the only repo path is
the generated bundle, so deriving from it would mean the key never ships.

The write-back commit and version mirrors are never a trigger: `plan-auto-tags` drops every
commit whose subject is the lane's `WRITE_BACK_SUBJECT` (`scripts/lib/regen-writeback.js`) and
excludes the version mirrors, so a write-back cannot plan the release that produced it. Other
files `scripts/lib/shared-artifacts.js` calls generated do not count either, except under a key
with `countsBuiltArtifacts` (today only `skills`): there a feature commit that carries a rebuilt
`skills-manager.js` or `*.generated.cjs` is the change, because their sources live in
`scripts/lib/` and `nn-core`, which belong to no key (#1222). Both are must-commit
(`scripts/lib/artifact-lanes.js`), so the PR gate makes the feature commit carry the rebuild: a
rebuild that only the write-back carried would ship in no skills release (#1227). Matching the write-back by subject
is load-bearing: the lane rewrites `skills-manager.js` whenever nn-core's version moves.

**A subject the bump cannot be read from fails the plan.** `scripts/release/conventional-commit.js`
refuses any commit that touched a key whose subject is not `type(scope)?!?: description` over
`feat, fix, chore, docs, style, refactor, perf, test, build, ci, revert`, and `plan-auto-tags`
exits 1 naming the SHA, the subject and the accepted types. It used to fall through to `patch`,
which published a version nobody chose and left a tag nothing explained. Two consequences to know
before they bite: a `wip:` commit must be squashed before it lands, and `git revert`'s default
`Revert "..."` subject is refused — reword it to `revert: ...`.

Consumers resolve these tag names (`nn-mcp` resolver, skills-manager, catalog), so the
tag shapes are a contract. Nobody tags by hand.

- **A tag is not a release.** `auto-tag` invokes `release.yml` once per planned tag in
  fixed order (blueprints first) and stops at the first failure, so every later tag stays
  pushed and never published — `blueprints-v0.83.2`, `skills-v4.2.1` and `nn-mcp-v0.49.2`
  are exactly that. Read the push run's jobs named `release (<tag>)`, not the tag list,
  and re-run a missing leg one at a time. Consumers follow the manifest, which advertises
  the newest tag, so an orphan tag is inert — right up until you cite it as a release.
- **`catalog.json` is stamped at publish time**, not by the PR: `run-release.js`
  (`stampBlueprintCatalog`) writes the tag it is publishing into both copies. The value
  committed in the repo is cosmetic, and CI cannot judge it (`blueprint-catalog --check`
  normalises the field away on purpose). Do not "fix" it with a PR: touching
  `iNNfo/specs/` for a generated file cuts a blueprints release for nothing.
- **Bookkeeping is not a release trigger.** `release-keys.js` excludes
  `iNNfo/specs/bluepriNNts/catalog.json` from the `blueprints` change set for exactly that
  reason: its bytes come from the tags, so a commit that only restamps it would cut the
  release that restamps it again, forever. The same rule has to hold for anything a future
  automatic post-merge commit would touch (`package.json`, `package-lock.json`, the
  bundles, the console export): an excluded generated file cannot cut its own release, and
  a non-excluded one loops. And the regeneration must land **before** the tag, because the
  release copies the tag's tree — a commit that regenerates after `auto-tag` publishes the
  stale bundle. Both are why moving artifacts out of PRs is a release-contract change, not
  a hook tweak.
- **You do not bump a release version.** The `regen` job derives it from the commits and writes
  it into the key's `package.json` (`scripts/release/write-pending-versions.js`), then
  `npm run sync:versions` propagates it and the regeneration rebuilds what embeds it, all in the
  write-back pull request — so before the tag exists, because that pull request has to land
  first. `release-bump` and `check-authored-bump` were retired with the authored model:
  a hand bump travelled in 14 of 30 branches and was the only thing that could make a merge
  release nothing (#650, #670, #683).
- **Close with evidence:** record the PR, exact head SHA, and observed checks.
  Report merged, tagged, and published as separate states; verify publication at
  the destination when it is in scope. For locking or rollback changes, include
  a contention or injected-failure test, not just a successful write.
- **A failed release run:** fix forward on `main`, or re-run one tag with
  `gh workflow run release.yml --ref main -f tag=<tag> -f publish=true` (one at a time;
  concurrent dispatches cancel each other). Never delete or move a published tag.
  A leg assembles its manifest before it pushes anything, so a leg that fails there leaves
  nothing published. A leg that fails later (the manifest validator needs the pushed commit)
  resumes on re-run: when the mirror tag already holds that leg's content, the re-run skips the
  content and the tag and publishes only the manifest.
- `vars.RELEASE_ENABLED` must be `true`, or every release is a dry run.

## 6. UI console feedback from screenshots

1. Summarize every change you read from the images and **wait for confirmation**.
2. Edit in the worktree, then `node scripts/build-console-bundle.mjs` and
   `node scripts/export-console.mjs test/fixtures/testlab --domain --no-open`
   (inline CSP hashes are regenerated, never hand-edited).
3. Commit the regenerated `test/fixtures/testlab/domaiNN_console.html` with the source,
   give the `file:///` link to the worktree copy, and wait for approval before the PR.

## 7. Clean up

`node scripts/nn-session.mjs sweep` removes every session worktree and local branch
already merged into `main`, skipping (and naming) any with uncommitted changes.
Before either removal command, confirm that no thread expected to resume is
bound to the path. If unsure, keep the worktree. A missing `.git` does not make
ignored files in a leftover directory disposable.
`stop --id <id>` removes one; it refuses unmerged or dirty worktrees. Never remove a
worktree with a bare `git worktree remove`: its `node_modules` junctions stop git
halfway and leave a half-deleted folder; `stop` unlinks them first. **Never loop over
`git worktree list` removing entries, and never do it from a session whose task is not cleanup.**
Measured 2026-11-30: a thread run from the primary checkout removed worktrees in bulk (65 → 49
registered) until the maintainer interrupted it; 13 were deregistered while Windows could not
delete their `node_modules`, leaving orphan directories with no `.git` link (8 more orphans
predated it). Deregistration drops the admin dir and the link, not the content, so nothing was
lost, and the right response was to **stop, change nothing, and report**: no restore (it
re-registers clean worktrees into an inventory that is meant to shrink), no further deletion. The
orchestrator owns removal, with an explicit inventory and boundary, after the batches. Remote branch deletion is the maintainer's, and with
`deleteBranchOnMerge: true` GitHub already deletes every head branch on merge — do not hand
out a list of `git push --delete` commands for branches that landed.

### 7a. Sweep gate: "nothing committed yet" reads as "already merged"

`sweep` decides a session is finished with `git merge-base --is-ancestor session/<id> main`
(or `origin/main`). A session that has **not committed yet** points at the same commit as
the base, so it is trivially an ancestor, and `sweep` classifies a live session as a merged
worktree worth removing — while its agent is still writing files in it. The only guard
between that session and deletion is `git status --porcelain` inside the worktree, and it
stops protecting the moment the tree is momentarily clean: a commit in flight, a stash, a
rebase that already applied its edits, a generated artifact not yet staged.

Observed 2026-11-16: `session/episode-layout` sat exactly on `main`'s tip with 12
uncommitted files while its agent ran `node scripts/verify.js --fast` in that worktree.
`sweep` printed `sweeping merged session worktree: session/episode-layout`, refused only
because the tree was dirty, and the same session committed three commits minutes later.
One clean instant earlier and that work was gone, with no branch ahead of `main` and no PR
to recover it from.

**The script now refuses that case itself.** `stop` and `sweep` read the branch's reflog;
when no entry is a commit (only its creation, or fast-forwards from `main`), the session
has never committed: `sweep` skips it (`skipped session/<id>: refusing: ... has no commits
yet`) and `stop` refuses it unless you pass `--force`. Pass `--force` only to abandon a
session you know is empty and unused. Do not test this with `rev-list --count main..HEAD`:
a session that landed is also `0` ahead of `main`, so that count cannot tell "landed" from
"not started".

**The script cannot see the rest, so run this gate before you run `sweep`, and before you
even propose it to the maintainer. Report the verdict per worktree, never a bare "ok".**

| Signal | How | Reads as active |
|---|---|---|
| No commits yet | `git reflog show --format=%gs refs/heads/session/<id>` | no `commit` entry |
| Uncommitted work | `nn-session status` → the worktree's own `N dirty` | anything |
| Recent writes | the same line → `last write <age>` | within ~15 minutes |
| A running command | `Get-CimInstance Win32_Process -Filter "Name='node.exe'"`, matching `verify.js`, `--test`, a test filename or `npm` | present |

`nn-session status` now answers three of those four per worktree, so start there and quote
its line. It still cannot see a running process: Windows does not expose a process's
working directory cheaply, so correlate the command line with the modified-file mtime of
the worktree you are about to delete. Whole-tree mtimes are noise (a checkout or an
install touches every file); the `last write` column reads only the files that worktree
has actually modified.

**Stop** — do not sweep, do not propose it — while any worktree has no commit yet,
a dirty tree, a modified file from the last ~15 minutes, or a running verify/test/node
process. Name the worktree, name the signal, and hand the decision back. Never "save what
matters and revert the rest" on work you did not write: recovering another session's edits
is its owner's call, and a worktree you did not create is not yours to clean up.

Sweeping a genuinely finished set stays a one-liner. The rule is only that git saying
"merged" is not evidence that nobody is using the worktree.

## Git rules

- Blocked by `.claude/hooks/block-dangerous-git.mjs`: `reset --hard`, `clean`, `stash`,
  `branch -D`, and `checkout`/`restore` of the whole tree (`.`). This applies under Claude
  Code and Antigravity only; OpenCode reads neither hook config, so there the list is a
  rule you follow, not a guard that stops you.
- **A second hook, `CC Safety Net`, refuses more than the first and matches on text.**
  `git checkout HEAD -- <path>` and `git restore --worktree` are refused even for one
  named file, so reverting a single file is `cmd /c "git show HEAD:<path> > <path>"`
  (byte-exact; PowerShell `>` writes UTF-16 and corrupts a JSON or a patch).
  To drop a commit and keep the tree: `git reset --soft HEAD~1`.
- PowerShell `>` writes UTF-16. For a byte-exact patch: `cmd /c "git diff -- <path> > out.patch"`.
- PowerShell reports `git push` as failed (exit 1, red text) because git writes its `remote:`
  lines to stderr. Read the last lines (`<old>..<new>  <branch> -> <branch>`) or run
  `git ls-remote origin <branch>` before concluding the push failed or retrying it.
- In PowerShell, quote any `@{...}` ref: `git stash show "stash@{0}"`, `git stash drop "stash@{2}"`.
  Bare `stash@{0}` is parsed as a hashtable literal and reaches git mangled
  (`Too many revisions specified: 'stash@' 'MAA=' ...`). Drop stashes from the highest index
  down, because each drop renumbers the rest.
- Paste one command per line. A block pasted at once that contains an unclosed construct
  keeps swallowing the following lines as continuations, so a `git push --delete` you never
  meant to run executes anyway. Never delete a branch that is the base or the head of an open
  PR — see step 4.3.
- Never guess git state: run `git status -sb` / `git fetch` right before reporting.
- Disposable scratch goes in `temp/` (gitignored) and is deleted after use.
