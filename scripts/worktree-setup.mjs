#!/usr/bin/env node
/**
 * scripts/worktree-setup.mjs
 *
 * Idempotent bootstrap for a fresh linked worktree (e.g. T3 Code `runOnWorktreeCreate`).
 * Refuses to run `npm ci` through a junctioned `node_modules` so the primary install is
 * never corrupted, installs root + `skills/nn-sources` dependencies when missing or stale,
 * builds `@cognnitive/nn-core` (`dist/index.js`) and `@cognnitive/nn-mcp` (`dist/server.js`),
 * and verifies `@cognnitive/*` workspace links via `scripts/nn-session.mjs relink`.
 *
 * Usage:
 *   node scripts/worktree-setup.mjs [--root <dir>] [--check] [--force]
 */

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const MARKER_FILE = '.nn-worktree-setup.json'

/** @param {string} file */
export function sha256File(file) {
  try {
    return createHash('sha256').update(readFileSync(file)).digest('hex')
  } catch {
    return null
  }
}

/** @param {string} dir */
export function isJunctionOrSymlink(dir) {
  try {
    return lstatSync(dir).isSymbolicLink()
  } catch {
    return false
  }
}

/**
 * Inspects a worktree and returns what setup steps are needed.
 * @param {string} root
 * @param {{ force?: boolean }} [options]
 */
export function planWorktreeSetup(root, { force = false } = {}) {
  const rootModules = join(root, 'node_modules')
  const sourcesDir = join(root, 'skills', 'nn-sources')
  const sourcesModules = join(sourcesDir, 'node_modules')

  if (isJunctionOrSymlink(rootModules)) {
    return {
      ok: false,
      error:
        `Refusing to run npm ci: ${rootModules} is a junction/symlink to another checkout. ` +
        'Remove the junction first (rmdir) so the primary install is not corrupted.',
    }
  }
  if (isJunctionOrSymlink(sourcesModules)) {
    return {
      ok: false,
      error:
        `Refusing to run npm ci: ${sourcesModules} is a junction/symlink to another checkout. ` +
        'Remove the junction first before running worktree setup.',
    }
  }

  const rootLock = sha256File(join(root, 'package-lock.json'))
  const sourcesLock = sha256File(join(sourcesDir, 'package-lock.json'))
  let prev = /** @type {{ rootLock?: string|null, sourcesLock?: string|null }} */ ({})
  const markerPath = join(rootModules, MARKER_FILE)
  if (existsSync(markerPath)) {
    try {
      prev = JSON.parse(readFileSync(markerPath, 'utf8'))
    } catch {
      prev = {}
    }
  }

  const needsRootInstall =
    existsSync(join(root, 'package.json')) &&
    (force || !existsSync(rootModules) || (rootLock !== null && prev.rootLock !== rootLock))
  const needsSourcesInstall =
    existsSync(join(sourcesDir, 'package.json')) &&
    (force ||
      !existsSync(sourcesModules) ||
      (sourcesLock !== null && prev.sourcesLock !== sourcesLock))
  const needsCoreBuild =
    existsSync(join(root, 'iNNfo', 'packages', 'nn-core', 'package.json')) &&
    (force ||
      needsRootInstall ||
      !existsSync(join(root, 'iNNfo', 'packages', 'nn-core', 'dist', 'index.js')))
  const needsMcpBuild =
    existsSync(join(root, 'iNNfo', 'packages', 'nn-mcp', 'package.json')) &&
    (force ||
      needsRootInstall ||
      !existsSync(join(root, 'iNNfo', 'packages', 'nn-mcp', 'dist', 'server.js')))

  return {
    ok: true,
    rootLock,
    sourcesLock,
    markerPath,
    needsRootInstall,
    needsSourcesInstall,
    needsCoreBuild,
    needsMcpBuild,
  }
}

/**
 * Runs the planned setup steps.
 * @param {string} root
 * @param {{ check?: boolean, force?: boolean, stub?: boolean }} [options]
 */
export function runWorktreeSetup(root, { check = false, force = false, stub = false } = {}) {
  const plan = planWorktreeSetup(root, { force })
  if (!plan.ok) {
    console.error(`worktree-setup: ${plan.error}`)
    return 1
  }

  const pending = []
  if (plan.needsRootInstall) pending.push('root npm ci')
  if (plan.needsSourcesInstall) pending.push('skills/nn-sources npm ci')
  if (plan.needsCoreBuild) pending.push('build @cognnitive/nn-core')
  if (plan.needsMcpBuild) pending.push('build @cognnitive/nn-mcp dist')

  if (check) {
    if (pending.length === 0) {
      console.log('worktree-setup: OK (dependencies and dist artifacts present).')
      return 0
    }
    console.error(`worktree-setup: missing/stale -> ${pending.join(', ')}`)
    return 1
  }

  if (pending.length === 0) {
    console.log('worktree-setup: already up to date.')
    return 0
  }

  const runCmd = (cmd, args) => {
    if (stub) {
      console.log(`worktree-setup: [stub] ${cmd} ${args.join(' ')}`)
      return
    }
    execFileSync(cmd, args, {
      cwd: root,
      stdio: 'inherit',
      shell: process.platform === 'win32' && cmd === 'npm',
    })
  }

  if (plan.needsRootInstall) {
    runCmd('npm', ['ci', '--no-audit', '--no-fund'])
    if (stub) mkdirSync(join(root, 'node_modules'), { recursive: true })
  }
  if (plan.needsSourcesInstall) {
    runCmd('npm', ['ci', '--prefix', 'skills/nn-sources', '--no-audit', '--no-fund'])
    if (stub) mkdirSync(join(root, 'skills', 'nn-sources', 'node_modules'), { recursive: true })
  }
  if (plan.needsCoreBuild) {
    runCmd('npm', ['--workspace=@cognnitive/nn-core', 'run', 'build'])
    if (stub) {
      const dist = join(root, 'iNNfo', 'packages', 'nn-core', 'dist')
      mkdirSync(dist, { recursive: true })
      writeFileSync(join(dist, 'index.js'), '// stub\n')
    }
  }
  if (plan.needsMcpBuild) {
    runCmd('npm', ['--workspace=@cognnitive/nn-mcp', 'run', 'build:dist'])
    if (stub) {
      const dist = join(root, 'iNNfo', 'packages', 'nn-mcp', 'dist')
      mkdirSync(dist, { recursive: true })
      writeFileSync(join(dist, 'server.js'), '// stub\n')
    }
  }

  if (existsSync(join(root, 'node_modules'))) {
    writeFileSync(
      plan.markerPath,
      JSON.stringify({ rootLock: plan.rootLock, sourcesLock: plan.sourcesLock }, null, 2) + '\n',
    )
  }

  const sessionScript = join(root, 'scripts', 'nn-session.mjs')
  if (!stub && existsSync(sessionScript)) {
    runCmd(process.execPath, [sessionScript, 'relink'])
  }

  console.log(`worktree-setup: done (${pending.join(', ')}).`)
  return 0
}

function main() {
  const argv = process.argv.slice(2)
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('usage: node scripts/worktree-setup.mjs [--root <dir>] [--check] [--force]')
    return 0
  }
  const rootIdx = argv.indexOf('--root')
  const root =
    rootIdx !== -1 && argv[rootIdx + 1] ? resolve(argv[rootIdx + 1]) : resolve(here, '..')
  return runWorktreeSetup(root, {
    check: argv.includes('--check'),
    force: argv.includes('--force'),
    stub: process.env.NN_WORKTREE_SETUP_STUB === '1',
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main()
}
