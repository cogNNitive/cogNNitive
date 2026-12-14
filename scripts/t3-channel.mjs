#!/usr/bin/env node
/**
 * t3-channel: what did the orchestrator's emission channel actually do?
 *
 * Reads the T3 Code server trace logs (read-only) and the earlier logs, instead of
 * asking a session to remember. Use it before rewriting a plan over a refusal:
 * `parent_not_active` means "the caller had no live run", not "the target is closed"
 * and not "the server is broken".
 *
 *   node scripts/t3-channel.mjs                 # last 3 rotated logs
 *   node scripts/t3-channel.mjs --all           # every rotated log kept
 *   node scripts/t3-channel.mjs --log <path>    # one file
 *   node scripts/t3-channel.mjs --json          # machine-readable
 */

import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { summarizeTrace } from './lib/t3-trace.mjs'

const argv = process.argv.slice(2)
const json = argv.includes('--json')
const all = argv.includes('--all')
const logIndex = argv.indexOf('--log')
const explicit = logIndex === -1 ? null : argv[logIndex + 1]

function defaultLogDir() {
  return process.env.T3_LOG_DIR ?? join(homedir(), '.t3', 'userdata', 'logs')
}

function traceFiles(dir) {
  if (explicit) return [explicit]
  if (!existsSync(dir)) return []
  const names = readdirSync(dir).filter((name) => /^server\.trace\.ndjson(\.\d+)?$/.test(name))
  const ranked = names.sort((a, b) => {
    const n = (name) => Number(name.split('.').at(-1)) || 0
    return n(a) - n(b)
  })
  return (all ? ranked : ranked.slice(0, 3)).map((name) => join(dir, name))
}

const files = traceFiles(defaultLogDir())
if (files.length === 0) {
  console.error(
    `t3-channel: no server.trace.ndjson* found under ${defaultLogDir()}. Pass --log <path> or set T3_LOG_DIR.`,
  )
  process.exit(2)
}

const rows = files.map((file) => {
  let text = ''
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    text = ''
  }
  return { file, ...summarizeTrace(text) }
})

if (json) {
  console.log(JSON.stringify(rows, null, 2))
  process.exit(0)
}

const total = rows.reduce((sum, row) => sum + row.spans.length, 0)
console.log(`t3-channel: ${total} emission span(s) in ${rows.length} log file(s)`)
for (const row of rows) {
  const refusals = row.spans.filter((span) => span.exit?._tag === 'Failure')
  console.log(`\n${row.file}`)
  console.log(
    `  spans: ${row.spans.length}  refusals: ${refusals.length}  verdict: ${row.last.kind}`,
  )
  console.log(`  ${row.last.summary}`)
  for (const span of refusals) {
    const cause = String(span.exit?.cause ?? '')
      .split('\n')[0]
      .slice(0, 180)
    console.log(`  ! ${span.at ?? '?'}  ${span.name.replace('OrchestratorMcpService.', '')}`)
    console.log(`    ${cause}`)
  }
}
if (total === 0) {
  console.log(
    '\nNo emission was attempted in these logs: a silent log is not proof the channel works.',
  )
}
