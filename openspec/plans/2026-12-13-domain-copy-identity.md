# Domain copy identity and branch-hijack guards

Source: the 2026-12-13 root-cause investigation of four frictions in the `_bluepriNNts`
domain repo (`LC_programas`): a console that does not say which copy generated it, a
parity check that reads the wrong copy, a phantom staged revert of 31 files in the
primary, and a late `RESTART_REQUIRED` after an update. No backlog entry exists; the two
heavy tasks carry their own OpenSpec change.

Root causes, verified:

- **Branch hijack (finding 3).** An agent landed commits from a temporary detached
  worktree with `git checkout -B main <sha>` then `git reset --hard <sha>`, with hooks
  disabled by `-c core.hooksPath=/dev/null`. Git 2.43 lets `checkout -B` take a branch
  another worktree has checked out; the primary's `HEAD` followed `main` while its index
  stayed behind, which shows as the exact reverse diff staged. The move is recorded only
  in `git reflog show main`, never in the primary's `HEAD` reflog. Git 2.44 refuses that
  `checkout -B`.
- **Copy identity (findings 1, 2).** `meta.domainId` is path-free by design, and the
  console carries no export-time origin, so two copies of one domaiNN export consoles that
  cannot be told apart and share one draft store in the browser.
- **Late restart (finding 4).** `skills-manager` replaces `nn-mcp.bundle.js` and never
  says a running server keeps the old build; the server only finds out on its next call,
  where it refuses with `RESTART_REQUIRED`.

`_bluepriNNts` itself (per-copy `version-parity.mjs`, its own git guards) is out of scope
here.

## Task 1 — Branch-hijack guards (light, PR)

Files: `.claude/hooks/block-dangerous-git.mjs` and its test, `scripts/nn-session.mjs` and
its test, `.agents/skills/nn-dev-orchestrator/SKILL.md`,
`.agents/skills/nn-dev-domain-verify/SKILL.md`, `AGENTS.md`; OpenCode wiring only if
`ctx.session.update({ permissions })` is shown to merge with configured permissions.

- The hook blocks any `-c core.hooksPath=…` override and any forced move of `main`,
  `master` or `dev` (`checkout -B`, `switch -C|--force-create`, `branch -f|--force`,
  `update-ref refs/heads/…`, `worktree add -B`).
- `nn-session status` warns when `git --version` is below 2.44.
- The skills gain one landing rule: land by `git push origin <sha>:main` from a detached
  worktree, let the primary catch up through its own sync, never move a branch another
  worktree has checked out, never write in another session's worktree, never disable
  hooks.

## Task 2 — Restart notice after an MCP install (light, PR)

Files: `scripts/lib/skills-commands.js`, its tests, and the must-commit bundled copy
`skills/nn-skills-lifecycle/scripts/skills-manager.js`.

- `update` and `bootstrap` read the installed bundle's `* Version:` banner before and
  after installing; when it changed they print one notice naming both versions and
  telling the user to restart running agent clients. JSON output carries the same facts.

## Task 3 — Console copy identity (heavy, PR, change `console-copy-identity`)

Files: `scripts/export-console.mjs`, `iNNfo/specs/bluepriNNts/console/nn-runtime.js`,
`iNNfo/packages/nn-mcp/src/tools/console-regeneration.ts`, tests, delta spec.

- The domaiNN console export writes an `nn-origin` slot: absolute root, primary or linked
  worktree, branch, `HEAD`, dirty count. Artifact exports and fixtures omit it.
- Unchanged-detection ignores the slot; the stamp is still refreshed.
- The console shows the copy in the header and the popover, warns when it is opened from
  outside the recorded root, and names the copy in the AI prompt scope.
- The draft store key gains the recorded root, so two copies stop sharing drafts. No
  migration: drafts under the old key stay in the browser, unused.
- `regenerate_console` returns the origin.

## Task 4 — nn-mcp reloads a newer installed build (heavy, PR, change `mcp-build-reload`)

Files: `iNNfo/packages/nn-mcp/src/server.ts`, tests, delta spec, and the Task 2 notice
text.

- On a stale build, the server imports the installed bundle under a version query and
  delegates `tools/list` and `tools/call` to the new module; it declares
  `tools.listChanged` and emits `notifications/tools/list_changed` after a reload.
  `RESTART_REQUIRED` stays as the fallback when the import fails.
