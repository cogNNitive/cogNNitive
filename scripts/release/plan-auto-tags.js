'use strict'

/**
 * scripts/release/plan-auto-tags.js
 *
 * Decides which release tags a push to `main` produces, so nobody cuts tags by hand.
 *
 * - Every key ships when a commit touched its `changePaths` since its latest tag, and the
 *   bump comes from those commits: a breaking change is major, any `feat` is minor, any other
 *   conventional type is patch. No key carries an authored version any more.
 * - A breaking change on a `0.x` key raises the minor instead of the major: `0.64.2` becomes
 *   `0.65.0`, never `1.0.0`. A 0.x series makes no stability promise, so the breaking digit
 *   there is the minor one, and `1.0.0` stays a deliberate act rather than something a `!` in a
 *   subject line spends on the project's behalf. Past `1.0.0` the rule is ordinary semver again.
 * - A commit whose subject is not `type(scope)?!?: description` fails the plan instead of
 *   defaulting to patch: a guess publishes a version nobody chose. `conventional-commit.js`
 *   holds the grammar and the accepted types.
 * - `changePaths` is not `repoPaths`: `repoPaths` is what gets copied into the release repo,
 *   `changePaths` is what counts as a change. For `nn-mcp` the only repo path is the generated
 *   bundle, so deriving from it would mean the key never ships.
 * - Generated files and version mirrors inside a key are never a trigger: they belong to the
 *   write-back lane, and counting them makes the release cut itself again.
 * - `blueprints` always ships first: assemble-manifest takes each blueprint's pin from
 *   the previous manifest, so a new blueprint needs its own release before the others.
 *
 * CLI: `node scripts/release/plan-auto-tags.js` prints the plan as JSON and, under
 * GitHub Actions, writes it to $GITHUB_OUTPUT as `tags`.
 */

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const { RELEASE_KEYS, RELEASE_TABLE } = require('./release-keys.js')
const {
  assertConventionalCommits,
  NonConventionalCommitError,
} = require('./conventional-commit.js')
const { sharedArtifactLabel } = require('../lib/shared-artifacts.js')
const { parseSemver, compareSemver } = require('../lib/semver.js')

const ORDER = ['blueprints', 'skills', 'nn-mcp', 'nn-console']

/**
 * The pathspecs whose commits count as a change of `key`: its distribution paths, minus the
 * generated files and version mirrors inside them. A commit that only moves one of those is
 * bookkeeping — `sync:versions` rewrites the `package.json` mirrors and the regen pass
 * rewrites the bundles — and counting it would cut the release that produced the rewrite,
 * so the lane would never reach a fixed point.
 *
 * @param {string} key
 * @param {string[]} [excluded] generated paths to leave out of the set
 * @returns {string[]}
 */
function pathspecsFor(key, excluded = RELEASE_TABLE[key].ignoredRepoPaths ?? []) {
  return [...RELEASE_TABLE[key].changePaths, ...excluded.map((p) => `:(exclude)${p}`)]
}

/**
 * Every tracked generated file inside `key`'s distribution paths, taken from the one list of
 * what counts as generated (`scripts/lib/shared-artifacts.js`), so a new generator under
 * `skills/` or `iNNfo/specs/` is excluded the moment it is tracked instead of cutting a
 * release nobody asked for.
 *
 * @param {string} key
 * @param {string} cwd
 * @returns {string[]}
 */
function generatedUnder(key, cwd) {
  const tracked = git(['ls-files', '--', ...RELEASE_TABLE[key].changePaths], cwd)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const explicit = RELEASE_TABLE[key].ignoredRepoPaths ?? []
  return [
    ...new Set([...explicit, ...tracked.filter((f) => sharedArtifactLabel(f) !== null)]),
  ].sort()
}

/**
 * The scopes a release key answers to. A `!` narrows the break to the scope it names, so a
 * commit that breaks `nn-mcp` but edits two files under `skills/` no longer spends a
 * `skills` major — which is exactly how `skills-v5.0.0` was minted on 2026-11-28 without
 * anyone deciding to promise a new stability line.
 */
const KEY_SCOPES = {
  blueprints: ['blueprints', 'blueprint'],
  skills: ['skills', 'skill'],
  'nn-mcp': ['nn-mcp', 'mcp'],
  'nn-console': ['nn-console', 'console'],
}

/**
 * True when a `!` in this subject escalates the given key. No scope means the author did
 * not narrow the break, so it applies to every key the commit reached; a named scope
 * applies only to its own key.
 * @param {string} message
 * @param {string} key
 * @returns {boolean}
 */
function bangEscalates(message, key) {
  const match = message.match(/^[a-z]+(?:\(([^)\s]+)\))?!/)
  if (!match) return false
  const scope = match[1]
  if (!scope) return true
  const aliases = KEY_SCOPES[key] ?? [key]
  return aliases.includes(scope.toLowerCase())
}

/**
 * @param {string[]} messages full commit messages
 * @param {string|null} [key] the release key these commits belong to. Omit it to ask only
 *   about the subject shape, where any `!` counts as breaking.
 * @returns {'major'|'minor'|'patch'}
 */
function bumpFor(messages, key = null) {
  const breaking = messages.some(
    (m) =>
      /^BREAKING[ -]CHANGE:/m.test(m) ||
      (key === null ? /^[a-z]+(\([^)]*\))?!:/.test(m) : bangEscalates(m, key)),
  )
  if (breaking) return 'major'
  // A `feat` still raises the minor when its break belongs to another key: the scope moved
  // the severity, not the type.
  if (messages.some((m) => /^feat(\([^)]*\))?!?:/.test(m))) return 'minor'
  return 'patch'
}

function bump(version, kind) {
  const [major, minor, patch] = version.split('.').map(Number)
  // A 0.x series makes no stability promise: the breaking digit is the minor one, so a breaking
  // change raises it instead of spending 1.0.0. Past 1.0.0 this is ordinary semver.
  if (kind === 'major') return major === 0 ? `${major}.${minor + 1}.0` : `${major + 1}.0.0`
  if (kind === 'minor') return `${major}.${minor + 1}.0`
  return `${major}.${minor}.${patch + 1}`
}

/** Highest released version of `key`, or null. */
function latestVersion(tags, key) {
  const prefix = `${key}-v`
  return (
    tags
      .filter((t) => t.startsWith(prefix))
      .map((t) => t.slice(prefix.length))
      .filter((v) => parseSemver(v) !== null)
      .sort(compareSemver)
      .pop() ?? null
  )
}

/**
 * Every key derives from the commits that touched its change paths: a breaking change is
 * major, any `feat` is minor, any other conventional type is patch. No key carries an authored
 * version any more — a hand bump travelled in 14 of 30 branches and collided with every other
 * one, and it was the only thing that could make a merge release nothing (#650, #670, #683).
 *
 * A subject the bump cannot be read from throws instead of falling through to patch: that
 * default is how a wrong version published with nothing in the log to say so.
 *
 * @param {object} input
 * @param {string[]} input.tags existing release tags
 * @param {Record<string, Array<{ sha: string, message: string }>>} input.commitsSinceTag
 *   commits touching each key since its latest tag
 * @returns {Array<{ key: string, version: string, tag: string }>}
 * @throws {NonConventionalCommitError} when a commit in range has an unreadable subject
 */
function planAutoTags({ tags, commitsSinceTag }) {
  const plan = []
  for (const key of ORDER) {
    const latest = latestVersion(tags, key)
    const commits = commitsSinceTag[key] ?? []
    if (commits.length === 0) continue
    assertConventionalCommits(key, commits)
    const version = latest
      ? bump(
          latest,
          bumpFor(
            commits.map((c) => c.message),
            key,
          ),
        )
      : '0.1.0'
    plan.push({ key, version, tag: `${key}-v${version}` })
  }
  return plan
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

/**
 * Reads the release tags and, per key, the commits that touch its change paths.
 *
 * `%H` is the SHA the failure message names. `%B` is the full message `bumpFor` reads the
 * `BREAKING CHANGE:` footer from. `%x00` separates the two fields and `%x1e` the records, so a
 * multi-line body is never mistaken for the next commit.
 */
function readRepoState(cwd) {
  const tags = git(['tag', '--list'], cwd)
    .split('\n')
    .map((t) => t.trim())
    .filter(Boolean)
  /** @type {Record<string, Array<{ sha: string, message: string }>>} */
  const commitsSinceTag = {}
  for (const key of RELEASE_KEYS) {
    const latest = latestVersion(tags, key)
    const range = latest ? [`${key}-v${latest}..HEAD`] : ['HEAD']
    const out = git(
      [
        'log',
        '--no-merges',
        '--format=%H%x00%B%x1e',
        ...range,
        '--',
        ...pathspecsFor(key, generatedUnder(key, cwd)),
      ],
      cwd,
    )
    commitsSinceTag[key] = out
      .split('\x1e')
      .map((record) => record.trim())
      .filter(Boolean)
      .map((record) => {
        const [sha, message] = record.split('\x00')
        return { sha, message: (message ?? '').trim() }
      })
  }
  return { tags, commitsSinceTag }
}

if (require.main === module) {
  let plan
  try {
    plan = planAutoTags(readRepoState(process.cwd()))
  } catch (err) {
    // A plan that cannot be derived exits 1 with the diagnostic only: the stack trace of a
    // guard that is doing its job is noise in a CI log that a maintainer has to read at a
    // glance, and anything else still throws.
    if (err instanceof NonConventionalCommitError) {
      console.error(err.message)
      process.exit(1)
    }
    throw err
  }

  // A `major` is the one irreversible step, so it waits for a human. Set
  // RELEASE_ALLOW_MAJOR=1 on a workflow_dispatch run to cut it deliberately.
  const hold = process.env.RELEASE_ALLOW_MAJOR !== '1'
  const { approved, held, pending } = partitionPlanByApproval(plan, { hold })
  if (held.length > 0) {
    console.error(
      'plan-auto-tags: holding a major release for explicit approval: ' +
        held.map((h) => h.tag).join(', ') +
        '\n  re-run with RELEASE_ALLOW_MAJOR=1 (workflow_dispatch) to cut it',
    )
  }
  const json = JSON.stringify(approved.map((p) => p.tag))
  console.log(json)
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `tags=${json}\n`)
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `pending_major=${pending ? 'true' : 'false'}\n`)
  }
}

/**
 * Splits a plan into the tags that may be cut automatically and the ones a human must approve.
 *
 * Every push to `main` reschedules a release, so the lane batches a wave into one cut instead of
 * one tag per merge. That speed is fine for most of the semver range and wrong for exactly one
 * step: a `major` is irreversible once published, and the two that shipped by accident
 * (`skills-v5.0.0`, `nn-mcp-v1.0.0`) both arrived inside a diff of regenerated artifacts where
 * nobody was reading the version. A `!` in a subject line is a commit-level claim; spending the
 * project's stability promise on it silently is a decision, and the lane does not get to make it.
 *
 * `pending` is reported rather than thrown so the rest of the wave still ships: holding every key
 * because one has a breaking change would rebuild the manual backlog the lane exists to remove.
 *
 * @param {Array<{ key: string, version: string, tag: string }>} plan
 * @param {{ hold?: boolean }} [options] `hold: false` releases without the gate, for a deliberate
 *   call by a maintainer; absent means the gate is on.
 * @returns {{ approved: Array<object>, held: Array<object>, pending: boolean }}
 */
function partitionPlanByApproval(plan, { hold = true } = {}) {
  if (!hold) return { approved: plan, held: [], pending: false }
  const approved = []
  const held = []
  for (const entry of plan) {
    // The major digit is the first component; a 0.x series never spends it (see `bump`).
    if (entry.version.split('.')[0] === '0') approved.push(entry)
    else held.push(entry)
  }
  return { approved, held, pending: held.length > 0 }
}

module.exports = {
  planAutoTags,
  partitionPlanByApproval,
  bump,
  bumpFor,
  readRepoState,
  latestVersion,
  pathspecsFor,
  generatedUnder,
}
