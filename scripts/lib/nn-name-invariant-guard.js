#!/usr/bin/env node
/**
 * scripts/lib/nn-name-invariant-guard.js
 *
 * Repository gate for the universal `_NN` invariant: the stem of every
 * `*_NN.md` document equals `<bp>` or ends with `_<bp>` (case-insensitive) and
 * carries no `_V_<version>` token. The rule itself is `checkNameInvariant` in
 * the naming contract (read through the committed trannsform mirror, which a
 * separate verify step keeps fresh). In a user domaiNN the same rule is only a
 * validator warning (`NN_NAME_INVARIANT`); here a violation is an ERROR.
 *
 * Carve-out (frozen content is reported, never failed, never renamed):
 *   - published specs `iNNfo/specs/**` whose name carries `_V_`
 *   - the retired `procedures` fixtures under `.../procedures/tests/`, whose names
 *     were written for the retired `workspace` bluepriNNt
 *
 * Out of scope: test directories (deliberately legacy inputs), `openspec/`,
 * `temp/`, `node_modules/`.
 */

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { parseFocusedYaml, parseFrontmatter } = require('./yaml-parser.js')

/**
 * Fixed carve-out prefixes (posix, repo-relative).
 *
 * The retired `workspace` bluepriNNt carried these two procedure documents; they now
 * live under the `procedures` blueprint's `tests/` folder as fixtures a suite copies into
 * a disposable domaiNN. Their stems still end in `_workspace`, and renaming a fixture
 * would break the suite that copies it by name. The exemption is a property of these
 * paths, so it lives here and nowhere else.
 */
const FROZEN_PREFIXES = ['iNNfo/specs/bluepriNNts/procedures/procedures/tests/']

/** @param {string} relPath posix path */
function isCarvedOut(relPath) {
  if (FROZEN_PREFIXES.some((p) => relPath.startsWith(p))) return true
  // Package-level blueprint `defaults/` baseline documents (e.g.
  // `bluepriNNts/TestLab/defaults/book-defaults_NN.md`) are blueprint-internal
  // data named by the blueprint spec, not user kNNowledge; the universal `_NN`
  // name invariant does not apply to them.
  if (relPath.startsWith('iNNfo/specs/bluepriNNts/') && relPath.includes('/defaults/')) return true
  return relPath.startsWith('iNNfo/specs/') && /_V_/.test(path.posix.basename(relPath))
}

/** @param {string} relPath posix path */
function isOutOfScope(relPath) {
  if (relPath.startsWith('openspec/') || relPath.startsWith('temp/')) return true
  if (relPath.includes('node_modules/')) return true
  return /(^|\/)(tests?|__tests__|test-fixtures)\//.test(relPath)
}

/** `parent_spec.name` of a document, or undefined (no frontmatter, no parent_spec). */
function parentSpecNameOfText(text, parentSpecNameOf) {
  try {
    return parentSpecNameOf(parseFocusedYaml(parseFrontmatter(text)))
  } catch {
    return undefined
  }
}

/**
 * @param {object} [options]
 * @param {string} [options.repoRoot]
 * @param {string[]} [options.files] repo-relative paths (default: git-visible files)
 * @param {(file: string) => string} [options.readFile]
 * @returns {{ ok: boolean, errors: string[], violations: Array<{ file: string, expected: string }>, carvedOut: string[] }}
 */
function checkNnNameInvariantGuard(options = {}) {
  const repoRoot = options.repoRoot || path.resolve(__dirname, '..', '..')
  const errors = []
  const violations = []
  const carvedOut = []

  const core = require(
    path.join(repoRoot, 'skills', 'nn-sources', 'scripts', 'lib', 'nn-core.generated.cjs'),
  )
  const readFile = options.readFile || ((f) => fs.readFileSync(path.join(repoRoot, f), 'utf8'))

  let files = options.files
  if (!files) {
    try {
      files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
        cwd: repoRoot,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      })
        .split(/\r?\n/)
        .filter(Boolean)
    } catch (err) {
      errors.push(`Failed to list files: ${err.message}`)
      files = []
    }
  }

  for (const raw of files) {
    const relPath = raw.split(path.sep).join('/')
    if (!core.isNNName(relPath) || isOutOfScope(relPath)) continue
    if (isCarvedOut(relPath)) {
      carvedOut.push(relPath)
      continue
    }
    let text
    try {
      text = readFile(relPath)
    } catch {
      continue
    }
    const parent = parentSpecNameOfText(text, core.parentSpecNameOf)
    const bp = parent ? core.blueprintNameOf(parent) : undefined
    const result = core.checkNameInvariant(relPath, bp)
    if (!result) continue
    violations.push({ file: relPath, expected: result.expected })
    errors.push(
      `NN_NAME_INVARIANT: ${relPath} (blueprint: ${bp ?? 'unknown'}) must be named ${result.expected}`,
    )
  }

  return { ok: errors.length === 0, errors, violations, carvedOut }
}

if (require.main === module) {
  const result = checkNnNameInvariantGuard()
  if (!result.ok) {
    console.error('❌ NN Name Invariant Guard failed:')
    result.errors.forEach((err) => console.error(`  - ${err}`))
    process.exit(1)
  }
  console.log(
    `▶ NN Name Invariant Guard: every non-frozen _NN.md name satisfies the invariant ` +
      `(${result.carvedOut.length} frozen path(s) carved out).`,
  )
}

module.exports = {
  checkNnNameInvariantGuard,
  isCarvedOut,
  isOutOfScope,
  FROZEN_PREFIXES,
}
