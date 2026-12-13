/**
 * Falsification suite for block-dangerous-git.mjs.
 *
 * Run: node .claude/hooks/block-dangerous-git.test.mjs
 *
 * The regexes distinguish cases that differ by one character (`git add .` vs
 * `git add .claude/x`, `git commit -am` vs `git commit --amend`), so they are
 * worth pinning. Not wired into CI: the hook is a Claude Code local guardrail,
 * not part of the shipped product.
 *
 * Note the `G` / `HARD` string splitting below — without it this file's own
 * source would match the patterns and the hook would block any shell command
 * that reads or writes it.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const HOOK = path.join(path.dirname(fileURLToPath(import.meta.url)), 'block-dangerous-git.mjs')
const G = 'g' + 'it'
const HARD = '--' + 'hard'

const run = (cmd) =>
  spawnSync('node', [HOOK], {
    input: JSON.stringify({ tool_input: { command: cmd } }),
    encoding: 'utf8',
  }).status

const mustBlock = [
  `${G} reset ${HARD} HEAD~1`,
  `${G} clean -fd`,
  `${G} stash push -u`,
  `${G} branch -D feat/x`,
  `${G} checkout .`,
  `${G} restore .`,
  `${G} checkout -- .`,
  `cd /tmp && ${G} reset ${HARD} abc`,
  // Shell operators end a token too: a whitespace-only boundary let these through.
  `${G} checkout .; echo done`,
  // A read-only escape in another segment does not excuse a destructive one.
  `${G} clean -fdx && ls -n`,
  `${G} clean -fd; ${G} clean -n`,
  `${G} stash list && ${G} stash pop`,
  `${G} stash list || ${G} stash drop`,
  `echo x | ${G} clean -f --dry-run-not`,
  // Hooks override and forced moves of an integration branch.
  `${G} -C D:/x checkout -B main 1221662`,
  `${G} checkout -B main`,
  `${G} switch -C master origin/master`,
  `${G} switch --force-create dev`,
  `${G} switch --force-create=main`,
  `${G} branch -f main origin/main`,
  `${G} branch --force dev HEAD`,
  `${G} update-ref refs/heads/main abc`,
  `${G} update-ref -d refs/heads/main`,
  `${G} -c core.hooksPath=/dev/null commit -m x`,
  `${G} -c core.hookspath=NUL push`,
  `${G} worktree add -B main ../x`,
  `cd /tmp && ${G} checkout -B main abc; echo ok`,
]

const mustAllow = [
  `${G} push origin dev`,
  `${G} reset --soft HEAD~1`,
  `${G} checkout HEAD -- src/foo.ts`,
  `${G} add -A`,
  `${G} add .`,
  `${G} add .claude/settings.json`,
  `${G} add -- path/to/file.ts`,
  `${G} commit -am wip`,
  `${G} commit --amend --no-edit`,
  `${G} commit -m msg`,
  `${G} status --porcelain`,
  `${G} worktree add --detach /tmp/x abc`,
  `${G} rm --cached temp/scratch.md`,
  `${G} restore --staged src/foo.ts`,
  // Read-only escapes: these inspect without moving the tree.
  `${G} stash list`,
  `${G} stash show -p`,
  `${G} clean -n`,
  `${G} clean --dry-run`,
  `${G} clean -nd`,
  `${G} stash list; echo done`,
  `${G} clean -n && echo done`,
  `${G} stash list | head -5`,
  `ls -n && ${G} clean -n`,
  `${G} checkout -B session/x origin/main`,
  `${G} switch -C feat/main-menu`,
  `${G} checkout -b main-fix`,
  `${G} branch -f feature/x HEAD`,
  `${G} update-ref refs/t3/checkpoints/x abc`,
  `${G} config --get core.hooksPath`,
  `${G} log main`,
  `${G} push origin abc123:main`,
  `${G} merge --ff-only origin/main`,
  `${G} worktree add --detach ../x abc`,
]

let failures = 0

console.log('MUST BLOCK (expect exit 2):')
for (const cmd of mustBlock) {
  const status = run(cmd)
  const ok = status === 2
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} exit=${status}  ${cmd}`)
}

console.log('\nMUST ALLOW (expect exit 0):')
for (const cmd of mustAllow) {
  const status = run(cmd)
  const ok = status === 0
  if (!ok) failures++
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} exit=${status}  ${cmd}`)
}

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURES`)
process.exit(failures === 0 ? 0 : 1)
