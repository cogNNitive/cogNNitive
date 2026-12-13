#!/usr/bin/env node
/**
 * PreToolUse guardrail: refuses the git commands whose blast radius is a whole
 * working tree. Under the session-isolation model (one worktree per session),
 * these can no longer erase another session's work — but they can still erase
 * THIS session's uncommitted work in one stroke, so they stay blocked as cheap
 * self-harm insurance.
 *
 * The staging commands (`git add -A`, `git add .`, `git commit -a`) are
 * DELIBERATELY NOT blocked: a session worktree holds only that session's own
 * work, so there are no foreign paths to accidentally stage.
 *
 * Written in Node rather than bash + jq on purpose: Node is already required by
 * this repo, jq is not installed here, and a hook that silently exits 0 because
 * its parser is missing is worse than no hook at all.
 *
 * End-of-token boundaries below are `(?![A-Za-z0-9_.-])`, not `(\s|$)`. A
 * command usually continues with a shell operator, so a whitespace-only
 * boundary lets `git reset --hard;` through and stops `git stash list; echo`
 * from matching its own read-only escape. Regex literals throughout.
 *
 * Two more classes guard what a session shares with the rest of the machine:
 * - a hooks override (`git -c core.hooksPath=...`), which switches off the very
 *   guards this file belongs to;
 * - a forced move of an integration branch (`main`, `master`, `dev`) by
 *   `checkout -B`, `switch -C`, `branch -f`, `update-ref` or `worktree add -B`.
 *   Git 2.43 lets those take a branch another worktree has checked out, so that
 *   checkout's HEAD advances while its index and tree stay behind (the 2026-12-13
 *   phantom-stage incident). Both accept `git -C <dir>` / `git -c k=v` prefixes.
 *
 * Exit 2 blocks the call and shows `reason` to the agent. Exit 0 allows it.
 */

// One shell word: quoted (spaces allowed) or bare.
const ARG = String.raw`(?:"[^"]*"|'[^']*'|\S+)`
// `git`, then any number of `-C <dir>` / `-c k=v` prefixes, then whitespace.
const GIT = String.raw`git\s+(?:-[Cc]\s+${ARG}\s+)*`
// An integration branch as a whole word: `main-fix` and `origin/main` do not match.
const BRANCH = String.raw`(?<=[\s=])(?:main|master|dev)(?![A-Za-z0-9_./-])`
const FORCE = String.raw`(?:-[a-zA-Z]*f[a-zA-Z]*|--force)`
const MOVE_REASON =
  'Force-moving main/master/dev can silently desynchronise the checkout that has it ' +
  '(Git before 2.44 lets it through): its HEAD advances while its index and tree stay behind. ' +
  'Land with `git push origin <sha>:main` from a detached worktree; the primary catches up ' +
  'through `node scripts/nn-session.mjs sync-primary`.'

const RULES = [
  {
    pattern: /reset\s+--hard/,
    reason:
      'git reset --hard resets the ENTIRE index and working tree, discarding your uncommitted work. ' +
      'To drop a commit but keep the tree use `git reset --soft HEAD~1`. ' +
      'To revert one file you authored use `git checkout HEAD -- <explicit/path>`.',
  },
  {
    // -n / --dry-run only reports what would be removed.
    pattern: /git\s+clean/,
    unless: /(^|\s)(-[a-zA-Z]*n[a-zA-Z]*|--dry-run)(?![A-Za-z0-9_.-])/,
    reason:
      'git clean deletes untracked files across the tree, including your own in-progress work. ' +
      'Delete the specific paths you created instead, or pass --dry-run to inspect.',
  },
  {
    // list and show are read-only; everything else moves the tree.
    pattern: /git\s+stash/,
    unless: /git\s+stash\s+(list|show)(?![A-Za-z0-9_.-])/,
    reason:
      'git stash sweeps up every uncommitted change in the tree in one go. ' +
      'To get a clean tree for a build or a check, use `git worktree add --detach <tmp> <sha>` instead. ' +
      'Listing and showing stashes is allowed.',
  },
  {
    pattern: /git\s+branch\s+-D/,
    reason:
      'git branch -D force-deletes a branch without a merge check. Use -d, or confirm with the user first.',
  },
  {
    pattern: /git\s+(checkout|restore)\s+(--\s+)?\.(?![A-Za-z0-9_.-])/,
    reason:
      'Reverting the whole tree discards your uncommitted work. ' +
      'Name the file: `git checkout HEAD -- <explicit/path>`.',
  },
  {
    pattern: new RegExp(String.raw`${GIT}-c\s+["']?core\.hookspath\s*=`, 'i'),
    reason:
      "This repo's guards live in git hooks; `-c core.hooksPath=` switches them off. " +
      'Never disable them: fix what the hook reports.',
  },
  ...[
    String.raw`checkout\s+(?:\S+\s+)*?-B\s+${BRANCH}`,
    String.raw`switch\s+(?:\S+\s+)*?(?:-C\s+|--force-create[\s=])${BRANCH}`,
    String.raw`branch\s+(?:-\S+\s+)*?${FORCE}\s+(?:-\S+\s+)*${BRANCH}`,
    String.raw`branch\s+${BRANCH}\s+(?:\S+\s+)*?${FORCE}(?![A-Za-z0-9_.-])`,
    String.raw`update-ref\s+(?:\S+\s+)*?refs/heads/(?:main|master|dev)(?![A-Za-z0-9_./-])`,
    String.raw`worktree\s+add\s+(?:\S+\s+)*?-B\s+${BRANCH}`,
  ].map((tail) => ({ pattern: new RegExp(GIT + tail), reason: MOVE_REASON })),
]

let raw = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => {
  raw += chunk
})
process.stdin.on('end', () => {
  let command
  try {
    command = JSON.parse(raw)?.tool_input?.command
  } catch {
    // Fail loudly rather than silently: we cannot judge what we cannot read,
    // but a guardrail that disappears without a word is how this repo lost
    // 58 uncommitted changes once already.
    process.stderr.write(
      'block-dangerous-git: could not parse hook payload; command NOT checked.\n',
    )
    process.exit(0)
  }

  if (typeof command !== 'string' || command.length === 0) {
    process.exit(0)
  }

  // Judge each shell segment on its own, so a read-only escape in one segment
  // (`ls -n`, `stash list`) cannot excuse a destructive command in another.
  const segments = command.split(/&&|\|\||[;|\n]/)
  const blocks = ({ pattern, unless }) =>
    segments.some((segment) => pattern.test(segment) && !(unless && unless.test(segment)))

  for (const rule of RULES) {
    const { reason } = rule
    if (blocks(rule)) {
      process.stderr.write(`BLOCKED: ${command}\n\n${reason}\n`)
      process.exit(2)
    }
  }

  process.exit(0)
})
