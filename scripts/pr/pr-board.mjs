#!/usr/bin/env node
/**
 * scripts/pr/pr-board.mjs
 *
 * Single-source operational board for open PRs:
 *   - Owner thread extracted from PR body (`owner-thread: <id>`)
 *   - Draft / Ready state and mergeable status
 *   - Numeric commits behind `origin/main` (avoids shell string comparisons)
 *   - Check summary strictly for the PR's current head (avoids stale check noise)
 *   - Cross-PR overlap partitioned into hand-written BLOCKING vs generated MECHANICAL
 *
 * Usage:
 *   node scripts/pr/pr-board.mjs [--base origin/main] [--prs <file>] [--json]
 */

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { sharedArtifactLabel, toPosix } = require('../lib/shared-artifacts.js')

const OWNER_RE = /^\s*owner-thread:\s*(\S+)/im

/** @param {string} body */
export function extractOwnerThread(body) {
  if (typeof body !== 'string') return null
  const m = body.match(OWNER_RE)
  return m ? m[1] : null
}

/**
 * Summarizes GitHub statusCheckRollup entries into one clear state.
 * @param {Array<{ status?: string, conclusion?: string|null, state?: string }>} rollup
 * @returns {'SUCCESS'|'FAILURE'|'PENDING'|'NO_CHECKS'}
 */
export function summarizeChecks(rollup) {
  const items = Array.isArray(rollup) ? rollup : []
  if (items.length === 0) return 'NO_CHECKS'
  let hasPending = false
  for (const c of items) {
    const status = String(c.status ?? '').toUpperCase()
    const conclusion = String(c.conclusion ?? c.state ?? '').toUpperCase()
    if (
      conclusion === 'FAILURE' ||
      conclusion === 'ERROR' ||
      conclusion === 'TIMED_OUT' ||
      conclusion === 'ACTION_REQUIRED'
    ) {
      return 'FAILURE'
    }
    if (
      status !== 'COMPLETED' &&
      conclusion !== 'SUCCESS' &&
      conclusion !== 'SKIPPED' &&
      conclusion !== 'NEUTRAL'
    ) {
      hasPending = true
    }
  }
  return hasPending ? 'PENDING' : 'SUCCESS'
}

/**
 * Computes numeric commits behind `base` for a head ref/sha, or null if unreachable locally.
 * @param {string} base
 * @param {string} headRef
 */
export function commitsBehind(base, headRef) {
  try {
    const out = execFileSync('git', ['rev-list', '--count', `${headRef}..${base}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    const n = Number.parseInt(out, 10)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

/**
 * Builds the structured PR board from raw GitHub PR JSON objects.
 * @param {Array<Record<string, any>>} prs
 * @param {{ base?: string, behindFn?: (base: string, head: string) => number|null }} [options]
 */
export function buildPrBoard(prs, { base = 'origin/main', behindFn = commitsBehind } = {}) {
  /** @type {Map<string, number[]>} */
  const handOwners = new Map()
  /** @type {Map<string, number[]>} */
  const genOwners = new Map()

  const normalized = prs.map((pr) => {
    const files = (pr.files ?? []).map((f) => toPosix(typeof f === 'string' ? f : f.path))
    const handWritten = files.filter((p) => sharedArtifactLabel(p) === null)
    const generated = files.filter((p) => sharedArtifactLabel(p) !== null)
    for (const p of handWritten) {
      const list = handOwners.get(p) ?? []
      list.push(pr.number)
      handOwners.set(p, list)
    }
    for (const p of generated) {
      const list = genOwners.get(p) ?? []
      list.push(pr.number)
      genOwners.set(p, list)
    }
    const refToCheck = pr.headRefOid || `origin/${pr.headRefName}`
    return {
      number: pr.number,
      title: pr.title ?? '',
      branch: pr.headRefName ?? '',
      headSha: pr.headRefOid ?? '',
      isDraft: Boolean(pr.isDraft),
      mergeable: pr.mergeable ?? 'UNKNOWN',
      ownerThread: extractOwnerThread(pr.body ?? ''),
      checks: summarizeChecks(pr.statusCheckRollup),
      behindBy: behindFn(base, refToCheck),
      handWrittenCount: handWritten.length,
      generatedCount: generated.length,
    }
  })

  const blockingOverlaps = [...handOwners.entries()]
    .filter(([, nums]) => nums.length > 1)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([file, prNumbers]) => ({ file, prs: prNumbers }))

  const mechanicalOverlaps = [...genOwners.entries()]
    .filter(([, nums]) => nums.length > 1)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([file, prNumbers]) => ({ file, label: sharedArtifactLabel(file), prs: prNumbers }))

  return {
    base,
    prs: normalized.sort((a, b) => a.number - b.number),
    blockingOverlaps,
    mechanicalOverlaps,
  }
}

/** @param {ReturnType<typeof buildPrBoard>} board */
export function formatPrBoard(board) {
  const lines = [`PR Board (base: ${board.base}) — ${board.prs.length} open PR(s)`]
  if (board.prs.length === 0) {
    lines.push('  (no open PRs)')
    return lines.join('\n')
  }
  for (const p of board.prs) {
    const state = p.isDraft ? 'DRAFT' : 'READY'
    const behind = p.behindBy === null ? '?' : `${p.behindBy}`
    const owner = p.ownerThread ?? 'UNOWNED'
    lines.push(
      `  #${p.number} [${state}] ${p.checks} | ${p.mergeable} | behind:${behind} | ` +
        `src:${p.handWrittenCount} gen:${p.generatedCount} | owner:${owner} | ${p.branch}`,
    )
  }
  if (board.blockingOverlaps.length > 0) {
    lines.push('', 'BLOCKING hand-written overlaps:')
    for (const o of board.blockingOverlaps) {
      lines.push(`  - ${o.file} <- ${o.prs.map((n) => `#${n}`).join(', ')}`)
    }
  }
  if (board.mechanicalOverlaps.length > 0) {
    lines.push('', `MECHANICAL generated overlaps: ${board.mechanicalOverlaps.length} path(s)`)
  }
  return lines.join('\n')
}

function main() {
  const argv = process.argv.slice(2)
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('usage: node scripts/pr/pr-board.mjs [--base origin/main] [--prs <file>] [--json]')
    return 0
  }
  const baseIdx = argv.indexOf('--base')
  const base = baseIdx !== -1 && argv[baseIdx + 1] ? argv[baseIdx + 1] : 'origin/main'
  const prsIdx = argv.indexOf('--prs')
  const prsFile = prsIdx !== -1 && argv[prsIdx + 1] ? argv[prsIdx + 1] : null

  const fields =
    'number,title,headRefName,headRefOid,isDraft,mergeable,body,files,statusCheckRollup'
  const raw = prsFile
    ? readFileSync(prsFile, 'utf8')
    : execFileSync('gh', ['pr', 'list', '--state', 'open', '--limit', '100', '--json', fields], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      })
  const board = buildPrBoard(JSON.parse(raw), { base })
  if (argv.includes('--json')) console.log(JSON.stringify(board, null, 2))
  else console.log(formatPrBoard(board))
  return board.blockingOverlaps.length > 0 ? 1 : 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main()
}
