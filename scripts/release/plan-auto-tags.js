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
 * - The regen write-back commit is never a trigger, and neither are version mirrors: counting
 *   them makes the release cut itself again. Other generated files inside a key do not count
 *   either, unless the key ships built artifacts (`countsBuiltArtifacts`, today only `skills`):
 *   there a commit that carries a rebuilt bundle is the change, because its sources live outside
 *   every key (#1222).
 * - `blueprints` ships first: assemble-manifest takes each entry's pin from the previous
 *   manifest, so a new blueprint needs its own release before the others. A new skill needs the
 *   opposite, so when the inventory adds a skill (and no blueprint) `skills` ships first, and
 *   is planned even when the skill landed in `manifest/source.yaml` alone (#1228).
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
const { WRITE_BACK_SUBJECT } = require('../lib/regen-writeback.js')
const { parseSemver, compareSemver } = require('../lib/semver.js')
const { parseFocusedYaml } = require('../lib/yaml-parser.js')

const ORDER = ['blueprints', 'skills', 'nn-mcp', 'nn-console']
const SKILLS_FIRST = ['skills', 'blueprints', 'nn-mcp', 'nn-console']
const INVENTORY = 'manifest/source.yaml'

/**
 * The leg order for this plan. A release can only retain an entry the previous manifest already
 * pins, so whichever key introduced a new inventory entry has to publish first. A wave that adds
 * both a skill and a blueprint has no order that works and keeps the default.
 *
 * @param {{ skills?: string[], blueprints?: string[] }} unpinned
 * @returns {string[]}
 */
function legOrder(unpinned) {
  const newSkill = (unpinned.skills ?? []).length > 0
  const newBlueprint = (unpinned.blueprints ?? []).length > 0
  return newSkill && !newBlueprint ? SKILLS_FIRST : ORDER
}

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
 * The generated files whose commits never count as a change of `key`. For most keys that is
 * every generated file under it. A key with `countsBuiltArtifacts` keeps only the version mirrors
 * and its explicit `ignoredRepoPaths` out: its built artifacts are code compiled from sources no
 * key owns, so the commit that carries a rebuild is the only place the change shows up.
 *
 * That is safe from the loop only because the write-back commit is filtered out by identity in
 * `readRepoState`: the lane rewrites `skills-manager.js` whenever nn-core's version moves.
 *
 * @param {string} key
 * @param {string} cwd
 * @returns {string[]}
 */
function untriggeringUnder(key, cwd) {
  const generated = generatedUnder(key, cwd)
  if (!RELEASE_TABLE[key].countsBuiltArtifacts) return generated
  const explicit = RELEASE_TABLE[key].ignoredRepoPaths ?? []
  return generated.filter(
    (p) => explicit.includes(p) || sharedArtifactLabel(p) === 'version metadata',
  )
}

/**
 * True for the regen lane's write-back commit (`scripts/lib/regen-writeback.js`). It carries
 * nothing hand-written — it is the output of the generators on its parent plus the versions this
 * plan derived — so counting it would plan the release that produced it. Matched on the subject
 * the lane writes, which a squash merge keeps as the prefix of its own subject.
 *
 * @param {string} message full commit message
 * @returns {boolean}
 */
function isWriteBack(message) {
  return message.startsWith(WRITE_BACK_SUBJECT)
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
 * `previousVersion` is carried rather than recomputed: the approval gate has to know which major
 * the key is leaving, and re-deriving the latest tag from `tags` inside the partition would be a
 * second reading of the same repository state that can disagree with the one that planned.
 *
 * @param {object} input
 * @param {string[]} input.tags existing release tags
 * @param {Record<string, Array<{ sha: string, message: string }>>} input.commitsSinceTag
 *   commits touching each key since its latest tag
 * @param {{ skills?: string[], blueprints?: string[] }} [input.unpinned] inventory entries the
 *   key's latest release did not carry yet; they decide which leg goes first
 * @returns {Array<{ key: string, version: string, tag: string, previousVersion: string|null }>}
 * @throws {NonConventionalCommitError} when a commit in range has an unreadable subject
 */
/**
 * Historical commits already merged into `main` whose subject bypassed the conventional-commit
 * guard. Rewriting `main` is forbidden, so once one lands between a release tag and `HEAD`,
 * the plan cannot advance until the next tag clears the range. Keyed by full 40-char SHA so
 * no future `wip:` commit is ever exempted by pattern.
 */
const HISTORICAL_SUBJECT_OVERRIDES = Object.freeze({
  '438af672cc4d27a0570e17d821d90cbb8396d6f0':
    'chore(console): relation filter console work carried from the primary checkout',
})

function effectiveCommits(commits) {
  return commits.map((commit) =>
    Object.prototype.hasOwnProperty.call(HISTORICAL_SUBJECT_OVERRIDES, commit.sha)
      ? { ...commit, message: HISTORICAL_SUBJECT_OVERRIDES[commit.sha] }
      : commit,
  )
}

function planAutoTags({ tags, commitsSinceTag, unpinned = {} }) {
  const plan = []
  for (const key of legOrder(unpinned)) {
    const latest = latestVersion(tags, key)
    const rawCommits = commitsSinceTag[key] ?? []
    if (rawCommits.length === 0) continue
    const commits = effectiveCommits(rawCommits)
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
    plan.push({ key, version, tag: `${key}-v${version}`, previousVersion: latest })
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
  const unpinned = {
    skills: unpinnedSince(cwd, tags, 'skills'),
    blueprints: unpinnedSince(cwd, tags, 'blueprints'),
  }
  for (const key of RELEASE_KEYS) {
    const pathspecs = pathspecsFor(key, untriggeringUnder(key, cwd))
    // A skill declared in the inventory is published by the skills leg alone, even when no file
    // under `skills/` moved with it: the inventory commit is that release's change.
    if (key === 'skills' && unpinned.skills.length > 0) pathspecs.push(INVENTORY)
    commitsSinceTag[key] = commitsTouching(cwd, tags, key, pathspecs)
  }
  return { tags, commitsSinceTag, unpinned }
}

/**
 * The commits since `key`'s latest tag that touch `pathspecs`, minus the regen write-back.
 *
 * @param {string} cwd
 * @param {string[]} tags
 * @param {string} key
 * @param {string[]} pathspecs
 * @returns {Array<{ sha: string, message: string }>}
 */
function commitsTouching(cwd, tags, key, pathspecs) {
  const latest = latestVersion(tags, key)
  const range = latest ? [`${key}-v${latest}..HEAD`] : ['HEAD']
  const out = git(
    ['log', '--no-merges', '--format=%H%x00%B%x1e', ...range, '--', ...pathspecs],
    cwd,
  )
  return out
    .split('\x1e')
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const [sha, message] = record.split('\x00')
      return { sha, message: (message ?? '').trim() }
    })
    .filter((c) => !isWriteBack(c.message))
}

/**
 * The `section` entries the inventory declares at HEAD that it did not declare at the key's
 * latest tag. A release pins every entry of its own section that the inventory lists at its tag,
 * so these are exactly the entries no published manifest can retain yet. A key with no tag, or an
 * inventory that did not exist at that tag, reports none: there is nothing to compare with, and
 * the default order stays.
 *
 * @param {string} cwd
 * @param {string[]} tags
 * @param {'skills'|'blueprints'} section
 * @returns {string[]}
 */
function unpinnedSince(cwd, tags, section) {
  const latest = latestVersion(tags, section)
  if (!latest) return []
  const namesAt = (ref) => {
    let text
    try {
      text = git(['show', `${ref}:${INVENTORY}`], cwd)
    } catch {
      return null
    }
    const doc = parseFocusedYaml(text) || {}
    const entries = Array.isArray(doc[section]) ? doc[section] : []
    return entries.map((e) => e && e.name).filter(Boolean)
  }
  const before = namesAt(`${section}-v${latest}`)
  const now = namesAt('HEAD')
  if (!before || !now) return []
  return now.filter((name) => !before.includes(name))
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

  // A `major` is the one irreversible step, so it waits for a human. That means the plan crosses
  // the key's major boundary — not merely that its major digit is above zero. Set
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
 * A `major` here is the *crossing* of the major digit, not the digit being non-zero: `5.1.4` to
 * `5.2.0` is a minor however large the first component is. Reading the planned digit alone held
 * every key already past `1.0.0` forever — run 46299844190 held `skills-v5.2.0` as a "major", and
 * that key could never ship a patch again. `previousVersion` is what the plan carries for exactly
 * this comparison, so the previous tag is never re-derived here.
 *
 * `pending` is reported rather than thrown so the rest of the wave still ships: holding every key
 * because one has a breaking change would rebuild the manual backlog the lane exists to remove.
 *
 * @param {Array<{ key: string, version: string, tag: string, previousVersion?: string|null }>} plan
 * @param {{ hold?: boolean }} [options] `hold: false` releases without the gate, for a deliberate
 *   call by a maintainer; absent means the gate is on.
 * @returns {{ approved: Array<object>, held: Array<object>, pending: boolean }}
 */
function partitionPlanByApproval(plan, { hold = true } = {}) {
  if (!hold) return { approved: plan, held: [], pending: false }
  const approved = []
  const held = []
  for (const entry of plan) {
    if (crossesMajor(entry)) held.push(entry)
    else approved.push(entry)
  }
  return { approved, held, pending: held.length > 0 }
}

/**
 * True when this entry steps over the key's major boundary: the planned major differs from the
 * major of the version it was bumped from.
 *
 * Two cases can never cross. A key's first release has no earlier major, and a `0.x` series never
 * spends the major digit at all — `bump` raises its minor instead — so both stay automatic. That
 * is what keeps `0.64.2 --breaking--> 0.65.0` shipping without a human.
 *
 * @param {{ version: string, previousVersion?: string|null }} entry
 * @returns {boolean}
 */
function crossesMajor(entry) {
  if (!entry.previousVersion) return false
  return entry.version.split('.')[0] !== entry.previousVersion.split('.')[0]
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
