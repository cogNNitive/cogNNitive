'use strict'

/**
 * scripts/lib/regen-gate.js
 *
 * The derived-artifact gate behind `npm run check:regen` (`node scripts/regen.js --check`).
 *
 * `npm run regen` rewrites every committed derived artifact from its source. This module
 * answers the only question that matters afterwards: does that pass produce the bytes that
 * are committed at HEAD?
 *
 * Why HEAD, and not "was this path clean before the pass ran". The subtraction version of
 * this gate read the tree before and after the pass and counted only the paths the pass had
 * *newly* dirtied, so a generated artifact that was already modified before the pass was
 * invisible. That is exactly the state a developer is in when they use the gate: they
 * regenerated a bundle, the bundle is dirty in their worktree, the pass reproduces the same
 * dirty bytes, `check:regen` went green — and the same content failed in CI on the clean
 * checkout. A guard that cannot fail on a dirty tree proves nothing precisely where it is
 * used. Measured 2026-12-01, twice in one day.
 *
 * So the judgement is `git diff --name-only HEAD` read *after* the pass, split three ways:
 *
 *   - a path on the pass's output surface (`outputs`) is drift whenever its bytes differ
 *     from HEAD, whether or not it was already modified before the pass ran;
 *   - a path off that surface is drift when it was clean before the pass: a generator
 *     writing outside its declared surface is a bug the gate must still name;
 *   - a path off the surface that was already dirty before the pass is the author's own
 *     uncommitted edit, which was never this gate's business.
 *
 * Untracked files never count: the gate compares committed content.
 *
 * `outputs` is not a closed list nobody is made to extend. `check-artifact-exhaustiveness`
 * (E1/E3/E5) reddens on any generator on disk that `scripts/lib/artifact-lanes.js` does not
 * declare, and on any path a declared generator writes that its `outputs` does not list.
 * That is where the surface's completeness is enforced; this module only applies it.
 *
 * Three entries the byte comparison cannot make alone are handled by their caller:
 *  - `iNNfo/specs/bluepriNNts/catalog.json` is not on the pass's surface at all: its
 *    `release_tag` comes from the `blueprints-v*` tags, so it is left alone in check mode and
 *    its own `--check` normalises that field away.
 *  - `docs/innfo/blueprints/catalog.json` (the copy of that catalog) is on the surface, but
 *    its only non-content field is the same `release_tag`; `scripts/regen.js` passes it in
 *    `stampMasked` with the shared `withoutReleaseTag` mask, so the two guards agree.
 *  - `test/fixtures/testlab/domaiNN_console.html` carries the export wall clock. It is
 *    passed in `stampMasked` with the same `withoutStamps` mask the fixture check uses, so
 *    the gate judges its content and not its `meta.generated` / `citationsResolvedAt` /
 *    `mtime` fields.
 */

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { GENERATORS, globToRegExp } = require('./artifact-lanes.js')
const { sharedArtifactLabel, toPosix } = require('./shared-artifacts.js')

/**
 * Reads the mode out of the command line. `--check` means "run the pass, then compare";
 * anything else (including no arguments) means "write the artifacts", which is what
 * `npm run regen` does.
 *
 * @param {string[]} argv - arguments after the script name.
 * @returns {'write' | 'check'}
 */
function parseRegenMode(argv) {
  return argv.includes('--check') ? 'check' : 'write'
}

/**
 * Runs one git command in `root`.
 * @param {string} root
 * @param {string[]} args
 * @returns {{ ok: boolean, stdout: string, error: string }} `error` is empty on success.
 */
function git(root, args) {
  try {
    return {
      ok: true,
      stdout: execFileSync('git', args, {
        cwd: root,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
      error: '',
    }
  } catch (err) {
    const output = `${(err.stdout || '') + (err.stderr || '')}`.trim() || err.message || String(err)
    return { ok: false, stdout: '', error: output }
  }
}

/**
 * The tracked paths that differ from HEAD right now, sorted. Untracked files are ignored on
 * purpose: the gate compares committed content, so a scratch file somebody left in the tree
 * is not drift.
 *
 * @param {{ root: string }} options
 * @returns {{ ok: boolean, paths: string[], error: string }} `error` is empty on success.
 */
function listChangedPaths({ root }) {
  const res = git(root, ['diff', '--name-only', 'HEAD'])
  if (!res.ok) {
    return {
      ok: false,
      paths: [],
      error: `could not diff the working tree against HEAD (${root}): ${res.error}`,
    }
  }
  const paths = res.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(toPosix)
  return { ok: true, paths: [...new Set(paths)].sort(), error: '' }
}

/**
 * The bytes committed at HEAD for one path, or null when HEAD has none (a new file) or the
 * command fails. Null is treated as drift by the caller: "no committed copy" is never
 * "reproduces".
 *
 * @param {string} root
 * @param {string} relPath - repository-relative POSIX path.
 * @returns {string | null}
 */
function readHeadText(root, relPath) {
  const res = git(root, ['show', `HEAD:${relPath}`])
  return res.ok ? res.stdout : null
}

/**
 * One tracked file from the working tree, or null when it is unreadable (deleted, a
 * directory, a permissions problem).
 *
 * @param {string} root
 * @param {string} relPath - repository-relative POSIX path.
 * @returns {string | null}
 */
function readWorkingText(root, relPath) {
  try {
    return fs.readFileSync(path.join(root, relPath.split('/').join(path.sep)), 'utf8')
  } catch {
    return null
  }
}

/**
 * The declared output globs of the generators one regen pass runs, plus any copy the pass
 * makes itself. `missing` names a generator id with no declared output: the gate cannot say
 * what that script may write, which is a configuration error and never a pass.
 *
 * @param {{
 *   generatorIds?: string[],
 *   extraPaths?: string[],
 *   generators?: Array<{ id: string, outputs?: string[] }>,
 * }} [options]
 * @returns {{ globs: string[], missing: string[] }}
 */
function passOutputGlobs({ generatorIds = [], extraPaths = [], generators = GENERATORS } = {}) {
  const missing = []
  const globs = [...extraPaths]
  for (const id of generatorIds) {
    const generator = generators.find((entry) => entry.id === id)
    const outputs = generator && Array.isArray(generator.outputs) ? generator.outputs : []
    if (outputs.length === 0) {
      missing.push(id)
      continue
    }
    globs.push(...outputs)
  }
  return { globs: [...new Set(globs)].sort(), missing }
}

/**
 * The failure text: what differs from HEAD, how many, and the one command that regenerates
 * it.
 * @param {string[]} paths
 * @returns {string}
 */
function formatFailure(paths) {
  return [
    `regen: ${paths.length} path(s) differ from the bytes committed at HEAD after the pass,`,
    'so the committed artifacts no longer reproduce from their sources:',
    ...paths.map((p) => `  - ${p}`),
    'fix: npm run regen && commit the regenerated files',
    '     (or revert the source change that moved them before committing)',
    'note: a path that was already modified in the working tree is judged here too — the',
    '      comparison is against HEAD, not against the tree the pass found, so it is the same',
    '      verdict a clean CI checkout reaches.',
  ].join('\n')
}

/**
 * Runs the pass (when one is supplied) and reports the paths whose bytes do not match HEAD.
 *
 * @param {{
 *   root: string,
 *   runPass?: null | (() => { status: number, output?: string }),
 *   listChanged?: typeof listChangedPaths,
 *   tolerant?: boolean,
 *   outputs?: string[] | null,
 *   stampMasked?: Array<{ path: string, mask: (text: string) => string }>,
 *   readHead?: typeof readHeadText,
 *   readWorking?: typeof readWorkingText,
 * }} options - `runPass` is injected by callers that own the pass (scripts/regen.js) and by
 *   tests; `listChanged`, `readHead` and `readWorking` are injectable so the comparison can be
 *   exercised without git. `outputs` is the pass's declared write surface: a glob list, or
 *   null for "treat every tracked path as the pass's output" (the fail-closed default — a
 *   caller that forgets it is stricter, never laxer). `stampMasked` names the paths whose
 *   only permitted difference is a wall-clock field, with the mask to compare them under.
 *   `tolerant` splits what the pass produced: a shared artifact was regenerated on `main` by
 *   the write-back lane, so it is reported and the gate passes, while a path the generator is
 *   not allowed to own still fails.
 * @returns {{ ok: boolean, paths: string[], allowed?: string[], message: string }}
 */
function checkRegen({
  root,
  runPass = null,
  listChanged = listChangedPaths,
  tolerant = false,
  outputs = null,
  stampMasked = [],
  readHead = readHeadText,
  readWorking = readWorkingText,
}) {
  const before = listChanged({ root })
  if (!before.ok) {
    return {
      ok: false,
      paths: [],
      message: `regen: ${before.error}\nfix: run this inside the git work tree`,
    }
  }
  const alreadyDirty = new Set(before.paths.map(toPosix))

  let pass = { status: 0, output: '' }
  if (runPass) {
    const res = runPass()
    pass = { status: res.status, output: res.output || '' }
  }
  if (pass.status !== 0) {
    return {
      ok: false,
      paths: [],
      message: [
        'regen: the regeneration pass failed, so nothing could be compared.',
        (pass.output || '').trim(),
        'fix: npm run regen (the failing generator is named above), then commit the result',
      ]
        .filter(Boolean)
        .join('\n'),
    }
  }

  const after = listChanged({ root })
  if (!after.ok) {
    return {
      ok: false,
      paths: [],
      message: `regen: ${after.error}\nfix: run this inside the git work tree`,
    }
  }

  const surfaceTests = outputs === null ? null : outputs.map((glob) => globToRegExp(glob))
  const onSurface = (p) => surfaceTests === null || surfaceTests.some((test) => test.test(p))

  const moved = []
  for (const rawPath of after.paths) {
    const p = toPosix(rawPath)
    const stamped = stampMasked.find((entry) => toPosix(entry.path) === p)
    if (stamped) {
      // Judge the content, not the wall clock: the committed bytes and the pass's bytes have
      // to agree once the stamped fields are masked. An unreadable copy is drift, never a pass.
      const head = readHead(root, p)
      const now = readWorking(root, p)
      if (head !== null && now !== null && stamped.mask(head) === stamped.mask(now)) continue
      moved.push(p)
      continue
    }
    // On the surface the pass is the author of these bytes, so a difference from HEAD is
    // drift even when the author had already touched the file. Off the surface, only a path
    // that was clean before the pass can have been written by it.
    if (onSurface(p) || !alreadyDirty.has(p)) moved.push(p)
  }

  if (moved.length > 0) {
    if (!tolerant) {
      return { ok: false, paths: moved, message: formatFailure(moved) }
    }
    const allowed = moved.filter((p) => sharedArtifactLabel(p) !== null)
    const foreign = moved.filter((p) => sharedArtifactLabel(p) === null)
    if (foreign.length > 0) return { ok: false, paths: foreign, message: formatFailure(foreign) }
    return {
      ok: true,
      paths: [],
      allowed,
      message: [
        `regen: ${allowed.length} derived artifact(s) move with this change and are committed on`,
        '`main` after the merge, so they are not part of the branch:',
        ...allowed.map((p) => `  - ${p} (${sharedArtifactLabel(p)})`),
      ].join('\n'),
    }
  }

  const healed = []
  const outside = []
  for (const p of alreadyDirty) {
    if (after.paths.includes(p)) continue
    if (onSurface(p)) healed.push(p)
    else outside.push(p)
  }
  const notes = []
  if (healed.length > 0) {
    notes.push(`${healed.length} path(s) already modified in the tree reproduced HEAD exactly`)
  }
  if (outside.length > 0) {
    notes.push(`${outside.length} path(s) outside this pass's output were left alone`)
  }
  const leading = notes.length > 0 ? ` (${notes.join('; ')})` : ''
  return {
    ok: true,
    paths: [],
    message: `regen: clean — every committed derived artifact reproduces from its source (nothing differs from HEAD)${leading}.`,
  }
}

module.exports = {
  parseRegenMode,
  listChangedPaths,
  formatFailure,
  passOutputGlobs,
  readHeadText,
  checkRegen,
}
