---
name: nn-dev-development
version: "3.6.0"
description: Internal developer skill for cogNNitive maintainers. The whole development and release process for a single maintainer driving several AI agents - session worktrees cut from main, collision checks against open PRs and live dirty worktrees, the light/heavy lane, PRs to main, and release by merge (CI tags and publishes). Trigger: any development session, session start, branch decision, worktree, parallel sessions, release, version bump, UI feedback loop.
---

# nn-dev-development

One maintainer, several AI agents, no external users yet. The process exists to stop
agents from overwriting each other and to keep `main` releasable. Anything that does
not serve those two goals is friction: do not add it back.

Incident post-mortems, measurements, and rare recovery playbooks live in
`TROUBLESHOOTING.md` — read it only when a gate misfires or before changing a rule.

## The light-lane path

Eight steps, in order.

1. **Work in a dedicated worktree, never the primary checkout (§1).** In T3 Code, use
   **New worktree** or call `t3_worktree_handoff` before the first write; outside T3,
   run `node scripts/nn-session.mjs start --id <short-kebab-id>`. Compare Git's absolute
   worktree path and branch with your thread's workspace, and hydrate if deps are missing
   (`node scripts/nn-session.mjs hydrate`).
2. **Verify the brief against `origin/main` before writing a line.** Run
   `git log origin/main --oneline -20` and `git grep` for the symbol or message you are
   changing. If the work already landed, report the commit and stop — never open a
   tracker-only PR. For blueprint changes, identify the owning repository and classify
   the change before editing: domain-local composition stays with its domaiNN; shared
   core behavior belongs in its canonical source; a distributed bluepriNNt belongs in
   its publishing repository. Check affected consumer copies or references and state
   whether propagation is required, intentionally local, or still unverified. A change
   present in a consumer copy does not prove it has reached its owner.
3. **Classify the lane (§2) and check live collisions (§1a).** Heavy (public contract,
   stored-data migration, security, major bump) adds one delta spec; everything else is
   light. Run `node scripts/nn-session.mjs status`, then `node scripts/pr/pr-overlap.mjs`.
   A `BLOCKING` line means wait or join that branch.
4. **Implement test-first and fail fast.** Observe RED, then GREEN. A missing import,
   a renamed path or a linker error that aborts the file is not a RED. If the work needs
   several independently reviewed units, `nn-dev-integration` sets the precedence and
   `nn-dev-subagent-driven-development` runs one fresh subagent per task; otherwise stay
   inline. If two consecutive edit/test attempts loop without progress (e.g., scripted
   brace surgery), stop and report the blocker instead of burning turns.
5. **Verify locally once and refresh must-commit artifacts (§3).** Run the focused test,
   format touched files with Prettier, run
   `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.scripts.json` when touching
   `scripts/`, and run `node scripts/regen.js --must-commit` (never `npm run regen` on a
   PR branch). Commit only the paths `--must-commit` lists.
6. **Commit in reviewable units** with a Conventional Commit subject and no AI
   attribution. The pre-commit hook only guards the primary checkout; it does not
   regenerate artifacts.
7. **Run `node scripts/pr/pr-overlap.mjs` once after committing**, push, and open the PR to
   `main` without asking (Draft while WIP, Ready when final; record `owner-thread:
   <threadId>` in the PR body).
8. **Land or hand off (§4).**
   - **Coordinated by an orchestrator or delegated subagent:** **never merge** (not your
     PR, not `chore/regen`) and never watch checks. Report PR URL, full 40-char head SHA,
     and check state.
   - **Autonomous light-lane thread (no orchestrator):** mark Ready, arm
     `gh pr merge <n> --auto --merge`, and wait with `watch_pull_request` (never
     `gh pr checks --watch` or sleep loops). Heavy lane, UI screenshots awaiting approval,
     chained PRs, and PRs whose local typecheck could not run stay the maintainer's call.

## Greeting (once per conversation)

```
🔧 You're using skill: nn-dev-development (🌿)
```

## 1. Start a session

```powershell
node scripts/nn-session.mjs status                        # every worktree: dirtiness, last write, PR, deps
node scripts/nn-session.mjs hydrate                       # hydrate current worktree from primary (add --build for dist/)
node scripts/nn-session.mjs relink                        # repair @cognnitive/* links across checkouts
node scripts/nn-session.mjs sync-primary                  # only permitted primary update (clean main, ff-only)
node scripts/nn-session.mjs start --id <short-kebab-id>   # fallback outside T3 Code
```

- **One writer per worktree.** Under T3 Code, always bind the thread to its own worktree
  (**New worktree**, `workspaceStrategy`, or `t3_worktree_handoff`). Never edit, rebase,
  regenerate, or push from a checkout another live thread owns.
- **The primary checkout is read-only.** Hooks block edits and git writes in the primary
  under Claude Code (`.claude/settings.json`), Antigravity (`.agents/hooks.json`), and
  OpenCode (`.opencode/plugins/primary-readonly`), and `.githooks/` + `verify.js` +
  `regen.js` guard git/tree mutations under every harness.
- **When a shell resets cwd between commands**, `Set-Location` protects nothing: pass
  literal absolute paths to every file write/read and `git -C <literal absolute path>`
  (hooks reject shell variables like `git -C "$W"`), then confirm with
  `git -C <worktree> diff --stat`.
- **Dependencies (`hydrate` / `relink` / `dist/`).** The cogNNitive T3 project registers
  `node scripts/nn-session.mjs hydrate` on worktree creation; if a worktree still shows
  `deps missing`, run `node scripts/nn-session.mjs hydrate` there. Never repair
  `node_modules` junctions by hand (`relink` is the repair) and never run `npm ci`
  through a junction. Run tools by module path (`node node_modules/vitest/vitest.mjs`,
  `node node_modules/prettier/bin/prettier.cjs`, `node node_modules/typescript/bin/tsc`).
  If an older worktree fails with missing `dist/` exports, build `nn-core` / `nn-mcp`
  (`npm run build` in each, or `hydrate --build`) before trusting a red test.
- **PR lifecycle.** Push early (`session/*`, `t3/*`, `feat/*`, `fix/*`, `refactor/*`,
  `docs/*` skip the heavy local pre-push gate; CI is the gate). Squash `wip:` commits
  before landing. Close or convert superseded PRs to Draft immediately. Feature threads
  never touch `chore/regen` or chase releases. Pass full 40-char SHAs to
  `--match-head-commit`.

### 1a. Before the first write: who else is on these files

Run in this order — `pr-overlap` checks **open PRs only** and cannot see uncommitted
worktrees or PRs merged minutes ago:

```powershell
node scripts/nn-session.mjs status
node scripts/pr/pr-overlap.mjs
```

- Run `pr-overlap` once **after committing** (uncommitted edits read as empty), before
  pushing and before merging.
- Exit codes: `0` (`MECHANICAL`: generated/metadata only — rebase and rebuild, no
  discussion), `1` (`BLOCKING`: shared hand-written file — wait or join that branch),
  `2` (unverified — treat as not clean).
- **Hot files are serial by construction:** console sources, TestLab sources,
  `canonical-registry.ts`, `server.ts`, `apply-change.ts`, plus generated
  `nn-console.bundle.js`, `catalog.json`, and the TestLab fixture.

## 2. Pick the lane

**Heavy only for these four:**
1. public contract change (MCP tools, exported API, skill frontmatter/trigger, published
   spec URL, release-tag shape);
2. stored-data or on-disk format migration;
3. security (permissions, secrets, deny-list, remote execution);
4. **major** version bump.

Everything else — including multi-package edits and `.agents/skills/` edits — is
**light**.

**Heavy adds exactly one artifact:** a delta spec at
`openspec/changes/<slug>/specs/<capability>/spec.md` (`## ADDED|MODIFIED|REMOVED
Requirements`, each normative sentence on one physical line, checked by
`npm run check:openspec`). No `proposal.md`, `design.md`, `tasks.md`, or handoff files
under `openspec/`. Delete the change directory when the change lands (git keeps the history);
`openspec/specs/` does not exist. Split any change needing >5 capability deltas or >1
session.

## 3. Solo-maintainer workflow & artifacts

- **Close with an ownership result.** For blueprint work, report the owning repository,
  whether the change is local composition or shared/distributed source, and any required
  propagation or consumer update. Do not imply that a merge or release in one repository
  also updates another. A change to `iNNfo/specs/bluepriNNts/` or a fix for a
  `from-domain:<slug>` issue follows `nn-dev-domain-verify`: check it on a real domaiNN
  and, after merge, post `node scripts/domain-rehydrate-notice.mjs --pr <n> --create`.
  Bump the bluepriNNt version when its content changes; the notice warns when it did not.

- **GitHub Issues is the single pending queue.** Do not create new queues in tracked files
  or leave handoffs in `temp/HANDOFF.md` / session memory. File genuine out-of-scope
  deferrals as a grouped GitHub issue when closing a PR.
- **No RDD / no independent verifier.** Verification is the focused test plus CI.
- **Inner loop & formatting.** Run `node --test <file>` or `npm run verify:fast`; leave
  full `node scripts/verify.js` to CI. Format touched files with Prettier before pushing
  (the PR gate checks files that are new or already clean on `main`).
- **Toolchain honesty & hermetic tests.** Missing `tsc` is an unrun typecheck, not a
  pass — fix the install or state it explicitly in the PR. Assert properties, never exact
  `argv` or host env; set required env vars inside the test. Three `nn-mcp` suites
  (`check-workspace`, `layout`) can flake under CPU contention — re-run with
  `node node_modules/vitest/vitest.mjs run --no-file-parallelism` (a Vitest flag,
  never pass `--no-file-parallelism` to `node` directly) before calling them red.
- **One thread, one area, 3–5 items.** Land shared contracts first.
- **Derived vs. `MUST_COMMIT` artifacts.**
  - Lane-owned derived artifacts (`catalog.json`, `nn-mcp.bundle.js`, version mirrors)
    belong to `main` (`chore/regen`), **never** commit them in a feature PR.
  - `MUST_COMMIT` artifacts (defined in `scripts/lib/artifact-lanes.js`, e.g.,
    `canonical-registry.ts`, `nn-console.bundle.js`, `domaiNN_console.html`,
    `skills-manager.js`, `*.generated.cjs`) **must** travel with the PR that moves their
    source; CI's `--stale-must-commit` reds the PR otherwise.
  - **One rule for every PR:** run `node scripts/regen.js --must-commit` (never
    `npm run regen` + `git add -A`) and commit only the paths it lists. Rebuild last,
    after merging `origin/main`. Never hand-resolve a conflicted bundle — merge
    `origin/main` and run the generator. (For `domaiNN_console.html`, timestamps alone do
    not require a commit: if `test/console-export.test.mjs` passes, leave it alone.)

## 4. Land on `main`

- **Ruleset:** 5 required checks (`verify`, `quality`, `site`, `spec-integrity`,
  `ui-smoke`), pull requests only, merge commits only (`--merge`, never `--squash` or
  `--rebase`), `bypass_actors: []` (`--admin` is always refused), `allow_update_branch:
  false` (sync by merging `origin/main` in your worktree).
- **Gate:** `node scripts/pr/pr-ready.mjs --pr <n>` checks `not-draft`, `checks-on-head` (on
  the exact remote head SHA), and `disjoint-from-main`. Exit `0` ready / `1` not ready /
  `2` unverified.
- **Merge command:** `gh pr merge <n> --merge --match-head-commit <40-char sha>` (or
  `--auto --merge` on an autonomous light PR). Recheck `git diff origin/main --stat` and
  compare against `origin/main` (`git show origin/main:<path>`), never a stale checkout.
- **Chained PRs:** retarget the child (`gh pr edit <child> --base main`) **before**
  merging its parent (`deleteBranchOnMerge: true` auto-closes children whose base branch
  disappears).
- **Red `main`:** fix forward. Pre-existing failures get an issue, never a rider fix.
  Check `verify:failure-class` (`derived-artifact-drift` / `must-commit-artifact-stale`
  are repaired by `chore/regen`; `other` needs a generator-built fix PR). If a PR gets no
  CI run at all, check `mergeable_state: dirty` (`TROUBLESHOOTING.md`).

## 5. Release = merge to `main`

After every green push to `main`, CI's `regen` job updates derived artifacts and derives
versions from Conventional Commits into a single `chore/regen` PR (opened under
`REGEN_PR_TOKEN`). Merging `chore/regen` pushes to `main` with `pending=false`, triggering
`auto-tag` and `release.yml` per changed key (`blueprints` first, or `skills` first when
`manifest/source.yaml` adds a skill):

| Key | Ships when a commit touched | Version bump |
|---|---|---|
| `blueprints` | `iNNfo/specs` | breaking → major (minor on `0.x`), `feat` → minor, else patch |
| `skills` | `skills/` (incl. rebuilt `skills-manager.js` / `*.generated.cjs`) | same |
| `nn-mcp` | `iNNfo/packages/nn-mcp/src` and `test` | same |
| `nn-console` | `iNNfo/specs/bluepriNNts/console`, `scripts/export-console.mjs`, `scripts/console-export-*.mjs`, `scripts/console-views.mjs` | same |

- **Never bump versions or tag by hand.** Never commit cosmetic `catalog.json` edits.
- **Scoped `!`:** `type(scope)!:` escalates only the named key; on `0.x` it bumps minor.
- **Valid subjects only:** `plan-auto-tags` rejects `wip:` and default `Revert "..."`
  (use `revert: ...`).
- **Verify releases** in `gh run list --workflow "CI & Verify"` (jobs named
  `release (<tag>)`), never `release.yml` or `gh release view` (publishes to
  `cogNNitive-web`). Report merged, tagged, and published as separate states; re-run a
  failed leg one at a time with
  `gh workflow run release.yml --ref main -f tag=<tag> -f publish=true`. `vars.RELEASE_ENABLED`
  must be `true`.

## 6. UI console feedback from screenshots

1. Summarize every change read from the images and **wait for confirmation**.
2. Edit in the worktree, then run `node scripts/build/build-console-bundle.mjs` and
   `node scripts/export-console.mjs test/fixtures/testlab --domain --no-open` (inline CSP
   hashes are regenerated, never hand-edited).
3. Commit the regenerated `test/fixtures/testlab/domaiNN_console.html` with the source,
   provide the `file:///` link to the worktree copy, and wait for approval before the PR.
4. **Before trusting any regenerated console, check the view it embeds.** A console embeds
   the bluepriNNt view from the domaiNN's own copy first (`packageRootCandidates` in
   `scripts/console-views.mjs`), so a stale local copy reproduces the old renderer no matter
   how often you export. Run
   `node skills/nn-preflight/scripts/lineage-audit.js --workspace-dir <domain> --plan` and
   treat a `Content-stale:` line as "re-hydrate before exporting" — it means the installed
   package moved under the same version, which is invisible to the version-only audit
   (issue #1490). Re-hydrate with `hydrate_blueprint`, then regenerate.

## 7. Clean up

- `node scripts/nn-session.mjs sweep` refreshes `origin`, fast-forwards a clean primary
  `main`, and removes merged `session/*` and `t3/*` worktrees/branches while skipping
  dirty or 0-commit sessions. `stop --id <id>` removes one.
- **Never** run bare `git worktree remove` (leaves half-deleted `node_modules` junctions)
  and **never** loop over `git worktree list` removing entries in bulk. Never delete a
  worktree you did not create without checking all four liveness signals:

| Signal | Check | Reads as active |
|---|---|---|
| No commits yet | `git reflog show --format=%gs refs/heads/<branch>` | no `commit` entry |
| Uncommitted work | `nn-session status` → `N dirty` | anything |
| Recent writes | `nn-session status` → `last write <age>` | within ~15 min |
| Running process | `Get-CimInstance Win32_Process -Filter "Name='node.exe'"` | matching test/verify/npm |

- Remote head branches are auto-deleted on merge (`deleteBranchOnMerge: true`).

## Git & Windows rules

- **Blocked by hooks** (Claude Code & Antigravity; convention-only under OpenCode):
  `reset --hard`, `clean`, `stash`, `branch -D`, and whole-tree `checkout`/`restore` (`.`).
  Safe rollback of a commit: `git reset --soft HEAD~1`.
- **Single-file revert (`CC Safety Net` blocks `checkout HEAD -- <path>` and
  `restore --worktree`):** `cmd /c "git show HEAD:<path> > <path>"`.
- **Never use PowerShell `Set-Content`, `Out-File`, or `>` on repo files** — they write
  UTF-16 or UTF-8 BOM and corrupt code/frontmatter/JSON. Use native file-edit tools,
  `node -e` with UTF-8 without BOM, or `cmd /c "... > file"` for byte-exact patches.
- **PowerShell quirks:** `git push` writes `remote:` lines to stderr (red text ≠ failure;
  never pipe `git push ... 2>&1 | Select-Object` in PS 5.1, which turns stderr lines into
  `NativeCommandError` even on exit 0 — run `git push` plain and check `$LASTEXITCODE` or
  `git ls-remote origin <branch>`). Quote `@{...}` refs (`"stash@{0}"`).
  Paste one command per line.
- Never guess git state (`git status -sb` / `git fetch` before reporting). Disposable
  scratch goes in `temp/` (gitignored) and is deleted after use.
