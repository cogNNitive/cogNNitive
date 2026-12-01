/**
 * scripts/preview/report.mjs
 *
 * Filesystem side of the preview report: where images live, and how the JSON report is
 * written. Split from `views.js` so the pure contract (thresholds, names, verdicts) can be
 * tested without touching a disk.
 */

import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'

/** Where captures go when nobody names a directory: inside the gitignored `temp/`. */
export const DEFAULT_OUTPUT_DIR = join('temp', 'preview')

/**
 * Resolves a directory argument against the repository and refuses one inside it.
 *
 * Images are never committed, so the CLI refuses a target the repository would track. `temp/`
 * is the exception: it is in `.gitignore` and is exactly the disposable scratch this repo
 * prescribes.
 *
 * @param {string} value - a CLI path, absolute or relative to the repo root
 * @param {{ repoRoot: string, what: string }} options
 * @returns {string} an absolute path
 * @throws when the path is inside the repository and not under `temp/`
 */
export function resolveOutputDir(value, options) {
  const { repoRoot, what } = options
  const target = isAbsolute(value) ? resolve(value) : resolve(repoRoot, value)
  const inside = relative(repoRoot, target)
  const inRepo = !inside.startsWith('..') && !isAbsolute(inside)
  if (!inRepo) return target
  const first = inside.split(/[\\/]/)[0]
  if (first === 'temp') return target
  throw Object.assign(
    new Error(
      `${what}: refusing to write inside the repository at ${target}. ` +
        'Preview images are never committed: use a directory outside the repository, ' +
        'or `temp/` (already gitignored).',
    ),
    { code: 'PREVIEW_INSIDE_REPO' },
  )
}

/**
 * @param {string} dir
 * @param {object} report - the JSON report `buildReport` produced
 */
export async function writeReport(dir, report) {
  await mkdir(dir, { recursive: true })
  const path = join(dir, 'report.json')
  // `inspection` carries decoded pixel buffers and is not meant for the report file.
  const { entries, ...rest } = report
  const slim = {
    ...rest,
    entries: entries.map(
      ({ name, view, widthKey, width, status, percentDiff, threshold, error, file, diffFile }) => ({
        name,
        view,
        widthKey,
        width,
        status,
        percentDiff,
        threshold,
        error,
        file,
        diffFile,
      }),
    ),
  }
  await writeFile(path, `${JSON.stringify(slim, null, 2)}\n`, 'utf8')
  return path
}

/**
 * @param {string} dir
 * @param {string} file
 * @returns {Promise<Uint8Array>}
 */
export async function readImage(dir, file) {
  const path = join(dir, file)
  if (!existsSync(path)) {
    throw Object.assign(new Error(`no baseline image at ${path}`), { code: 'PREVIEW_NO_BASELINE' })
  }
  return new Uint8Array(await readFile(path))
}

/**
 * @param {string} dir
 */
export async function prepareBaselineDir(dir) {
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
}

/**
 * Path of a file inside `dir`, creating it.
 * @param {string} dir
 * @param {string} file
 * @param {Uint8Array} bytes
 */
export async function writeImage(dir, file, bytes) {
  await mkdir(dirname(join(dir, file)), { recursive: true })
  await writeFile(join(dir, file), bytes)
  return join(dir, file)
}
