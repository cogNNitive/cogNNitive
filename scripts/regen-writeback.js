'use strict'

/**
 * scripts/regen-writeback.js
 *
 * The `regen` lane's entry point on `main` (`.github/workflows/ci.yml`). Runs the pass that
 * writes back pending versions and regenerates derived artifacts, then proposes the result on
 * the write-back branch — never on `main`, which is the point of the whole lane.
 *
 * Two things happen here and nowhere else:
 *  - the branch push and the pull-request decision, so a second push refreshes the pull request
 *    it already opened instead of failing on "a pull request for this branch already exists";
 *  - the job outputs (`pending`, `branch`), which `auto-tag` reads to decide whether it may tag
 *    yet. See scripts/lib/regen-writeback.js for the contract and why each branch of it exists.
 */

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const {
  WRITE_BACK_BASE,
  WRITE_BACK_BRANCH,
  WRITE_BACK_SUBJECT,
  planPullRequest,
  planWriteBackAutoMerge,
  pullRequestBody,
  regenOutputs,
  writeBack,
  writeBackAuthorRefusal,
} = require('./lib/regen-writeback.js')

/**
 * The repository root, not this file's directory.
 *
 * `run` resolves its script arguments and `writeBack` stages from `cwd`, so both need the root:
 * with `__dirname` the lane asked for `scripts/scripts/release/write-pending-versions.js` and
 * `git add -A` would have staged only what sits under `scripts/`.
 */
const repoRoot = path.resolve(__dirname, '..')
// On Windows npm is a .cmd shim: execFileSync cannot spawn it without a shell (ENOENT/EINVAL).
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'

/**
 * Computes what this write-back merge would release.
 *
 * Deliberately a preview, never the tagging itself: this runs while the branch is being proposed,
 * so a throw has to become text in the body instead of failing the lane. The tagger recomputes
 * the same plan from the same helpers when the merge lands; if the two ever disagree, the tagger
 * is right and this table is the thing that was stale.
 *
 * @returns {{ plan: Array<{key: string, version: string, tag: string}>, latestByKey: Record<string, string|null>, planError: string|null }}
 */
function releasePreview() {
  try {
    const { planAutoTags, readRepoState, latestVersion } = require('./release/plan-auto-tags.js')
    const { tags, commitsSinceTag } = readRepoState(repoRoot)
    const plan = planAutoTags({ tags, commitsSinceTag })
    /** @type {Record<string, string|null>} */
    const latestByKey = {}
    for (const entry of plan) latestByKey[entry.key] = latestVersion(tags, entry.key)
    return { plan, latestByKey, planError: null }
  } catch (error) {
    return { plan: [], latestByKey: {}, planError: (error && error.message) || String(error) }
  }
}

/**
 * Updates an existing write-back pull request's body when the release preview moved.
 *
 * The branch is force-pushed on every run, but the body was written once, at open time, and
 * stayed frozen at the plan of that first run. Re-rendering it here is what keeps the table
 * honest across a wave: a maintainer reading it sees the tags the next merge would cut now.
 *
 * @param {number} number
 * @param {string} body
 */
function refreshPullRequestBody(number, body) {
  gh(['pr', 'edit', String(number), '--body', body])
}

/**
 * Body of the write-back pull request; kept as the constant default for callers that have no
 * plan yet (and for the tests that pin its standing text).
 */
const PULL_REQUEST_BODY = pullRequestBody()

/** Runs a command in the repository, inheriting stdio so its output reaches the CI log. */
function run(command, args) {
  const shell = process.platform === 'win32' && command === npm
  execFileSync(command, args, { cwd: repoRoot, stdio: 'inherit', shell })
}

/**
 * Writes pending versions and regenerates every committed derived artifact.
 *
 * The order matters and is the documented bump flow: the version is written back before the tag
 * exists (version-agreement compares the tag against package.json, and the release copies the
 * tag's tree), and the lockfile is refreshed because it pins each workspace package's version.
 */
function regenerate() {
  run('node', ['scripts/release/write-pending-versions.js'])
  run(npm, ['run', 'sync:versions'])
  run(npm, ['install', '--package-lock-only'])
  run(npm, ['run', 'regen'])
}

/**
 * Runs one `gh` command and returns its trimmed stdout.
 *
 * `GH_TOKEN` comes from the workflow (`secrets.REGEN_PR_TOKEN`), and the token needs
 * `pull-requests: write` for the calls below. `gh` resolves the repository from the checkout.
 *
 * @param {string[]} args
 * @returns {string}
 */
function gh(args) {
  return execFileSync('gh', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

/**
 * The open pull request whose head is `branch`, or null.
 *
 * Read by head branch rather than by title: the title is also the commit subject, so matching on
 * it would find a merged pull request from an earlier cycle just as happily.
 *
 * @param {string} branch
 * @returns {number|null}
 */
function openPullRequestNumber(branch) {
  const raw = gh([
    'pr',
    'list',
    '--head',
    branch,
    '--state',
    'open',
    '--json',
    'number',
    '--limit',
    '1',
  ])
  const parsed = raw === '' ? [] : JSON.parse(raw)
  return Array.isArray(parsed) && parsed.length > 0 ? parsed[0].number : null
}

/**
 * The login the pull request is authored by, or null when it could not be read.
 *
 * The identity is what decides whether the pull request can ever land: one opened with
 * `GITHUB_TOKEN` is authored by `app/github-actions`, and GitHub holds that author's
 * `pull_request` run for approval, so the required checks never report.
 *
 * @param {number} number
 * @returns {string|null}
 */
function pullRequestAuthor(number) {
  const raw = gh(['pr', 'view', String(number), '--json', 'author'])
  if (raw === '') return null
  const parsed = JSON.parse(raw)
  return parsed !== null && parsed.author && typeof parsed.author.login === 'string'
    ? parsed.author.login
    : null
}

/**
 * Arms a merge on the write-back pull request, pinned to the commit whose checks will be read.
 *
 * `--match-head-commit` makes GitHub refuse the merge if the branch moved after this decision,
 * so the commit that lands is the one the idempotence check and the five required checks saw.
 *
 * @param {number} number
 * @param {string|null} sha
 */
function armAutoMerge(number, sha) {
  const args = ['pr', 'merge', String(number), '--auto', '--merge']
  if (typeof sha === 'string' && sha !== '') args.push('--match-head-commit', sha)
  gh(args)
}

/**
 * Opens the write-back pull request and returns its number.
 *
 * A concurrent run can create it between the listing above and this call; GitHub answers that
 * with "a pull request for branch ... already exists", which is the state we wanted, so it is
 * resolved by listing again instead of failing the job. Any other failure still propagates: a
 * pending write-back with no pull request proposing it is exactly the silent stall the lane
 * exists to prevent.
 *
 * @param {string} branch
 * @returns {number|null}
 */
function createPullRequest(branch, body) {
  try {
    gh([
      'pr',
      'create',
      '--base',
      WRITE_BACK_BASE,
      '--head',
      branch,
      '--title',
      WRITE_BACK_SUBJECT,
      '--body',
      body,
    ])
  } catch (error) {
    const existing = openPullRequestNumber(branch)
    if (existing === null) throw error
    return existing
  }
  return openPullRequestNumber(branch)
}

/**
 * Appends the lane's outputs to `$GITHUB_OUTPUT` when running under GitHub Actions.
 *
 * Without the file (a local run) this is a no-op, which keeps the script runnable by hand for
 * the dry run the skill asks for.
 *
 * @param {{ pending: 'true'|'false', branch: string }} outputs
 */
function writeOutputs(outputs) {
  const file = process.env.GITHUB_OUTPUT
  if (file === undefined || file === '') return
  fs.appendFileSync(file, `pending=${outputs.pending}\nbranch=${outputs.branch}\n`)
}

function main() {
  const result = writeBack({
    cwd: repoRoot,
    base: WRITE_BACK_BASE,
    branch: WRITE_BACK_BRANCH,
    regenerate,
    log: (message) => console.log(`regen: ${message}`),
  })

  if (result.status === 'exhausted') {
    console.error(`regen: could not land the write-back after ${result.attempts} attempt(s)`)
    console.error(result.error)
    process.exit(1)
  }

  const hasPending = result.status === 'pushed'
  const outputs = regenOutputs({ hasPending, branch: WRITE_BACK_BRANCH })
  writeOutputs(outputs)

  if (!hasPending) {
    console.log('regen: nothing to write back; auto-tag may plan on this commit')
    return
  }

  // The open pull request is only worth a call when there is something to propose: `skip`
  // answers "no pending change" and "a stale pull request is still open" without one.
  const openNumber = result.replaced === null ? null : openPullRequestNumber(WRITE_BACK_BRANCH)
  const action = planPullRequest({ hasPending, openNumber })

  // The table travels with the pull request from the moment it exists: the merge is the release,
  // so what it cuts has to be readable before somebody merges it.
  const preview = releasePreview()
  const body = pullRequestBody(preview)

  const number = action === 'reuse' ? openNumber : createPullRequest(result.branch, body)
  if (action === 'reuse' && number !== null) refreshPullRequestBody(number, body)

  // The job must not finish green behind a pull request that can never land. A write-back
  // authored by the automation arrives with no checks at all: the ruleset refuses the merge and
  // `auto-tag` waits for it forever. Fail here, naming the credential, instead of reporting a
  // pending write-back as if it were progress.
  const refusal = writeBackAuthorRefusal(number === null ? null : pullRequestAuthor(number))
  if (refusal !== null) {
    console.error(`regen: ${refusal}`)
    process.exit(1)
  }

  console.log(
    `regen: pushed ${result.sha} to ${result.branch}; ` +
      `pull request #${number} ${action === 'reuse' ? 'updated' : 'opened'}`,
  )

  // Arm the merge only after every refusal above: an unlandable pull request is reported as a
  // failure, never handed to auto-merge where it would wait forever. `--match-head-commit` pins
  // the merge to the commit whose checks are green, so a later push to the branch cannot land
  // unnoticed.
  const arming = planWriteBackAutoMerge({ hasPending, planError: preview.planError })
  if (arming.arm && number !== null) {
    armAutoMerge(number, result.sha)
    console.log(`regen: armed --auto --merge on pull request #${number} (${arming.reason})`)
  } else if (number !== null) {
    console.log(`regen: merge not armed: ${arming.reason}`)
  }

  console.log('regen: pending=true; auto-tag is skipped until this pull request lands')
}

main()
