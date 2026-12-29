#!/usr/bin/env node
/**
 * PreToolUse guardrail: the primary checkout is read-only for editing.
 *
 * Under session isolation (one `git worktree` per session), a session must edit
 * inside its worktree. This hook denies file-edit tools and `git add/commit/stash`
 * when the operation TARGETS the PRIMARY checkout (`.git` is a directory), while a
 * worktree (`.git` is a file) passes through. Read tools and the integration git
 * ops (`merge`, `push`, `tag`, `fetch`) are always allowed, so the primary stays
 * usable as the integration/release point.
 *
 * The target is resolved from the payload, not merely from the session cwd:
 *  - a write tool's `tool_input.file_path` (Claude Code) or `TargetFile` /
 *    `AbsolutePath` (Antigravity), falling back to the session cwd when absent;
 *  - the directory named by `git -C <dir>`, falling back to the session cwd.
 *
 * This is what lets a subagent started from the primary edit a file inside a
 * worktree, while still blocking a write into the primary from any cwd.
 *
 * Handles both the Claude Code and Antigravity PreToolUse payload shapes.
 * Exit 2 blocks; exit 0 allows.
 */
import { resolve } from 'node:path'
// Resolved next to this file, so it is the same commit's copy in every checkout.
import { isPrimaryCheckout } from '../../scripts/check/guard-primary-checkout.mjs'

const WRITE_TOOLS = new Set([
  'Edit',
  'Write',
  'MultiEdit',
  'NotebookEdit', // Claude Code
  'replace_file_content',
  'create_file',
  'write_file',
  'edit_file', // Antigravity
])

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.length > 0) return value
  }
  return undefined
}

function normalize(payload) {
  if (payload.tool_name) {
    const input = payload.tool_input || {}
    return {
      toolName: payload.tool_name,
      command: input.command,
      cwd: payload.cwd,
      targetPath: firstString(input.file_path, input.notebook_path, input.path),
    }
  }
  const tc = payload.toolCall
  const ws = Array.isArray(payload.workspacePaths) ? payload.workspacePaths[0] : undefined
  const args = tc?.args || {}
  return {
    toolName: tc?.name,
    command: args.CommandLine,
    cwd: args.Cwd || ws,
    targetPath: firstString(args.TargetFile, args.AbsolutePath, args.path, args.target),
  }
}

/**
 * Normalizes MSYS2 / Git-Bash drive paths (`/d/foo` → `D:/foo`) on Windows so
 * `path.resolve` locates the real checkout instead of resolving against cwd's drive root.
 */
function normalizeShellPath(raw) {
  if (typeof raw !== 'string') return raw
  if (process.platform === 'win32') {
    const msys = /^\/([A-Za-z])(\/.*)$/.exec(raw)
    if (msys) return `${msys[1].toUpperCase()}:${msys[2]}`
  }
  return raw
}

/**
 * Extracts simple literal shell variable assignments (`W=/path`, `W="path"`,
 * `$W = "path"`) so `git -C $W` and `cd $W` resolve to their literal target.
 * Unresolved variables are omitted (fail-closed: falls back to current dir).
 */
function extractShellVars(command) {
  const vars = new Map()
  const assignRe =
    /(?:^|[;\n&|]\s*)(?:\$)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(?:"([^"\n]+)"|'([^'\n]+)'|([^\s;&|\n]+))/g
  let m
  while ((m = assignRe.exec(command)) !== null) {
    const val = m[2] || m[3] || m[4]
    if (val && !val.includes('$')) {
      vars.set(m[1], val)
    }
  }
  return vars
}

function expandShellToken(token, vars) {
  if (typeof token !== 'string' || token.length === 0) return undefined
  const varMatch = /^\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))$/.exec(token)
  if (varMatch) {
    const val = vars.get(varMatch[1] || varMatch[2])
    return val ? normalizeShellPath(val) : undefined
  }
  if (token.includes('$')) return undefined
  return normalizeShellPath(token)
}

/**
 * Matches a staging command and captures the `git -C <dir>` chdir target when
 * present. The `-C` option is how a subagent run from the primary targets a
 * worktree (and vice versa), so it must win over the session cwd.
 */
const GIT_STAGING_RE =
  /\bgit\s+(?:-C\s+(?:"([^"]+)"|'([^']+)'|(\S+))\s+)?(add|commit|stash)(?![A-Za-z0-9_.-])/g

const CHDIR_RE =
  /^(?:cd|chdir|Set-Location|Push-Location|sl|pushd)\s+(?:-(?:Path|LiteralPath)\s+)?(?:--\s+)?(?:"([^"]+)"|'([^']+)'|([^\s;&|]+))/i

/**
 * Resolves every git staging target in `command`, tracking preceding `cd` /
 * `Set-Location` / `Push-Location` segments and simple variable assignments.
 * Returns `[]` when the command performs no git staging.
 */
function gitStagingSubjects(command, baseCwd) {
  if (typeof command !== 'string') return []
  const vars = extractShellVars(command)
  const segments = command.split(/(?:&&|\|\||;|\r?\n)/)
  let activeDir = baseCwd
  const subjects = []

  for (const rawSegment of segments) {
    const seg = rawSegment.trim()
    if (!seg) continue

    const cdMatch = CHDIR_RE.exec(seg)
    if (cdMatch) {
      const target = expandShellToken(cdMatch[1] || cdMatch[2] || cdMatch[3], vars)
      if (target) activeDir = resolve(activeDir, target)
    }

    GIT_STAGING_RE.lastIndex = 0
    let m
    while ((m = GIT_STAGING_RE.exec(seg)) !== null) {
      const rawDir = m[1] || m[2] || m[3]
      const expanded = rawDir ? expandShellToken(rawDir, vars) : undefined
      subjects.push(expanded ? resolve(activeDir, expanded) : activeDir)
    }
  }
  return subjects
}

let raw = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (c) => {
  raw += c
})
process.stdin.on('end', () => {
  let payload
  try {
    payload = JSON.parse(raw)
  } catch {
    process.exit(0)
  }

  const { toolName, command, cwd, targetPath } = normalize(payload)
  const baseCwd = normalizeShellPath(cwd) || process.cwd()

  // Resolve every directory whose git repo the operation actually touches.
  let subjects
  if (WRITE_TOOLS.has(toolName)) {
    const resolvedTarget = targetPath ? resolve(baseCwd, normalizeShellPath(targetPath)) : baseCwd
    subjects = [resolvedTarget]
  } else {
    subjects = gitStagingSubjects(command, baseCwd)
    if (subjects.length === 0) process.exit(0)
  }

  if (!subjects.some((subject) => isPrimaryCheckout(subject))) {
    process.exit(0)
  }

  process.stderr.write(
    'BLOCKED: the primary checkout is read-only (integration/release only). ' +
      'Work in a session worktree: `node scripts/nn-session.mjs start`.\n',
  )
  process.exit(2)
})
