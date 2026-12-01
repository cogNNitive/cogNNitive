#!/usr/bin/env node
'use strict'

/**
 * scripts/release/tested-sha-guard.js
 *
 * Binds `auto-tag` and `publish-web` to the commit their run tested (`GITHUB_SHA`).
 *
 * Runs of `main` overlap: each has its own concurrency group (ci.yml), so a slow run can still
 * be tagging or publishing after a newer merge landed. Both jobs used to fetch `origin/main` and
 * act on whatever tip they found, which is a commit this run's gate never saw. Now they act on
 * `GITHUB_SHA` while it is still the tip, and skip when `main` has moved past it: the newer run
 * gates, tags and publishes that tip itself, and `plan-auto-tags` plans from each key's latest
 * tag, so nothing a skipped run would have shipped is lost.
 *
 * Writes `act=true|false` to `GITHUB_OUTPUT`. Tests: scripts/release/tested-sha-guard.test.js.
 */

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')

/**
 * @param {{ testedSha: string, mainTip: string }} input
 * @returns {{ act: boolean, reason: string }}
 */
function decideTarget({ testedSha, mainTip }) {
  if (!testedSha) throw new Error('tested-sha-guard: the tested SHA (GITHUB_SHA) is unknown')
  if (!mainTip) throw new Error('tested-sha-guard: the tip of main could not be read')
  if (testedSha === mainTip) {
    return { act: true, reason: `main is still at the tested commit ${testedSha.slice(0, 12)}` }
  }
  return {
    act: false,
    reason:
      `main moved from the tested commit ${testedSha.slice(0, 12)} to ${mainTip.slice(0, 12)}; ` +
      'skipping, the run of the newer commit acts on it',
  }
}

function main() {
  const git = (/** @type {string[]} */ args) =>
    execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
  git(['fetch', '--quiet', '--no-tags', 'origin', 'main'])
  const decision = decideTarget({
    testedSha: process.env.GITHUB_SHA || '',
    mainTip: git(['rev-parse', 'FETCH_HEAD']),
  })
  console.log(`tested-sha-guard: ${decision.reason}`)
  if (!decision.act && process.env.GITHUB_ACTIONS) console.log(`::notice::${decision.reason}`)
  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `act=${decision.act}\n`)
  }
}

if (require.main === module) {
  try {
    main()
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    process.exit(1)
  }
}

module.exports = { decideTarget }
