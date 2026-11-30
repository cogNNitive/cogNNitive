#!/usr/bin/env node
/**
 * scripts/preview/cli.mjs
 *
 * The console preview loop: screenshot the console, and diff a later screenshot against that
 * baseline, so a layout change is something you can see before you commit instead of something
 * you discover after.
 *
 *   node scripts/preview/cli.mjs --baseline temp/preview/baseline
 *   node scripts/preview/cli.mjs --diff     temp/preview/baseline
 *
 * Both modes read `scripts/preview/config.json` (or `--config <file>`), capture every declared
 * view at both widths, and exit non-zero on failure: a capture that could not be taken, or a
 * view whose changed-pixel share is above the threshold.
 *
 * Images never enter the repository. `--baseline`/`--diff` refuse a directory inside it except
 * under `temp/`, which is gitignored.
 */

import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { captureViews } from './capture.mjs'
import { composeSideBySide, diffImages, parseThreshold } from './diff.mjs'
import { decodePng, encodePng } from './png.mjs'
import {
  prepareBaselineDir,
  readImage,
  resolveOutputDir,
  writeImage,
  writeReport,
} from './report.mjs'
import { bandFor, buildReport, formatReport, parseConfig, resolveCaptures } from './views.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(HERE, '..', '..')
const DEFAULT_CONFIG = join(HERE, 'config.json')
const DEFAULT_THRESHOLD = 0.05

/**
 * @typedef {object} CliOptions
 * @property {'baseline' | 'diff' | ''} mode - `''` until an argument picks one; `parseArgs`
 *   refuses an empty mode, so a caller holding these options always has a real mode
 * @property {string} dir - absolute output (baseline) or input (diff) directory
 * @property {string} config - absolute path to the config file
 * @property {number} threshold - 0..100, percent of pixels allowed to change
 * @property {'text' | 'json'} format
 * @property {string | null} only - substring filter over view names, for a quick inner loop
 * @property {string | null} artifact - absolute path to the console HTML
 * @property {string | null} executablePath - an explicit Chromium binary
 * @property {boolean} writeDiffs - write a side-by-side PNG per failing view
 */

const USAGE = `Usage: node scripts/preview/cli.mjs [options] <--baseline DIR | --diff DIR>

  --baseline <dir>     capture every view and write it as the baseline
  --diff <dir>         capture every view and compare it with the baseline in <dir>
  --threshold <pct>    percent of changed pixels that still passes (default ${DEFAULT_THRESHOLD})
  --config <file>      view declaration (default scripts/preview/config.json)
  --console <file>     console artifact to capture (overrides the config's "console")
  --only <substring>   capture only the views whose name contains this
  --no-diff-images     do not write side-by-side PNGs for failing views
  --json               print the report as JSON (machine read)
  --chromium <file>    explicit Chromium binary (otherwise Playwright's own)
  --help               this text

Exit code: 0 all captures within threshold, 1 a view failed, 2 the run could not start.
`

/**
 * Parses argv. Pure: no filesystem, no process.exit, so the tests can drive it.
 *
 * @param {string[]} argv - arguments after `node cli.js`
 * @returns {CliOptions & { help?: boolean }}
 * @throws with a message naming the offending argument
 */
export function parseArgs(argv) {
  /** @type {CliOptions & { help?: boolean }} */
  const options = {
    mode: '',
    dir: '',
    config: DEFAULT_CONFIG,
    threshold: DEFAULT_THRESHOLD,
    format: 'text',
    only: null,
    artifact: null,
    executablePath: null,
    writeDiffs: true,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = () => {
      const value = argv[++i]
      if (value === undefined || value.startsWith('--')) {
        throw new Error(`${arg} needs a value`)
      }
      return value
    }
    switch (arg) {
      case '--baseline':
      case '--diff': {
        const value = next()
        const mode = arg === '--baseline' ? 'baseline' : 'diff'
        if (options.mode && options.mode !== mode) {
          throw new Error('--baseline and --diff are exclusive: pick one mode')
        }
        options.mode = mode
        options.dir = value
        break
      }
      case '--threshold':
        options.threshold = parseThreshold(next())
        break
      case '--config':
        options.config = next()
        break
      case '--console':
        options.artifact = next()
        break
      case '--only':
        options.only = next()
        break
      case '--chromium':
        options.executablePath = next()
        break
      case '--no-diff-images':
        options.writeDiffs = false
        break
      case '--json':
        options.format = 'json'
        break
      case '--help':
      case '-h':
        options.help = true
        break
      default:
        throw new Error(`unknown argument: ${arg}`)
    }
  }
  if (!options.help && !options.mode) {
    throw new Error('pick a mode: --baseline <dir> or --diff <dir>')
  }
  return options
}

/**
 * Reads and parses the config file.
 * @param {string} file - absolute path
 * @returns {Promise<import('./views.mjs').PreviewConfig>}
 */
export async function loadConfig(file) {
  if (!existsSync(file)) {
    throw Object.assign(new Error(`preview: no config at ${file}`), { code: 'PREVIEW_NO_CONFIG' })
  }
  const text = await readFile(file, 'utf8')
  let raw
  try {
    raw = JSON.parse(text)
  } catch (error) {
    throw new Error(`preview: ${file} is not valid JSON (${error.message})`)
  }
  return parseConfig(raw)
}

/**
 * Drops the decoded pixels before the report crosses a boundary: a capture is megabytes of
 * RGBA and every consumer that needs it is inside this process.
 *
 * @param {any} report
 */
function stripPixels(report) {
  return {
    ...report,
    entries: report.entries.map(({ base, shot, ...entry }) => {
      void base
      void shot
      return entry
    }),
  }
}

/**
 * Runs one full preview pass.
 *
 * Exported so the acceptance check can drive it, and so the CLI stays a thin shell.
 *
 * @param {CliOptions} options
 * @param {{ repoRoot?: string, log?: (line: string) => void }} [env]
 * @returns {Promise<{ report: any, exitCode: number }>}
 */
export async function runPreview(options, env = {}) {
  const repoRoot = env.repoRoot || REPO_ROOT
  const log = env.log || ((line) => process.stdout.write(`${line}\n`))
  const threshold = options.threshold
  const config = await loadConfig(options.config)
  const artifact = options.artifact
    ? isAbsolute(options.artifact)
      ? options.artifact
      : resolve(repoRoot, options.artifact)
    : resolve(repoRoot, config.console || defaultConsolePath())
  const captures = await filterCaptures(resolveCaptures(config.views), options.only)

  const result = await captureViews({
    artifact,
    config,
    captures,
    executablePath: options.executablePath,
    log: (line) => log(`  capture ${line}`),
  })

  if (options.mode === 'baseline') {
    if (result.some((entry) => !entry.ok)) {
      return finish(options, failedReport('baseline', result, threshold))
    }
    // A baseline is a directory of one run: a stale image from a view nobody captures any more
    // would silently pass forever, so it is replaced rather than merged into.
    await prepareBaselineDir(options.dir)
    const entries = []
    for (const entry of result) {
      await writeImage(options.dir, entry.capture.file, entry.bytes)
      entries.push(entryRecord(entry.capture, { status: 'baseline' }))
    }
    return finish(options, buildReport('baseline', entries, { threshold }))
  }

  const entries = []
  for (const entry of result) {
    if (!entry.ok) {
      entries.push(entryRecord(entry.capture, { status: 'error', error: entry.error }))
      continue
    }
    if (!existsSync(join(options.dir, entry.capture.file))) {
      entries.push(entryRecord(entry.capture, { status: 'missing' }))
      continue
    }
    const baseline = await readImage(options.dir, entry.capture.file)
    let diff
    try {
      diff = await diffImages(baseline, entry.bytes, { decode: decodePng, threshold })
    } catch (error) {
      entries.push(entryRecord(entry.capture, { status: 'error', error: String(error.message) }))
      continue
    }
    const band = bandFor(diff.percentDiff, config.histogram)
    const record = entryRecord(entry.capture, {
      status: diff.percentDiff <= threshold ? 'pass' : 'fail',
      percentDiff: diff.percentDiff,
      threshold,
      band,
      diffPixels: diff.diffPixels,
      totalPixels: diff.totalPixels,
      baseSize: diff.baseSize,
      shotSize: diff.shotSize,
    })
    if (options.writeDiffs && record.status === 'fail') {
      const sideBySide = composeSideBySide(diff)
      record.diffFile = `${entry.capture.file.replace(/\.png$/, '__diff.png')}`
      await writeImage(options.dir, record.diffFile, encodePng(sideBySide))
    }
    entries.push(record)
  }
  return finish(
    options,
    buildReport('diff', entries, { threshold, baseline: options.dir, diffDir: options.dir }),
  )
}

/**
 * Prints the report and writes it beside the images, then turns it into an exit code.
 *
 * @param {CliOptions} options
 * @param {any} report
 */
async function finish(options, report) {
  const stripped = stripPixels(report)
  if (options.format === 'json') {
    process.stdout.write(`${JSON.stringify(stripped, null, 2)}\n`)
  } else {
    process.stdout.write(`${formatReport(stripped, { color: useColor() })}\n`)
  }
  try {
    const reportPath = await writeReport(options.dir, stripped)
    if (options.format !== 'json') process.stdout.write(`report: ${reportPath}\n`)
  } catch (error) {
    process.stderr.write(`preview: could not write the report (${error.message})\n`)
  }
  return { report: stripped, exitCode: stripped.ok ? 0 : 1 }
}

function failedReport(mode, result, threshold) {
  return buildReport(
    mode,
    result.map((entry) =>
      entryRecord(
        entry.capture,
        entry.ok
          ? // The baseline mode drops the run when any capture failed; the others were fine,
            // but nothing is written, so they are reported as not written rather than failed.
            { status: 'missing' }
          : { status: 'error', error: entry.error },
      ),
    ),
    { threshold },
  )
}

/**
 * @param {import('./views.mjs').Capture} capture
 * @param {object} fields
 */
function entryRecord(capture, fields) {
  return {
    name: capture.name,
    view: capture.view.id,
    widthKey: capture.widthKey,
    width: capture.width,
    file: capture.file,
    ...fields,
  }
}

/**
 * @param {import('./views.mjs').Capture[]} captures
 * @param {string | null} only
 */
async function filterCaptures(captures, only) {
  if (!only) return captures
  const needle = only.toLowerCase()
  const kept = captures.filter(
    (capture) =>
      capture.name.toLowerCase().includes(needle) || capture.view.id.toLowerCase().includes(needle),
  )
  if (kept.length === 0) {
    throw new Error(`--only "${only}" matched no declared view`)
  }
  return kept
}

/** The exported console fixture, when the config names no artifact of its own. */
function defaultConsolePath() {
  return join('test', 'fixtures', 'testlab', 'domaiNN_console.html')
}

function useColor() {
  if (process.env.NO_COLOR) return false
  if (process.env.FORCE_COLOR) return true
  return Boolean(process.stdout.isTTY)
}

/**
 * @param {string[]} [argv]
 */
async function main(argv = process.argv.slice(2)) {
  let options
  try {
    options = parseArgs(argv)
  } catch (error) {
    process.stderr.write(`preview: ${error.message}\n\n${USAGE}`)
    return 2
  }
  if (options.help) {
    process.stdout.write(USAGE)
    return 0
  }
  try {
    options.dir = resolveOutputDir(options.dir, { repoRoot: REPO_ROOT, what: options.mode })
  } catch (error) {
    process.stderr.write(`${error.message}\n`)
    return 2
  }
  try {
    const { exitCode } = await runPreview(options)
    return exitCode
  } catch (error) {
    process.stderr.write(`preview: ${error.message}\n`)
    if (error.code === 'PREVIEW_NO_PLAYWRIGHT') {
      process.stderr.write('The pure half of this tool still runs: `node --test test/preview/`.\n')
    }
    return 2
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => {
    process.exitCode = code
  })
}

export { USAGE, DEFAULT_THRESHOLD }
