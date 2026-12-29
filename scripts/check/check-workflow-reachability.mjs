#!/usr/bin/env node
/**
 * scripts/check/check-workflow-reachability.mjs
 *
 * Guards a class of defect that unit tests cannot catch: a step, job or workflow command
 * that exists and whose logic is correct, but that no event can ever make run.
 *
 * Measured 2026-11-29. `auto-tag` gained a `workflow_dispatch` input `allow_major` and
 * `plan-auto-tags.js` honoured it. The job's condition was `github.event_name == 'push'`,
 * so a manual dispatch never reached the plan step: the flag was correct, the script was
 * correct, every unit test was green, and an approved major tag could never be cut. A flag
 * nobody can reach is worse than one that does not exist, because it reads as implemented.
 *
 * The second layer in the same incident: `auto-tag` lists `regen` in `needs`, `regen` is
 * skipped on a manual run, and a skipped `needs` skips its dependants. Admitting the event
 * was not enough; the guard had to opt back in with `always()`.
 *
 * The repo's YAML helper parses frontmatter and stops at the first top-level key, so this
 * guard reads the workflow text itself. Indentation is the structure: a job is a two-space
 * key under `jobs:`, and its `if:`/`needs:` sit at four spaces.
 *
 * Checks per workflow:
 *   R1 a `workflow_dispatch` input read by a job the dispatch event cannot reach;
 *   R2 a push-only job that carries escape-hatch language for a held action;
 *   R3 a job whose `needs` include a dispatch-skipped dependency and which lacks `always()`;
 *   R4 a job that depends on `regen` without requiring `verify` success itself. `regen` is
 *      allowed to run on a `verify` that failed for derived-artifact drift alone, so a
 *      dependant that trusts `regen` instead of the gate would release a red `main`.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const WORKFLOW_DIR = path.join('.github', 'workflows')

/**
 * Splits a workflow into jobs by indentation.
 * @param {string} text
 * @returns {Map<string, string>} job name -> that job's raw block
 */
export function splitJobs(text) {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((l) => /^jobs:\s*$/.test(l))
  if (start === -1) return new Map()
  const jobs = new Map()
  let current = null
  let buffer = []
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i]
    if (/^\S/.test(line) && line.trim() !== '') break // next top-level key
    const m = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line)
    if (m) {
      if (current) jobs.set(current, buffer.join('\n'))
      current = m[1]
      buffer = []
      continue
    }
    if (current) buffer.push(line)
  }
  if (current) jobs.set(current, buffer.join('\n'))
  return jobs
}

/**
 * Reads a scalar job key (`if:`, `needs:`) from a job block, joining a `>-` folded value.
 * @param {string} block
 * @param {string} key
 * @returns {string}
 */
export function jobField(block, key) {
  const lines = block.split(/\r?\n/)
  const idx = lines.findIndex((l) => new RegExp(`^ {4}${key}:`).test(l))
  if (idx === -1) return ''
  const first = lines[idx].replace(new RegExp(`^ {4}${key}:\\s*`), '')
  const folded = /^[>|][-+]?$/.test(first.trim())
  if (!folded) return first.trim()
  const out = []
  for (let i = idx + 1; i < lines.length; i += 1) {
    if (/^ {4}\S/.test(lines[i])) break // next four-space key
    if (lines[i].trim() === '') continue
    out.push(lines[i].trim())
  }
  return out.join(' ')
}

/**
 * True when the job's `if:` lets the given event into the job at all.
 * A positive comparison for the event, or `always()`, counts as admitting it.
 * @param {string} condition
 * @param {string} event
 * @returns {boolean}
 */
export function conditionAdmitsEvent(condition, event) {
  if (!condition) return true
  const text = String(condition).replace(/\s+/g, ' ')
  const hasAlways = /\balways\s*\(\s*\)/.test(text)
  const positive = new RegExp(`event_name\\s*==\\s*'${event}'`).test(text)
  if (/event_name\s*==\s*'push'/.test(text) && !positive && !hasAlways) return false
  return true
}

/**
 * @param {string} repoRoot
 * @returns {{ ok: boolean, checked: number, errors: string[], lines: string[] }}
 */
export function checkWorkflowReachability(repoRoot) {
  const dir = path.join(repoRoot, WORKFLOW_DIR)
  const errors = []
  const lines = []
  let checked = 0

  if (!fs.existsSync(dir)) {
    return {
      ok: true,
      checked: 0,
      errors: [],
      lines: ['No .github/workflows directory; nothing to check.'],
    }
  }

  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8')
    if (!/^\s*(push|workflow_dispatch):\s*$/m.test(raw)) continue
    checked += 1

    const jobs = splitJobs(raw)
    const dispatchInputs = [...raw.matchAll(/^\s{6}([A-Za-z0-9_-]+):\s*$/gm)].map((m) => m[1])
    const declaredInputs = /workflow_dispatch:\s*\n\s+inputs:/m.test(raw) ? dispatchInputs : []
    const readsDispatchInput = (text) =>
      declaredInputs.some((input) => new RegExp(`inputs\\.${input}\\b`).test(text))

    const needsOf = (block) =>
      jobField(block, 'needs')
        .replace(/[[\]']/g, '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    const optsBackIn = (block) => /\balways\s*\(\s*\)/.test(jobField(block, 'if'))
    const dispatchSkips = (dep) =>
      !conditionAdmitsEvent(jobField(jobs.get(dep) || '', 'if'), 'workflow_dispatch')

    for (const [name, block] of jobs) {
      const jobIf = jobField(block, 'if')
      const reachable = conditionAdmitsEvent(jobIf, 'workflow_dispatch')

      if (declaredInputs.length && readsDispatchInput(block)) {
        if (!reachable) {
          errors.push(
            `${file}: job \`${name}\` reads a workflow_dispatch input but its \`if:\` cannot be satisfied by workflow_dispatch, so the input is unreachable`,
          )
        } else {
          for (const dep of needsOf(block)) {
            if (dispatchSkips(dep) && !optsBackIn(block)) {
              errors.push(
                `${file}: job \`${name}\` depends on \`${dep}\`, which workflow_dispatch skips, and does not opt back in with \`always()\`, so the manual run cannot reach it`,
              )
            }
          }
        }
      }

      const claimsEscape = /escape hatch|the lift|allow_major|re-run the workflow/i.test(block)
      if (claimsEscape && !reachable) {
        errors.push(
          `${file}: job \`${name}\` describes a manual escape hatch but its \`if:\` cannot be triggered by workflow_dispatch`,
        )
      }

      // R4: `regen` runs on a `verify` that failed for derived-artifact drift alone. A job
      // that waits for `regen` and does not also require `verify` success would go ahead on a
      // red `main` — a release or a docs publish off the back of a repair, not a gate.
      if (
        needsOf(block).includes('regen') &&
        !/needs\.verify\.result\s*==\s*'success'/.test(jobIf)
      ) {
        errors.push(
          `${file}: job \`${name}\` depends on \`regen\`, which may run on a red derived-artifact-only \`verify\`, ` +
            "and its `if:` does not require `needs.verify.result == 'success'`, so it could proceed on a main the gate rejected",
        )
      }
    }
  }

  if (errors.length) return { ok: false, checked, errors, lines: errors.map((e) => `  - ${e}`) }
  lines.push(
    checked === 0
      ? 'No workflow declares push or workflow_dispatch; nothing to check.'
      : `${checked} workflow(s): every workflow_dispatch input is reachable from a job the event can start.`,
  )
  return { ok: true, checked, errors, lines }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
) {
  const res = checkWorkflowReachability(path.resolve(here, '..', '..'))
  for (const line of res.lines) console.log(line)
  process.exit(res.ok ? 0 : 1)
}
