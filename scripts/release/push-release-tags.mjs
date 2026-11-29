#!/usr/bin/env node

/**
 * scripts/release/push-release-tags.mjs
 *
 * The tag step of the `auto-tag` job. It replaces the inline `bash -e` loop that
 * pushed the planned tags one at a time (#725): a single rejected push aborted the
 * loop, the job failed, and the `release` job that `needs` it was skipped — so a
 * commit could end up with some tags created, no release published, and a green run
 * after a `--failed` rerun.
 *
 * The contract:
 *
 *   1. ONE `git push --atomic`: either every planned tag lands or none does, so a
 *      rejection leaves a retryable state instead of a half-tagged commit.
 *   2. An existing tag that already points at this commit is SUCCESS, not a
 *      conflict, so re-running the job (or the step) is safe.
 *   3. An existing tag at another commit is a hard failure: a published tag is never
 *      moved or deleted.
 *   4. A bounded retry covers a transient remote rejection; after the last attempt
 *      the step fails and names the manual recovery.
 *
 * Inputs, all environment (the workflow passes the plan output through):
 *   TAGS                     JSON array of tag names to create
 *   RELEASE_TARGET_SHA       commit the tags point at. This is NOT `GITHUB_SHA`: a step
 *                            cannot override a default variable, so `env: GITHUB_SHA:` is
 *                            silently ignored and the tags would point at the merge commit
 *                            while the write-back lane's regenerated commit sits one ahead.
 *   GITHUB_SHA               fallback, for a run with no regeneration commit
 *   GITHUB_STEP_SUMMARY      optional file to append the summary lines to
 *   PUSH_RELEASE_TAGS_ATTEMPTS / PUSH_RELEASE_TAGS_DELAY_MS   test seams
 *   PUSH_RELEASE_TAGS_DRY_RUN   '1' evaluates the batch and reports, creates and pushes nothing
 *
 * Usage:
 *   TAGS='["nn-mcp-v0.39.0"]' RELEASE_TARGET_SHA=$(git rev-parse HEAD) node scripts/release/push-release-tags.mjs
 *
 *   Rehearse the same batch without touching any ref:
 *   TAGS='["nn-mcp-v0.39.0"]' RELEASE_TARGET_SHA=$(git rev-parse HEAD) \
 *     PUSH_RELEASE_TAGS_DRY_RUN=1 node scripts/release/push-release-tags.mjs
 */

import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'

const ATTEMPTS = Math.max(1, Number(process.env.PUSH_RELEASE_TAGS_ATTEMPTS ?? '3'))
const DELAY_MS = Math.max(0, Number(process.env.PUSH_RELEASE_TAGS_DELAY_MS ?? '15000'))

/** The identity an annotated tag is created with; the runner has no global one. */
const TAG_IDENTITY = [
  '-c',
  'user.name=github-actions[bot]',
  '-c',
  'user.email=41898282+github-actions[bot]@users.noreply.github.com',
]

/** Runs git and returns stdout. Throws with stdout/stderr attached on failure. */
function git(args) {
  return execFileSync('git', args, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] })
}

/** Runs git, returning `{ ok, out }` instead of throwing. */
function tryGit(args) {
  try {
    return { ok: true, out: git(args) }
  } catch (error) {
    const out = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim()
    return { ok: false, out }
  }
}

function sleep(ms) {
  if (ms <= 0) return
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function summary(line) {
  const file = process.env.GITHUB_STEP_SUMMARY
  if (file) {
    try {
      appendFileSync(file, `${line}\n`)
      return
    } catch {
      // Fall through to stdout: a missing summary file must not fail the release.
    }
  }
  console.log(line)
}

/**
 * The commit a tag points at on the remote, or null when the tag does not exist
 * there. An annotated tag lists a peeled `^{}` line with the commit; a lightweight
 * tag lists only the plain ref, which is already the commit.
 */
function remoteTagCommit(tag) {
  const res = tryGit(['ls-remote', 'origin', `refs/tags/${tag}`, `refs/tags/${tag}^{}`])
  if (!res.ok) return { error: res.out }
  let plain = null
  let peeled = null
  for (const line of res.out.split('\n')) {
    const [sha, ref] = line.trim().split('\t')
    if (!sha || !ref) continue
    if (ref.endsWith('^{}')) peeled = sha
    else plain = sha
  }
  return { commit: peeled ?? plain }
}

function fail(message) {
  console.error(`push-release-tags: ${message}`)
  process.exit(1)
}

/** `process.exit` is not typed `never`, so callers that narrow on it need this. */
function failNever(message) {
  fail(message)
  throw new Error('unreachable')
}

/**
 * @typedef {{ tag: string, action: 'create'|'exists' }} TagAction
 * @typedef {{ ok: true, actions: TagAction[] } | { ok: false, reason: string }} TagVerdict
 */

/**
 * Decides what each planned tag will do, WITHOUT creating or pushing anything.
 *
 * This is the half of the step that can be wrong in a way nobody notices: it reads the remote
 * refs and decides create / already-here / conflict. Every check that can refuse a batch lives
 * here, so a dry run exercises exactly the refusals the real run would hit — a dry run that
 * skipped the checks would report success on a batch that is about to fail, which is worse than
 * having no dry run at all.
 *
 * `remoteTagCommit` is the only I/O, and it is a read (`git ls-remote`). Nothing here creates a
 * tag, writes a ref, or pushes: that is `main`'s job, after this returns clean.
 *
 * @param {{ tags: string[], sha: string }} input
 * @param {(tag: string) => { commit?: string|null, error?: string }} readRemote
 * @returns {TagVerdict}
 */
export function evaluateTags({ tags, sha }, readRemote) {
  /** @type {TagAction[]} */
  const actions = []
  for (const tag of tags) {
    const { commit, error } = readRemote(tag)
    if (error) {
      return { ok: false, reason: `could not read refs/tags/${tag} from origin: ${error}` }
    }
    if (commit) {
      if (commit !== sha) {
        return {
          ok: false,
          reason:
            `refs/tags/${tag} already exists at ${commit}, not at ${sha}; ` +
            'a published tag is never moved (delete it by hand only if it is certainly wrong)',
        }
      }
      // Already at this commit: the tag lands, it is just already there. Successful, not a
      // conflict, which is what makes a re-run safe.
      actions.push({ tag, action: 'exists' })
      continue
    }
    actions.push({ tag, action: 'create' })
  }
  return { ok: true, actions }
}

/**
 * Renders the dry-run report. Deliberately different from the real summary, in the first word
 * and in the footer: a step summary is the maintainer's only window into a release, and a
 * dry run that reads like a real one is a trap.
 *
 * @param {{ tags: string[], sha: string }} input
 * @param {ReturnType<typeof evaluateTags>} verdict
 * @returns {string[]}
 */
export function dryRunReport({ tags, sha }, verdict) {
  const lines = ['', '### DRY RUN — no tag was created or pushed', '']
  if (verdict.ok === false) {
    lines.push(
      `The real run would FAIL, before creating anything:`,
      '',
      '```',
      verdict.reason,
      '```',
    )
    return lines
  }
  const creates = verdict.actions.filter((a) => a.action === 'create')
  const exists = verdict.actions.filter((a) => a.action === 'exists')
  lines.push(`${tags.length} planned tag(s) at \`${sha}\`:`, '')
  for (const a of verdict.actions) {
    lines.push(
      `- \`${a.tag}\` — ${a.action === 'create' ? 'would be created' : 'already at this commit'}`,
    )
  }
  if (creates.length > 0) {
    lines.push('', `The real run would push ${creates.length} new tag(s) atomically.`)
  }
  if (exists.length > 0) {
    lines.push(``, `${exists.length} tag(s) already exist here; the real run is a no-op for them.`)
  }
  lines.push('', '**This run did not tag.** Release with the same plan and `dry_run` off.')
  return lines
}

function recoveryHint() {
  console.error(
    'push-release-tags: nothing was tagged - the push is atomic, so rerunning this job is safe.',
  )
  console.error('push-release-tags: recovery:')
  console.error(
    '  gh run rerun <run-id>   (re-runs the whole run, so the release matrix is evaluated again)',
  )
  console.error(
    '  gh workflow run release.yml --ref main -f tag=<tag> -f publish=true   (one tag at a time)',
  )
}

function main() {
  let tags
  try {
    tags = JSON.parse(process.env.TAGS ?? '[]')
  } catch (error) {
    fail(`TAGS is not valid JSON: ${error.message}`)
  }
  if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string' || tag.trim() === '')) {
    fail('TAGS must be a JSON array of tag names')
  }
  if (tags.length === 0) {
    console.log('push-release-tags: nothing to tag')
    return
  }

  const sha = (process.env.RELEASE_TARGET_SHA ?? process.env.GITHUB_SHA ?? '').trim()
  if (!sha) fail('RELEASE_TARGET_SHA (or GITHUB_SHA) is not set')

  // The dry run evaluates the batch, refusals included, and then stops. It is the whole point
  // that it runs the same `evaluateTags` the real path runs: a dry run with its own weaker
  // checks would report success on a batch that is about to fail.
  const dryRun = process.env.PUSH_RELEASE_TAGS_DRY_RUN === '1'
  const verdict = evaluateTags({ tags, sha }, remoteTagCommit)

  if (dryRun) {
    const lines = dryRunReport({ tags, sha }, verdict)
    for (const line of lines) console.log(`push-release-tags: ${line}`)
    for (const line of lines) summary(line)
    // A dry run reports a refusal as a success of the dry run: the job is telling you what the
    // real run would do, and "the real run would fail" is a useful, correctly-completed answer.
    // Failing here would make the rehearsal itself red and hide the report behind a red X.
    if (verdict.ok === false) {
      console.error(`push-release-tags: DRY RUN — the real run would fail: ${verdict.reason}`)
    }
    return
  }

  if (verdict.ok === false) {
    recoveryHint()
    failNever(verdict.reason)
  }

  // Only the tags that do not exist yet are created locally; `exists` means it is already at
  // this commit, so there is nothing to push for it.
  const refs = []
  const actions = /** @type {TagAction[]} */ (verdict.ok === false ? [] : verdict.actions)
  for (const { tag, action } of actions) {
    if (action === 'exists') continue
    // A retry in the same job already created the local tag: reuse it.
    if (!tryGit(['rev-parse', '-q', '--verify', `refs/tags/${tag}`]).ok) {
      const created = tryGit([...TAG_IDENTITY, 'tag', '-a', tag, '-m', `release: ${tag}`, sha])
      if (!created.ok) {
        recoveryHint()
        fail(`could not create the local tag ${tag}: ${created.out}`)
      }
    }
    refs.push(`refs/tags/${tag}`)
  }

  if (refs.length > 0) {
    let lastError = ''
    let pushed = false
    for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
      const res = tryGit(['push', '--atomic', 'origin', ...refs])
      if (res.ok) {
        pushed = true
        break
      }
      lastError = res.out
      if (attempt < ATTEMPTS) {
        console.error(
          `push-release-tags: attempt ${attempt}/${ATTEMPTS} failed, retrying in ${DELAY_MS}ms: ${lastError}`,
        )
        sleep(DELAY_MS * attempt)
      }
    }
    if (!pushed) {
      recoveryHint()
      fail(`could not push the release tags after ${ATTEMPTS} attempt(s): ${lastError}`)
    }
  }

  for (const tag of tags) summary(`- \`${tag}\``)
}

main()
