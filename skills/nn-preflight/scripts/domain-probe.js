#!/usr/bin/env node
/**
 * Domain State Probe
 *
 * Fast, deterministic local inspection of workspace state:
 * - Knowledge documents count & listing in kNNowledge/
 * - Pending unnormalized sources in sources/ (sha256-verified)
 * - Attached and workspace procedures
 * - Run radar: open, paused, waiting runs and queued requests
 * - Preflight check status with --workspace-dir and bounded offline runtime
 */

const fs = require('fs')
const path = require('path')
const { runCheck, scanWorkspaceSources } = require('./preflight-check')
const { frontmatterBlock } = require('./lib/yaml-lite')

/** A changeset in one of these states is skipped, as `import_console` skips it. */
const INACTIVE_CHANGESET_STATUS = /^status:\s*['"]?(?:withdrawn|superseded|rejected)['"]?\s*$/m

/**
 * The `key:: value` fields of each `## NN <heading>` block of a document, by block heading.
 * @param {string} markdown
 * @param {string} heading e.g. 'Step Run'
 * @returns {Record<string, string>[]}
 */
function blocksOf(markdown, heading) {
  const out = []
  const parts = markdown.split(new RegExp(`^## NN ${heading}: `, 'm')).slice(1)
  for (const raw of parts) {
    const body = raw.split(/^#{1,2} /m)[0] || raw
    /** @type {Record<string, string>} */
    const fields = {}
    for (const line of body.split(/\r?\n/).slice(1)) {
      const m = /^([a-z_]+):: (.*)$/.exec(line.trim())
      if (m) fields[m[1]] = m[2]
    }
    out.push(fields)
  }
  return out
}

/**
 * The run radar: what is open, waiting on a person or queued by one, read from the run
 * documents under `runs/` and the run requests a direct console save filed under
 * `changes/`. A hint for the front controller only: the authoritative state of a run is
 * `procedure_state` (it also reports a `drifted` run, which a file read cannot).
 * @param {string} workspaceDir
 */
function scanRuns(workspaceDir) {
  const radar = {
    open_count: 0,
    paused_count: 0,
    waiting_count: 0,
    pending_requests: 0,
    filed_run_requests: 0,
    items: [],
  }
  const runsDir = path.join(workspaceDir, 'runs')
  try {
    if (fs.existsSync(runsDir)) {
      for (const entry of fs
        .readdirSync(runsDir, { withFileTypes: true })
        .sort((a, b) => (a.name < b.name ? -1 : 1))) {
        if (!entry.isDirectory()) continue
        const dir = path.join(runsDir, entry.name)
        const file = fs.readdirSync(dir).find((f) => f.endsWith('_runs_NN.md'))
        if (!file) continue
        const markdown = fs.readFileSync(path.join(dir, file), 'utf8')
        const header = blocksOf(markdown, 'Procedure Run')[0] || {}
        const status = header.status || 'open'
        const pending = blocksOf(markdown, 'Step Request').filter(
          (r) => r.status === 'pending',
        ).length
        radar.pending_requests += pending
        if (status !== 'open' && status !== 'paused') continue
        const waiting = blocksOf(markdown, 'Step Run').filter((s) => s.status === 'waiting').length
        if (status === 'open') radar.open_count++
        else radar.paused_count++
        if (status === 'open' && waiting > 0) radar.waiting_count++
        radar.items.push({
          run: header.slug || entry.name,
          procedure: header.procedure || '',
          status,
          waiting_steps: waiting,
          pending_requests: pending,
        })
      }
    }
  } catch {
    // An unreadable runs/ folder reads as no runs: the runner tools stay authoritative.
  }
  try {
    const changesDir = path.join(workspaceDir, 'changes')
    if (fs.existsSync(changesDir)) {
      for (const name of fs.readdirSync(changesDir).filter((n) => n.endsWith('_changes_NN.md'))) {
        const markdown = fs.readFileSync(path.join(changesDir, name), 'utf8')
        const fm = frontmatterBlock(markdown.trimStart())
        if (fm !== null && INACTIVE_CHANGESET_STATUS.test(fm)) continue
        radar.filed_run_requests += (markdown.match(/^## NN Run Request: /gm) || []).length
      }
    }
  } catch {
    // Same rule: an unreadable changes/ folder contributes nothing.
  }
  return radar
}

/**
 * Runs a deterministic probe against the target workspace directory.
 * @param {object} [options={}]
 * @param {string} [options.workspaceDir='.']
 * @param {boolean} [options.skipPreflight=false]
 * @param {boolean} [options.offline=true]
 * @returns {Promise<object>}
 */
async function runProbe(options = {}) {
  const workspaceDir = path.resolve(options.workspaceDir || '.')
  const isOffline = options.offline !== undefined ? options.offline : true

  // 1. Knowledge items count in canonical kNNowledge/
  const knowledgeDir = path.join(workspaceDir, 'kNNowledge')
  let knowledgeItems = []
  if (fs.existsSync(knowledgeDir)) {
    try {
      knowledgeItems = fs
        .readdirSync(knowledgeDir)
        .filter((f) => f.endsWith('.md') && !f.startsWith('.'))
    } catch {
      knowledgeItems = []
    }
  }

  // 2. Pending sources count (unnormalized raw files or hash mismatches)
  let pendingCount = 0
  /** @type {{ total: number, normalized: number, unnormalized: number } | undefined} */
  let sourceSummary
  try {
    const srcAudit = scanWorkspaceSources(workspaceDir)
    pendingCount = srcAudit.unnormalized !== undefined ? srcAudit.unnormalized : 0
    sourceSummary = {
      total: srcAudit.total || 0,
      normalized: srcAudit.normalized || 0,
      unnormalized: srcAudit.unnormalized || 0,
    }
  } catch {
    pendingCount = 0
  }

  // 3. Procedures count
  let domainProceduresCount = 0
  const procDir = path.join(workspaceDir, 'procedures')
  if (fs.existsSync(procDir)) {
    try {
      domainProceduresCount = fs
        .readdirSync(procDir)
        .filter((f) => f.endsWith('.md') && !f.startsWith('.')).length
    } catch {
      domainProceduresCount = 0
    }
  }

  let blueprintProceduresCount = 0
  const specDir = path.join(workspaceDir, 'specs', 'bluepriNNts')
  if (fs.existsSync(specDir)) {
    const countMd = (dir) =>
      fs.existsSync(dir)
        ? fs.readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('.')).length
        : 0
    try {
      for (const bp of fs.readdirSync(specDir, { withFileTypes: true })) {
        if (!bp.isDirectory()) continue
        const bpDir = path.join(specDir, bp.name)
        blueprintProceduresCount += countMd(path.join(bpDir, 'procedures'))
        for (const sub of fs.readdirSync(bpDir, { withFileTypes: true })) {
          if (sub.isDirectory() && /^V_\d+-\d+-\d+$/.test(sub.name)) {
            blueprintProceduresCount += countMd(path.join(bpDir, sub.name, 'procedures'))
          }
        }
      }
    } catch {
      blueprintProceduresCount = 0
    }
  }

  // 4. Preflight check
  let preflightRes = { status: 'ok', exitCode: 0, warnings: [] }
  if (!options.skipPreflight) {
    try {
      const p = await runCheck({
        workspaceDir,
        json: true,
        offline: isOffline,
      })
      const warningItems = (p.items || []).filter(
        (d) =>
          d.status === 'WARN' ||
          d.status === 'ACTION_REQUIRED' ||
          d.status === 'warning' ||
          d.status === 'blocker' ||
          d.status === 'unnormalized' ||
          d.status === 'stale' ||
          d.status === 'dangling' ||
          d.status === 'invalid' ||
          d.status === 'behind' ||
          d.status === 'missing' ||
          d.status === 'update-available' ||
          d.status === 'outdated',
      )
      preflightRes = {
        status: p.status,
        exitCode: p.exitCode,
        warnings: warningItems,
      }
      if (p.summary && p.summary.sourcesUnnormalized !== undefined) {
        pendingCount = p.summary.sourcesUnnormalized
      }
    } catch (e) {
      preflightRes = {
        status: 'ERROR',
        exitCode: 2,
        warnings: [{ message: e.message }],
      }
    }
  }

  return {
    version: '1.0.0',
    preflight: preflightRes,
    knowledge: {
      count: knowledgeItems.length,
      items: knowledgeItems,
    },
    sources: {
      pending_count: pendingCount,
      summary: sourceSummary,
    },
    procedures: {
      domain_count: domainProceduresCount,
      blueprint_count: blueprintProceduresCount,
    },
    runs: scanRuns(workspaceDir),
  }
}

async function main() {
  const args = process.argv.slice(2)
  const getArg = (flag) => {
    const idx = args.indexOf(flag)
    return idx !== -1 && idx + 1 < args.length ? args[idx + 1] : null
  }
  const isJson = args.includes('--json')
  const skipPreflight = args.includes('--skip-preflight')
  const isOffline = !args.includes('--online')
  const workspaceDir = getArg('--workspace-dir') || '.'

  try {
    const result = await runProbe({ workspaceDir, skipPreflight, offline: isOffline })
    if (isJson) {
      console.log(JSON.stringify(result, null, 2))
    } else {
      console.log(`\n=== Domain State Probe ===`)
      console.log(`Preflight: ${result.preflight.status} (exit ${result.preflight.exitCode})`)
      if (result.preflight.warnings.length > 0) {
        console.log(`Warnings (${result.preflight.warnings.length}):`)
        result.preflight.warnings.forEach((w) => {
          console.log(
            `  - [${w.status || 'WARN'}] ${w.name || w.type || ''}: ${w.detail || w.message || ''}`,
          )
        })
      }
      console.log(`Knowledge count: ${result.knowledge.count}`)
      console.log(`Pending sources: ${result.sources.pending_count}`)
      console.log(
        `Procedures (domain/blueprint): ${result.procedures.domain_count}/${result.procedures.blueprint_count}`,
      )
      console.log(
        `Runs (open/paused/waiting on a person): ${result.runs.open_count}/${result.runs.paused_count}/${result.runs.waiting_count}; pending requests: ${result.runs.pending_requests}; filed run requests: ${result.runs.filed_run_requests}`,
      )
    }
    process.exit(result.preflight.exitCode === 0 ? 0 : 1)
  } catch (err) {
    if (isJson) {
      console.log(JSON.stringify({ status: 'ERROR', error: err.message, exitCode: 2 }))
    } else {
      console.error(`Domain probe error: ${err.message}`)
    }
    process.exit(2)
  }
}

if (require.main === module) {
  main()
}

module.exports = { runProbe, scanRuns }
