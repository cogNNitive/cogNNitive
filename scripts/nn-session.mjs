#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmdirSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import { oldGitWarning } from './lib/git-version.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const DEFAULT_ROOT = resolve(here, '..')

function git(args, root) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
}

function option(argv, flag) {
  const i = argv.indexOf(flag)
  return i !== -1 && argv[i + 1] ? argv[i + 1] : undefined
}

function sessionId(argv) {
  return option(argv, '--id') || process.env.NN_SESSION_ID || `${os.hostname()}-${process.pid}`
}

/**
 * The repo's PRIMARY checkout — its main worktree — asked of git instead of assumed.
 * `git worktree list` always lists the main worktree first, so this answers "which
 * checkout is the primary one" from inside a session worktree or any subdirectory.
 * Returns null when the directory is not inside a git repository.
 */
function primaryCheckout(startDir) {
  try {
    const out = execFileSync('git', ['worktree', 'list', '--porcelain'], {
      cwd: startDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    const m = out.match(/^worktree (.+)$/m)
    return m ? resolve(m[1].trim()) : null
  } catch {
    return null
  }
}

/**
 * Root for every subcommand. A session worktree ships its own copy of this script,
 * so resolving from the script's own location labelled the worktree "primary" and
 * pointed every subcommand at the wrong checkout. Ask git first, from the caller's
 * cwd and then from the script; keep the script's parent only as a last resort so a
 * copy outside git still works. `--root` still wins over all of it.
 */
function repoRoot(argv) {
  const r = option(argv, '--root')
  if (r) return resolve(r)
  return primaryCheckout(process.cwd()) ?? primaryCheckout(here) ?? DEFAULT_ROOT
}

/**
 * The checkout the command is running in, which is not always the primary: from a session
 * worktree `repoRoot` answers the primary, and that answer is right for the worktree map
 * and wrong for anything that judges the tree you are about to build in.
 * @param {string[]} argv
 */
function checkoutRoot(argv) {
  const r = option(argv, '--root')
  if (r) return resolve(r)
  const top = tryGit(['rev-parse', '--show-toplevel'], process.cwd())
  return top.ok && top.out ? resolve(top.out) : resolve(process.cwd())
}

function worktreePath(root, id) {
  return join(dirname(root), `cogNNitive-${id}`)
}

function tryGit(args, root) {
  try {
    return { ok: true, out: git(args, root) }
  } catch {
    return { ok: false, out: '' }
  }
}

// Each entry is an independent npm project: skills/nn-sources ships its own deps
// outside the root workspaces, so the root `npm ci` does not cover it.
const INSTALL_DIRS = ['', join('skills', 'nn-sources')]

/** @returns {string|null} SHA-256 of `file`, or null when it does not exist. */
function sha256(file) {
  try {
    return createHash('sha256').update(readFileSync(file)).digest('hex')
  } catch {
    return null
  }
}

function npmCi(dir) {
  // Test seam: skip the real (slow) install and stand in a plain node_modules dir.
  if (process.env.NN_SESSION_TEST_NPM_STUB) {
    console.error(`nn-session: [stub] npm ci in ${dir}`)
    mkdirSync(join(dir, 'node_modules'), { recursive: true })
    writeFileSync(join(dir, 'node_modules', '.package-lock.json'), '{}')
    return
  }
  console.error(`nn-session: npm ci in ${dir}…`)
  try {
    execFileSync('npm', ['ci'], {
      cwd: dir,
      stdio: ['ignore', 2, 2],
      shell: process.platform === 'win32',
    })
  } catch {
    console.error(
      `WARNING: npm ci failed in ${dir}; fix and re-run it there, or start with --no-install`,
    )
    process.exitCode = 1
  }
}

/**
 * Reuses the primary checkout's installed dependencies when the worktree's
 * `package-lock.json` SHA-256 matches the primary's and `node_modules` is present
 * (design D6): the worktree gets the primary's install instead of a ~90s `npm ci`.
 * Falls back to a real `npm ci` when lockfiles differ, the primary has no
 * `node_modules`, or `--full-install` is passed.
 *
 * A real install makes @cognnitive/* resolve to THIS worktree's source, so tests
 * and gates exercise the session's own edits. (#1624/#2009)
 *
 * The shared install is adopted package by package rather than as one `node_modules`
 * junction. A junction of the whole directory made `node_modules/@cognnitive` a single
 * reparse point shared by every checkout, so "point my worktree at its own core" could
 * only ever rewrite the primary's link — measured: `rmdir` from a session worktree
 * changed the primary's target, and deleting the scope there deleted the primary's
 * directory. Sharing every dependency is fine; sharing the workspaces is not, because
 * those are the code under test.
 * @param {string} target - the session worktree root
 * @param {string} root - the primary checkout
 * @param {boolean} fullInstall
 */
function hydrateDependencies(target, root, fullInstall) {
  for (const rel of INSTALL_DIRS) {
    const dir = join(target, rel)
    if (!existsSync(join(dir, 'package.json'))) continue
    const linkPath = join(dir, 'node_modules')
    const targetLock = sha256(join(dir, 'package-lock.json'))
    const primaryLock = sha256(join(root, rel, 'package-lock.json'))
    const primaryModules = join(root, rel, 'node_modules')
    const reusable =
      !fullInstall &&
      targetLock !== null &&
      targetLock === primaryLock &&
      isCompleteInstall(primaryModules)
    if (reusable) {
      removeLink(linkPath) // drop a stale junction before re-pointing
      try {
        adoptSharedModules(primaryModules, linkPath)
        console.error(`nn-session: linked node_modules in ${dir} (lockfile match)`)
        continue
      } catch (err) {
        console.error(
          `WARNING: could not link node_modules in ${dir} (${err.message}); falling back to npm ci`,
        )
      }
    }
    npmCi(dir)
  }
}

/**
 * True when `modules` holds a finished npm install. npm writes the hidden lockfile
 * (`node_modules/.package-lock.json`) at the end of every install, so a directory without
 * it is empty or half-built — measured 2026-12-01: the primary's `node_modules` held only
 * the `@cognnitive` scope, and adopting it gave a worktree no dependencies at all.
 * @param {string} modules
 */
function isCompleteInstall(modules) {
  return existsSync(join(modules, '.package-lock.json'))
}

/**
 * Gives `target` the primary's installed packages without sharing its workspaces.
 *
 * Every entry of `primaryModules` becomes a junction to that same entry, except the
 * `@cognnitive` scope, which stays a real directory of the target so each package in
 * it can resolve to the target's own copy.
 *
 * Dotfile *files* (`.package-lock.json`) are copied rather than linked: npm reads and
 * rewrites them, and a link there would let one worktree's install mutate the
 * primary's bookkeeping. Dotfile *directories* are linked like everything else —
 * `.pnpm` is the package store and holds thousands of files, so copying it per
 * checkout turned `relink` from instant into a multi-minute stall on Windows.
 * @param {string} primaryModules
 * @param {string} targetModules
 */
function adoptSharedModules(primaryModules, targetModules) {
  mkdirSync(targetModules, { recursive: true })
  for (const entry of readdirSync(primaryModules, { withFileTypes: true })) {
    if (entry.name === '@cognnitive') continue
    const from = join(primaryModules, entry.name)
    const to = join(targetModules, entry.name)
    if (entry.name.startsWith('.') && entry.isFile()) {
      rmSync(to, { recursive: true, force: true })
      cpSync(from, to)
      continue
    }
    try {
      symlinkSync(from, to, 'junction')
    } catch (err) {
      // A real directory already there (an older install) is left as it is.
      if (!existsSync(to)) throw err
    }
  }
  mkdirSync(join(targetModules, '@cognnitive'), { recursive: true })
}

/**
 * True when `checkout`'s real `node_modules` already carries the shared install,
 * judged by the only cheap signal available: it has every top-level entry the
 * fallback checkout has, apart from the `@cognnitive` scope it is meant to own.
 *
 * This is what makes `relink` able to repair a half-built install. A crashed or
 * interrupted run leaves a `node_modules` with a handful of entries and no junction
 * to adopt from, and without this the repair would silently leave the checkout
 * unable to resolve a single dependency.
 * @param {string} checkout
 * @param {string} fallback
 */
function hasSharedInstall(checkout, fallback) {
  const mine = join(checkout, 'node_modules')
  const theirs = join(fallback, 'node_modules')
  if (!existsSync(theirs)) return true
  let present
  try {
    present = new Set(readdirSync(mine))
  } catch {
    return false
  }
  for (const name of readdirSync(theirs)) {
    if (name === '@cognnitive') continue
    if (!present.has(name)) return false
  }
  return true
}

/**
 * True when `<checkout>/node_modules` is a reparse point — the shared install that
 * `hydrateDependencies` used to create when the lockfiles matched.
 *
 * Every path under it resolves to the PRIMARY's inode, so writing
 * `node_modules/@cognnitive/nn-core` from a session worktree rewrites the primary's
 * link (and every other worktree's, since they share it). Measured, not assumed:
 * `rmdir` of the link from a junctioned worktree changed the primary's target, and
 * removing `@cognnitive` there deleted the primary's directory. No repair of the
 * inner link can be per-checkout while this is true.
 * @param {string} checkout
 */
function sharesNodeModules(checkout) {
  try {
    return lstatSync(join(checkout, 'node_modules')).isSymbolicLink()
  } catch {
    return false
  }
}

/**
 * Gives `checkout` its own `@cognnitive` scope: a real directory whose links all
 * resolve into `checkout`'s copy of the workspace packages.
 *
 * Every `@cognnitive/*` link is repaired, not just `nn-core`: `nn-mcp` is the same
 * trap, and a checkout that tests one package locally while reading another from a
 * neighbour is exactly the silent mixed state this command exists to end.
 *
 * The package list comes from the checkout's own `iNNfo/packages`, so a workspace
 * added later is picked up without hardcoding names here.
 * @param {string} checkout
 * @param {string} fallback - checkout to borrow a package missing from `checkout`
 * @returns {{ checkout: string, before: string|null, after: string|null, changed: boolean, broken: boolean }}
 */
function relinkCore(checkout, fallback) {
  const scopeDir = join(checkout, 'node_modules', '@cognnitive')

  // A legacy checkout whose `node_modules` is still one junction to the primary's:
  // nothing written through it is local, so break the sharing first. Reading the
  // inherited list before getting rid of it is what keeps the names complete.
  if (sharesNodeModules(checkout)) {
    const modules = join(checkout, 'node_modules')
    const primaryModules = readlinkSync(modules)
    removeLink(modules)
    adoptSharedModules(primaryModules, modules)
  } else if (checkout !== fallback && !hasSharedInstall(checkout, fallback)) {
    // A `node_modules` left half-built (an interrupted run, an old manual repair)
    // has nothing to adopt from, so the dependencies are topped up from `fallback`.
    adoptSharedModules(join(fallback, 'node_modules'), join(checkout, 'node_modules'))
  }

  mkdirSync(scopeDir, { recursive: true })
  const names = packageNames(checkout)
  let changed = false
  let brokenAny = false
  let before = null
  for (const name of names) {
    const link = join(scopeDir, name)
    const desired = packageTarget(checkout, name, fallback)
    if (!desired) continue
    const was = linkTarget(link)
    if (name === 'nn-core') before = was
    // A junction with no target, or one whose target vanished, is broken even when
    // the literal string matches: `exists` follows the reparse point and fails.
    const broken = was === null ? !existsSync(link) : !existsSync(was)
    if (!broken && was && samePath(was, desired)) continue
    brokenAny = brokenAny || broken
    removeLink(link)
    symlinkSync(desired, link, 'junction')
    changed = true
  }
  const coreDesired = packageTarget(checkout, 'nn-core', fallback)
  return { checkout, before, after: coreDesired, changed, broken: brokenAny }
}

/**
 * Workspace package names this checkout ships: every directory under
 * `iNNfo/packages` that is a real package. npm's workspace glob is the source of
 * truth for what belongs in the `@cognnitive/*` scope, so the list is read from the
 * checkout instead of hardcoded, and a workspace added later is picked up for free.
 * @param {string} checkout
 * @returns {Set<string>}
 */
function packageNames(checkout) {
  const dir = join(checkout, 'iNNfo', 'packages')
  const names = new Set()
  if (!existsSync(dir)) return names
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && existsSync(join(dir, entry.name, 'package.json'))) {
      names.add(entry.name)
    }
  }
  return names
}

/** The directory `@cognnitive/<name>` must resolve to for `checkout`. */
function packageTarget(checkout, name, fallback) {
  const own = join(checkout, 'iNNfo', 'packages', name)
  if (existsSync(own)) return own
  const borrowed = join(fallback, 'iNNfo', 'packages', name)
  return existsSync(borrowed) ? borrowed : null
}

/**
 * Raw reparse target of `p`, or null when it is not a link (or does not exist).
 */
function linkTarget(p) {
  try {
    return lstatSync(p).isSymbolicLink() ? readlinkSync(p) : null
  } catch {
    return null
  }
}

/** Windows paths are case-insensitive and may mix separators. */
function samePath(a, b) {
  return normalizePath(a) === normalizePath(b)
}

/** Builds @cognnitive/nn-core in the worktree so its dist matches the session source. */
function buildCore(target) {
  buildPackage(target, 'nn-core')
}

/**
 * Builds one workspace package's `dist/` in `target`. `dist/` is not versioned, so a
 * checkout that never built it fails like a broken branch (`No matching export in
 * dist/index.js`, `nn-mcp build artifact not found`).
 * @param {string} target
 * @param {string} name
 */
function buildPackage(target, name) {
  const dir = join(target, 'iNNfo', 'packages', name)
  if (!existsSync(join(dir, 'package.json')) || process.env.NN_SESSION_TEST_NPM_STUB) return
  console.error(`nn-session: building @cognnitive/${name}…`)
  try {
    execFileSync('npm', ['run', 'build'], {
      cwd: dir,
      stdio: ['ignore', 2, 2],
      shell: process.platform === 'win32',
    })
  } catch {
    console.error(
      `WARNING: building @cognnitive/${name} failed; build it there before using the worktree`,
    )
    process.exitCode = 1
  }
}

/**
 * Prepares ONLY the checkout this command runs in: its dependencies (adopted per entry
 * from a complete primary install with the same lockfile, else a real `npm ci`), and its
 * own `@cognnitive` scope pointing at its own packages. `--build` also builds the
 * `nn-core` and `nn-mcp` `dist/`, which most sessions never need, so it is on demand.
 *
 * This is the worktree setup of the cogNNitive T3 project: a T3 "New worktree" has no
 * `node_modules`, and `relink` skips such a checkout, so it did nothing there. Unlike
 * `relink` it never writes outside the current checkout, so two new threads can hydrate
 * at once. Idempotent.
 * @param {string[]} argv
 */
function hydrate(argv) {
  const checkout = checkoutRoot(argv)
  const primary = primaryCheckout(checkout)
  if (!primary || samePath(primary, checkout)) {
    console.error(
      'BLOCKED: hydrate prepares a session worktree, not the primary checkout; ' +
        'open a worktree (nn-session start, or a T3 "New worktree") and run it there',
    )
    process.exit(1)
  }
  const modules = join(checkout, 'node_modules')
  const fullInstall = argv.includes('--full-install')
  const installed = isCompleteInstall(modules)
  if (!installed || fullInstall) hydrateDependencies(checkout, primary, fullInstall)
  const link = existsSync(modules) ? relinkCore(checkout, primary) : null
  if (argv.includes('--build')) {
    buildPackage(checkout, 'nn-core')
    buildPackage(checkout, 'nn-mcp')
  }
  console.log(
    installed && link && !link.changed
      ? `🌿 nn-session hydrate: ${checkout} already hydrated`
      : `🌿 nn-session hydrate: ${checkout} ready`,
  )
}

function removeLink(p) {
  // Remove only the reparse point: `rmdir` drops a Windows junction or a
  // directory symlink without touching its target; `unlink` covers POSIX
  // symlinks. Both throw harmlessly if `p` is a real, non-empty directory.
  try {
    rmdirSync(p)
  } catch {
    try {
      unlinkSync(p)
    } catch {}
  }
}

/**
 * Legacy cleanup for worktrees created before real installs: remove every
 * junctioned node_modules inside a session worktree BEFORE git deletes it. `git worktree remove` recurses through those junctions into the
 * primary checkout and, following the npm workspace symlinks it finds there,
 * deletes the primary's package sources. Symlinks are removed link-only and
 * never traversed, so the primary is never touched.
 */
function removeNodeModulesLinks(dir) {
  for (const rel of INSTALL_DIRS) {
    removeLink(join(dir, rel, 'node_modules'))
  }
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    if (entry.name === '.git') continue
    const full = join(dir, entry.name)
    let st
    try {
      st = lstatSync(full)
    } catch {
      continue
    }
    if (st.isSymbolicLink()) {
      removeLink(full)
      continue
    }
    if (st.isDirectory()) removeNodeModulesLinks(full)
  }
}

/**
 * Base ref for a new session: `origin/main` after a best-effort fetch, so a stale
 * local `main` in the primary never becomes the session's starting point. Falls
 * back to local `main` only when `origin/main` does not exist (no remote).
 */
function sessionBase(root) {
  tryGit(['fetch', 'origin'], root) // best-effort; offline is fine
  return tryGit(['rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main'], root).ok
    ? 'origin/main'
    : 'main'
}

/**
 * Evaluates and performs a safe fast-forward of the primary checkout's `main` to `origin/main`.
 * Never mutates the tree unless `root` is the primary checkout, clean on `main`, with no Git
 * operation in progress and a strict fast-forward available.
 * @param {string} root
 * @param {{ prune?: boolean, skipFetch?: boolean }} [options]
 * @returns {{ ok: boolean, status: 'updated' | 'current' | 'refused' | 'warning', message: string }}
 */
function attemptSyncPrimary(root, { prune = false, skipFetch = false } = {}) {
  const primary = primaryCheckout(root)
  /**
   * @param {string} reason
   * @returns {{ ok: false, status: 'refused', message: string }}
   */
  const refused = (reason) => ({
    ok: false,
    status: 'refused',
    message: `BLOCKED: sync-primary ${reason}; no local main update made.`,
  })

  if (!primary || !samePath(root, primary)) {
    return refused('must target the primary checkout')
  }

  const branch = tryGit(['symbolic-ref', '--quiet', '--short', 'HEAD'], root)
  if (!branch.ok || branch.out !== 'main') {
    return refused('requires the primary checkout to be on branch main')
  }

  const status = tryGit(['status', '--porcelain', '--untracked-files=all'], root)
  if (!status.ok || status.out) {
    return refused('requires a clean primary checkout')
  }

  const operationMarkers = [
    'MERGE_HEAD',
    'CHERRY_PICK_HEAD',
    'REVERT_HEAD',
    'rebase-merge',
    'rebase-apply',
    'sequencer',
  ]
  for (const marker of operationMarkers) {
    const markerPath = tryGit(['rev-parse', '--git-path', marker], root)
    if (!markerPath.ok || existsSync(resolve(root, markerPath.out))) {
      return refused('cannot run while a Git operation is in progress')
    }
  }

  if (!skipFetch) {
    const fetchArgs = prune ? ['fetch', 'origin', '--prune'] : ['fetch', 'origin']
    if (!tryGit(fetchArgs, root).ok) {
      return refused('could not fetch origin')
    }
  }

  const remote = tryGit(
    ['rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main^{commit}'],
    root,
  )
  if (!remote.ok) {
    return refused('could not resolve origin/main after fetching')
  }

  const current = tryGit(['rev-parse', '--verify', 'HEAD'], root)
  if (!current.ok) {
    return refused('could not resolve the current main commit')
  }
  if (current.out === remote.out) {
    return {
      ok: true,
      status: 'current',
      message: `Primary main is already up to date at ${remote.out.slice(0, 7)}.`,
    }
  }

  if (!tryGit(['merge-base', '--is-ancestor', current.out, remote.out], root).ok) {
    const remoteIsAncestor = tryGit(
      ['merge-base', '--is-ancestor', remote.out, current.out],
      root,
    ).ok
    return refused(
      remoteIsAncestor
        ? 'local main is ahead of origin/main'
        : 'local main and origin/main have diverged',
    )
  }

  if (!tryGit(['merge', '--ff-only', remote.out], root).ok) {
    return refused('Git refused the fast-forward')
  }

  const updated = tryGit(['rev-parse', '--verify', 'HEAD'], root)
  const cleanAfter = tryGit(['status', '--porcelain', '--untracked-files=all'], root)
  if (!updated.ok || updated.out !== remote.out || !cleanAfter.ok || cleanAfter.out) {
    return {
      ok: false,
      status: 'warning',
      message: `WARNING: primary main was advanced, but post-sync verification was not clean; inspect ${root} before further use.`,
    }
  }

  return {
    ok: true,
    status: 'updated',
    message: `Fast-forwarded primary main from ${current.out.slice(0, 7)} to ${remote.out.slice(0, 7)}.`,
  }
}

/**
 * Safely advances the primary checkout's local `main` to `origin/main`.
 * This is the only permitted primary-tree update: it requires the actual primary,
 * `main`, a clean checkout, no in-progress Git operation, and a strict fast-forward.
 * @param {string[]} argv
 */
function syncPrimary(argv) {
  const root = repoRoot(argv)
  const result = attemptSyncPrimary(root)
  if (!result.ok) {
    console.error(result.message)
    process.exitCode = 1
    return
  }
  console.log(result.message)
}

/** Refs a session branch counts as landed in (`main` may be stale locally). */
const INTEGRATION_REFS = ['main', 'origin/main']

function start(argv) {
  const root = repoRoot(argv)
  const explicitBranch = option(argv, '--branch')
  const id = option(argv, '--id')
    ? sessionId(argv)
    : explicitBranch
      ? explicitBranch.replace(/[^a-zA-Z0-9._-]+/g, '-')
      : sessionId(argv)
  const branch = explicitBranch || `session/${id}`
  const target = worktreePath(root, id)
  if (!existsSync(target)) {
    // --no-track: a session branch must not track origin/main (a bare `git push` would target main).
    git(['worktree', 'add', '--no-track', '-b', branch, target, sessionBase(root)], root)
    if (!argv.includes('--no-install')) {
      hydrateDependencies(target, root, argv.includes('--full-install'))
      buildCore(target)
    }
  }
  // Never create node_modules here: `--no-install` means the maintainer wants nothing
  // installed, and a checkout without an install has no dependencies to link.
  if (existsSync(join(target, 'node_modules'))) relinkCore(target, root)
  console.log(target)
}

/**
 * Repairs every checkout in this repository so `@cognnitive/nn-core` points at its
 * OWN core, and reports what it changed. The single repair path for the shared-link
 * trap: no `rmdir` + `New-Item` by hand, which is what put five checkouts on one
 * worktree's core in the first place.
 *
 * Idempotent, so it is safe to run any time and safe to run twice. It repairs every
 * registered worktree of THIS repository, including the primary, because the shared
 * reparse point makes "fix mine" impossible without fixing everyone's.
 * @param {string[]} argv
 */
function relink(argv) {
  const root = repoRoot(argv)
  const checkouts = readWorktrees(root).map((wt) => wt.path)
  /**
   * A registered path may be gone; a stale entry cannot be repaired, only reported.
   * @type {Array<{ checkout: string, before?: string|null, after?: string|null, changed?: boolean, broken?: boolean, missing?: boolean }>}
   */
  const results = checkouts.map((checkout) =>
    existsSync(join(checkout, 'node_modules'))
      ? { checkout, ...relinkCore(checkout, root) }
      : { checkout, missing: true },
  )
  const changed = results.filter((r) => r.changed)
  console.log('🌿 nn-session relink')
  for (const r of results) {
    const label = r.checkout.split(/[\\/]/).pop()
    if (r.missing) {
      console.log(`    ${label}: skipped (no node_modules)`)
    } else if (r.changed) {
      const was = r.before === null ? 'no link' : r.before
      console.log(`    ${label}: ${was} -> ${r.after}`)
    } else {
      console.log(`    ${label}: ok`)
    }
  }
  console.log(
    changed.length === 0
      ? '- every checkout already points at its own core'
      : `- repaired ${changed.length} checkout(s)`,
  )
}

function list(argv) {
  const root = repoRoot(argv)
  const out = git(['worktree', 'list', '--porcelain'], root)
  const lines = out.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const w = lines[i].match(/^worktree (.+)$/)
    if (w) {
      // Porcelain order is `worktree`, `HEAD`, then `branch` (absent when detached),
      // so look through the block instead of assuming the next line.
      let branch = '(detached)'
      for (let j = i + 1; j < lines.length && lines[j] !== ''; j++) {
        const b = lines[j].match(/^branch refs\/heads\/(.+)$/)
        if (b) branch = b[1]
      }
      console.log(`${w[1]}  [${branch}]`)
    }
  }
}

function worktreeRegistered(root, target) {
  const norm = (p) => resolve(p).replace(/\\/g, '/').toLowerCase()
  const want = norm(target)
  for (const block of tryGit(['worktree', 'list', '--porcelain'], root).out.split(/\r?\n\r?\n/)) {
    const m = block.match(/^worktree (.+)$/m)
    if (m && norm(m[1]) === want) return true
  }
  return false
}

/**
 * One-block health report for the primary checkout — the single command that
 * replaces the five manual git calls of §1b. Informational: without a flag it always
 * exits 0. `--assert-linked` is the gate form and exits non-zero on a foreign link.
 *
 * Since 2026-11-21 it also reports every session worktree — dirty count, how long ago
 * somebody last wrote in it, and the open PR of its branch when `--prs` names the JSON
 * that `gh pr list --state open --json number,headRefName` writes. That is the piece
 * that was missing when five live branches stepped on each other for two days: the
 * report said nothing about whether a worktree was in use.
 */
function status(argv) {
  const root = repoRoot(argv)
  // The gate form prints only the link verdict, so `verify:fast` can fail on the one
  // thing a person has to remember: a checkout linking to another worktree's core builds
  // and tests someone else's code, and a green there is not evidence about this branch.
  // It judges the checkout it runs in — `status` reports the primary, but a session
  // worktree is exactly where a foreign link does its damage.
  if (argv.includes('--assert-linked')) return assertWorkspaceLinks(checkoutRoot(argv))
  tryGit(['fetch', 'origin'], root) // best-effort; offline is fine
  const head = tryGit(['rev-parse', '--short', 'HEAD'], root).out || '?'
  const branch = tryGit(['symbolic-ref', '--short', 'HEAD'], root).out || '(detached)'
  const dirty = tryGit(['status', '--porcelain'], root).out
  const dirtyCount = dirty ? dirty.split(/\r?\n/).filter(Boolean).length : 0
  const main = (
    tryGit(['rev-list', '--left-right', '--count', 'origin/main...main'], root).out || '? ?'
  ).split(/\s+/)
  const stash = tryGit(['reflog', 'show', 'refs/stash'], root).out

  console.log('🌿 nn-session status')
  const gitWarning = oldGitWarning(tryGit(['--version'], root).out)
  if (gitWarning) console.log(gitWarning)
  console.log(
    `- primary: ${branch} @ ${head} · ${dirtyCount === 0 ? 'clean' : `${dirtyCount} dirty`}`,
  )
  const ahead = Number(main[1])
  const behind = Number(main[0])
  const syncHint =
    branch === 'main' && dirtyCount === 0 && ahead === 0 && behind > 0
      ? ' · sync: node scripts/nn-session.mjs sync-primary'
      : ''
  console.log(`- origin/main...main: ${main[0]} behind · ${main[1]} ahead${syncHint}`)

  const prsFile = option(argv, '--prs')
  const prByBranch = readPrNumbers(prsFile)
  const now = Date.now()
  console.log('- worktrees:')
  for (const wt of readWorktrees(root)) {
    const porcelain = tryGit(['status', '--porcelain'], wt.path).out || ''
    const count = porcelain ? porcelain.split(/\r?\n/).filter(Boolean).length : 0
    const newest = newestModifiedMs(wt.path, porcelain)
    const pr = prByBranch.get(wt.branch)
    const facts = [
      count === 0 ? 'clean' : `${count} dirty`,
      // A checkout that was never installed is not a broken branch: the first test run
      // there fails on `Cannot find package ...`, which cost a session a diagnostic
      // detour. The signal is the hidden lockfile npm writes only when an install
      // finished, so a half-built `node_modules` reads as missing too.
      isCompleteInstall(join(wt.path, 'node_modules')) ? 'deps installed' : 'deps missing',
      ...(newest > 0 ? [`last write ${ageLabel(now - newest)}`] : []),
      ...(pr !== undefined ? [`PR #${pr}`] : []),
    ]
    console.log(`    ${wt.path}  ${wt.sha} [${wt.branch}] · ${facts.join(' · ')}`)
  }
  if (prsFile && prByBranch.size === 0) {
    console.log(`- prs: could not read ${prsFile} (PR numbers omitted)`)
  }

  const links = workspaceLinks(root)
  if (links.length > 0) {
    // Classified against the worktree the link BELONGS to (`root`), not the cwd: the
    // dependency `node_modules` is shared, so the link you see from a session
    // worktree is the primary's file. Asking "does it point at the cwd" reported a
    // healthy link as foreign there, and a foreign link as healthy in the owner.
    console.log('- workspace links:')
    for (const link of links) {
      console.log(
        `    @cognnitive/${link.name} -> ${link.target ?? '(not a link)'}  (${linkStatus(link, root)})`,
      )
    }
    const broken = links.filter((link) => !linkStatus(link, root).startsWith('ok'))
    if (broken.length > 0) {
      console.log(
        `    ⚠️  ${broken.map((l) => l.name).join(', ')} does not point at this repository's own package:`,
      )
      console.log('       tests run against another checkout’s build (false greens/reds),')
      console.log('       and sweeping that checkout leaves everyone dangling.')
      console.log('       fix: node scripts/nn-session.mjs relink')
    }
  }

  console.log(
    `- stash: ${stash ? `${stash.split(/\r?\n/).filter(Boolean).length} entry(ies)` : 'none'}`,
  )
}

/** `just now`, `12m ago`, `3h ago`, `2d ago` — coarse on purpose. */
function ageLabel(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '?'
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`
}

/**
 * Newest mtime among the files this worktree has modified. Whole-tree mtimes are noise
 * (a checkout or an install touches everything); the modified set is what says whether
 * an agent is typing in there right now.
 */
function newestModifiedMs(worktreePath, porcelain) {
  let newest = 0
  for (const line of porcelain.split(/\r?\n/)) {
    if (!line.trim()) continue
    const rel = line
      .slice(3)
      .trim()
      .split(' -> ')
      .pop()
      .replace(/^"(.*)"$/, '$1')
    try {
      newest = Math.max(newest, statSync(join(worktreePath, rel)).mtimeMs)
    } catch {
      // deleted, renamed or unreadable: it contributes no timestamp
    }
  }
  return newest
}

/** `path`, `sha` and `branch` for every registered worktree, in git's order (primary first). */
function readWorktrees(root) {
  const out = tryGit(['worktree', 'list', '--porcelain'], root).out || ''
  return out
    .split(/\r?\n\r?\n/)
    .filter((block) => block.trim())
    .map((block) => ({
      path: ((block.match(/^worktree (.+)$/m) || [])[1] || '?').replace(/\\/g, '/'),
      sha: ((block.match(/^HEAD ([0-9a-f]+)$/m) || [])[1] || '?').slice(0, 8),
      branch: (block.match(/^branch refs\/heads\/(.+)$/m) || [])[1] || '(detached)',
    }))
}

/** branch -> PR number, from the JSON `gh pr list --state open --json number,headRefName` writes. */
function readPrNumbers(file) {
  const byBranch = new Map()
  if (!file || !existsSync(file)) return byBranch
  try {
    for (const pr of JSON.parse(readFileSync(file, 'utf8'))) {
      if (pr && pr.headRefName && pr.number !== undefined) byBranch.set(pr.headRefName, pr.number)
    }
  } catch {
    // an unreadable list leaves the map empty and the caller says so
  }
  return byBranch
}

const normalizePath = (p) => resolve(p).replace(/\\/g, '/').toLowerCase()

/** True when `target` points inside `root` — the only state that makes a typecheck honest. */
function insidePath(target, root) {
  if (!target) return false
  return normalizePath(target).startsWith(`${normalizePath(root)}/`)
}

/**
 * How a `@cognnitive/*` link reads for the checkout that owns it.
 *
 * `ok (this checkout)` means the package resolves into this checkout — the only state
 * where a typecheck or a test exercises the code you are editing. `another checkout`
 * is the silent false-green/false-red trap; `broken` is a junction with no target or
 * a target that no longer exists, which is what sweeping a worktree leaves behind.
 *
 * The scope is checked too: an `@cognnitive` inherited through a junctioned
 * `node_modules` makes every package below it a single file shared with the primary,
 * so a link that looks local is still not this checkout's to write.
 * @param {{ name: string, target: string|null, exists: boolean }} link
 * @param {string} checkout - the checkout that owns the link
 */
function linkStatus(link, checkout) {
  const scope = join(checkout, 'node_modules', '@cognnitive')
  const scopeShared = linkTarget(scope) !== null
  if (!link.target) return link.exists ? 'not a link' : 'broken — no target'
  if (!link.exists) return 'broken — target is missing'
  if (scopeShared) return '⚠️ another checkout (shared @cognnitive)'
  const own = join(checkout, 'iNNfo', 'packages', link.name)
  if (existsSync(own) && samePath(link.target, own)) return 'ok (this checkout)'
  return insidePath(link.target, checkout) ? 'ok (this checkout)' : '⚠️ another checkout'
}

/**
 * The `status --assert-linked` gate: every `@cognnitive/*` link must resolve into the
 * checkout that owns it. Prints the verdict per link and sets a failing exit code, so
 * `verify:fast` turns "someone has to run relink" into "the gate catches it" (#792).
 * A checkout with no install has no links to assert and passes: a bare tree is a valid
 * state, not a broken one.
 * @param {string} checkout
 */
function assertWorkspaceLinks(checkout) {
  const links = workspaceLinks(checkout)
  if (links.length === 0) {
    console.log('workspace links: none installed (nothing to assert)')
    return
  }
  let foreign = 0
  for (const link of links) {
    const verdict = linkStatus(link, checkout)
    if (!verdict.startsWith('ok')) foreign += 1
    console.log(`@cognnitive/${link.name} -> ${link.target ?? '(not a link)'}  (${verdict})`)
  }
  if (foreign > 0) {
    console.error(
      `${foreign} of ${links.length} workspace link(s) do not resolve into this checkout: ` +
        'a build or a test here would exercise another worktree’s code.',
    )
    console.error('fix: node scripts/nn-session.mjs relink')
    process.exitCode = 1
  }
}

/**
 * Where `node_modules/@cognnitive/*` resolves from this checkout. A junction to another
 * worktree is the trap that made `npm run typecheck` report a missing export that the
 * source clearly had; a junction to a swept worktree dangles and breaks it for everyone
 * sharing that `node_modules`.
 */
function workspaceLinks(root) {
  const dir = join(root, 'node_modules', '@cognnitive')
  if (!existsSync(dir)) return []
  return readdirSync(dir).map((name) => {
    const link = join(dir, name)
    let target = null
    try {
      // `readlink` answers an absolute path for a Windows junction but a path relative to
      // the link on POSIX (what `npm ci` creates on CI), so resolve it here: every caller
      // compares targets with absolute checkout paths.
      if (lstatSync(link).isSymbolicLink()) target = resolve(dirname(link), readlinkSync(link))
    } catch {
      // a real directory is reported without a target
    }
    return { name, target, exists: target ? existsSync(target) : existsSync(link) }
  })
}

/**
 * True when the branch's reflog proves no commit was ever authored on it. Such a
 * branch still points at the commit it was cut from, so `merge-base --is-ancestor`
 * reads it as merged while its agent may be writing files right now.
 *
 * Only `commit` counts. A `rebase` or a `reset` moves the ref without creating any
 * work: a session that rebased onto main and had not committed yet is exactly the
 * case this function exists to protect, and counting those entries as commits made
 * it answer "may have work", so `sweep` went ahead. Branches that really carry
 * commits are already excluded by the ancestry check in the caller.
 *
 * An empty or unreadable reflog proves nothing and returns false.
 */
function neverCommitted(root, branch) {
  const log = tryGit(['reflog', 'show', '--format=%gs', `refs/heads/${branch}`], root)
  const entries = log.ok ? log.out.split(/\r?\n/).filter(Boolean) : []
  if (entries.length === 0) return false
  return !entries.some((subject) => /^commit/.test(subject))
}

/** Branch namespaces managed by `sweep` and `stop` (script sessions + T3 Code worktrees). */
const MANAGED_BRANCH_PREFIXES = ['session/', 't3/']
const MANAGED_BRANCH_RE = /^(?:session|t3)\/.+$/

function stop(argv) {
  const explicitBranch = option(argv, '--branch')
  const refusal = stopSession(repoRoot(argv), sessionId(argv), {
    force: argv.includes('--force'),
    branch: explicitBranch,
  })
  if (refusal) {
    console.error(refusal)
    process.exit(1)
  }
}

/**
 * Removes one session worktree and its branch. Returns a refusal message instead
 * of exiting, so `sweep` can skip one session and carry on with the rest.
 * @param {string} root - repository root
 * @param {string} id - session id (branch suffix)
 * @param {{ force?: boolean, registeredPath?: string|null, branch?: string|null }} [options] -
 *   `registeredPath` is the worktree path git reports. Guessing it as
 *   `<parent>/cogNNitive-<id>` deletes the wrong directory the moment a worktree
 *   was created anywhere else, which is what #721 reported.
 * @returns {string | null}
 */
function stopSession(
  root,
  id,
  { force = false, registeredPath = null, branch: explicitBranch = null } = {},
) {
  const branch = explicitBranch || `session/${id}`
  // The path git reports for this branch, before falling back to a reconstruction.
  // Guessing `<parent>/cogNNitive-<id>` finds nothing the moment the worktree lives
  // anywhere else, and the old code still printed `removed` for that guessed path
  // while the real directory survived (#721).
  const registeredForBranch = (readWorktrees(root).find((w) => w.branch === branch) || {}).path
  const target = registeredPath || registeredForBranch || worktreePath(root, id)

  const branchExists = tryGit(['rev-parse', '--verify', '--quiet', branch], root).ok
  const isIn = (ref) => tryGit(['merge-base', '--is-ancestor', branch, ref], root).ok

  // Refuse to delete a branch with unique work.
  if (branchExists && !INTEGRATION_REFS.some(isIn)) {
    const bases = INTEGRATION_REFS.filter(
      (ref) => tryGit(['rev-parse', '--verify', '--quiet', ref], root).ok,
    )
    const unique = tryGit(['log', '--oneline', branch, '--not', ...bases], root).out
    return `refusing: ${branch} has commits not in main or origin/main:\n${unique}`
  }

  const registered = worktreeRegistered(root, target)
  let dirExists = existsSync(target)
  const hadDir = dirExists

  if (registered && dirExists) {
    // An empty or foreign target (Windows lock, partial removal) is not dirty;
    // only real uncommitted changes refuse. (#1982)
    const dirty = tryGit(['status', '--porcelain'], target).out
    if (dirty) {
      return `refusing: ${target} has uncommitted changes:\n${dirty}\nsave what matters and revert the rest, then stop again.`
    }
  }
  // "No commits yet" passes the ancestry test above, so it would read as merged.
  if (branchExists && !force && neverCommitted(root, branch)) {
    return `refusing: ${branch} has no commits yet, so it may be a live session that has not committed.\nconfirm nobody is using it, then stop it with --force.`
  }
  if (registered && dirExists) {
    removeNodeModulesLinks(target)
    tryGit(['worktree', 'remove', target], root)
    dirExists = existsSync(target)
  }
  if (registered) tryGit(['worktree', 'prune'], root)

  // A leftover dir a process still holds: drop it if possible, else leave for the maintainer.
  if (dirExists) {
    try {
      rmSync(target, { recursive: true, force: true })
      dirExists = false
    } catch {
      // locked by another process
    }
  }

  if (branchExists) tryGit(['branch', '-D', branch], root)
  const branchGone = branchExists && !tryGit(['rev-parse', '--verify', '--quiet', branch], root).ok

  if (dirExists) {
    return `refusing: ${target} still exists (locked); nothing was removed. Delete it once the lock holder closes.`
  }
  if (!hadDir && !branchGone) {
    console.log(`nothing to stop for session/${id}`)
    return null
  }
  // Report what actually happened. The old code printed `removed <path>` for a path it
  // had merely guessed, so a session whose worktree lived elsewhere read as cleaned up
  // while the directory survived (#721).
  if (hadDir) console.log(`removed ${target}`)
  if (branchGone) console.log(`deleted branch ${branch}`)
  return null
}

function sweep(argv) {
  const root = repoRoot(argv)
  // Best-effort refresh of origin/main and clean primary fast-forward before judging
  // which sessions are merged. Never aborts sweep if offline, dirty, or on another branch.
  if (tryGit(['remote', 'get-url', 'origin'], root).ok) {
    if (tryGit(['fetch', 'origin', '--prune'], root).ok) {
      const synced = attemptSyncPrimary(root, { skipFetch: true })
      if (synced.status === 'updated') console.log(synced.message)
    }
  }
  const isAncestor = (branch, ref) => tryGit(['merge-base', '--is-ancestor', branch, ref], root).ok

  // 1. Scan registered worktrees (`session/*` and T3 Code `t3/*`)
  const out = tryGit(['worktree', 'list', '--porcelain'], root).out
  const blocks = out.split(/\r?\n\r?\n/)
  for (const block of blocks) {
    const wm = block.match(/^worktree (.+)$/m)
    const bm = block.match(/^branch refs\/heads\/(.+)$/m)
    if (wm && bm && MANAGED_BRANCH_RE.test(bm[1])) {
      const target = wm[1]
      const branch = bm[1]
      const id = branch.replace(/^(?:session|t3)\//, '')
      if (INTEGRATION_REFS.some((ref) => isAncestor(branch, ref))) {
        console.log(`sweeping merged session worktree: ${branch} (${target})`)
        // The path git reports, not a reconstructed one (#721).
        const refusal = stopSession(root, id, { registeredPath: target, branch })
        if (refusal) console.error(`skipped ${branch}: ${refusal}`)
      }
    }
  }

  // 2. Scan remaining local managed branches (`session/*`, `t3/*`) already merged.
  //    Strip both `*` (current branch) and `+` (checked out in a linked worktree) prefixes;
  //    skip any branch still attached to a worktree that step 1 kept (e.g. dirty or 0-commit).
  const activeBranches = new Set(readWorktrees(root).map((w) => w.branch))
  for (const prefix of MANAGED_BRANCH_PREFIXES) {
    const rawBranches = tryGit(['branch', '--list', `${prefix}*`], root).out
    const branches = rawBranches
      .split(/\r?\n/)
      .map((b) => b.trim().replace(/^[*+]\s*/, ''))
      .filter(Boolean)
    for (const branch of branches) {
      if (activeBranches.has(branch)) continue
      if (INTEGRATION_REFS.some((ref) => isAncestor(branch, ref))) {
        console.log(`deleting merged local branch: ${branch}`)
        // `-d` checks against the primary's HEAD, which may not be main; ancestry
        // of main or origin/main was proven just above.
        tryGit(['branch', '-D', branch], root)
      }
    }
  }
}

const USAGE =
  'usage: nn-session.mjs start|list|status|relink|hydrate|sync-primary|stop|sweep [--id <id>] [--branch <branch>] [--no-install] [--full-install] [--build] [--force] [--root <path>] [--prs <file>] [--assert-linked]'

const argv = process.argv.slice(2)
const cmd = argv[0]

// Asking for help must never run a command. `--help` used to be ignored as an unknown
// flag, so `start --help` cut a session branch from origin/main and created a worktree
// named after the host and pid, at a path nobody chose (#770, #721).
if (cmd === 'help' || argv.includes('--help') || argv.includes('-h')) {
  console.log(USAGE)
  process.exit(0)
}

if (cmd === 'start') start(argv)
else if (cmd === 'list') list(argv)
else if (cmd === 'status') status(argv)
else if (cmd === 'relink') relink(argv)
else if (cmd === 'hydrate') hydrate(argv)
else if (cmd === 'sync-primary') syncPrimary(argv)
else if (cmd === 'stop') stop(argv)
else if (cmd === 'sweep') sweep(argv)
else {
  console.error(USAGE)
  process.exit(2)
}
