/**
 * scripts/preview/views.mjs
 *
 * Pure view resolution and report rendering for the console preview loop. Everything here is
 * data in, data out: no filesystem, no browser. The config file, the declared views and the
 * capture list all pass through these functions, which is what
 * `test/preview/preview-views.test.mjs` exercises.
 */

/** The two widths every declared view is captured at, in capture order. */
export const WIDTHS = Object.freeze([
  { key: 'narrow', width: 760 },
  { key: 'wide', width: 1440 },
])

/**
 * Default severity bands: how much change is `ok`, `warn` or `fail` below the hard threshold.
 * The report answers "how bad" as a band, so a small preview run does not need a second tool.
 */
/** @type {ReadonlyArray<HistogramBin>} */
export const DEFAULT_HISTOGRAM = Object.freeze([
  { from: 0, to: 0.05, level: 'ok' },
  { from: 0.05, to: 0.5, level: 'warn' },
  { from: 0.5, to: Infinity, level: 'fail' },
])

/**
 * @typedef {object} HistogramBin
 * @property {number} from - inclusive start
 * @property {number} to - exclusive end, `Infinity` for the last bin
 * @property {string} level - `ok`, `warn` or `fail`
 */

/**
 * @typedef {object} ViewSpec
 * @property {string} id - the `#nn-view-tabs` token (`domain`, `explorer`, `matrices`...)
 * @property {string} [title] - the button's label, as this console renders it today
 * @property {string | null} [tab] - the `[data-tab]` button clicked after boot; omitted means
 *   the tab with this `id`. `null` means the landing view: whatever the artifact opens on.
 * @property {string[] | null} [ready] - selectors that must exist after the view is shown.
 *   `null` narrows the check to the non-blank body, for a view this console version does not
 *   draw a selector for.
 * @property {string} [open] - a selector clicked once after the tab is active, for a view that
 *   draws its content only after a choice (the procedure runner needs a run opened). It is
 *   clicked before `ready` is awaited, so the readiness marker can be content that choice draws.
 * @property {string} [harness] - `PANEL` when the view belongs to the exporter, which owns its
 *   panel: the harness then skips the unknown-token check for it.
 * @property {string} [note] - why this view is captured
 */

/**
 * @typedef {object} PreviewConfig
 * @property {string} [console] - repo-relative path (or absolute) to the console artifact
 * @property {'inline' | 'file'} [fixture] - `file` inlines the artifact's own local CSS
 * @property {number} [minHeight] - page height floor applied to each wide capture (default 900)
 * @property {{ deviceScaleFactor?: number }} [browser]
 * @property {HistogramBin[]} [histogram] - severity bands for the terminal summary
 * @property {ViewSpec[]} views
 */

/**
 * @typedef {object} Capture
 * @property {ViewSpec} view
 * @property {string} widthKey - `narrow` or `wide`
 * @property {number} width
 * @property {string} name - `<view>-<widthKey>`
 * @property {string} file - `<view>__<widthKey>.png`
 */

/**
 * Reads and validates the preview config.
 *
 * @param {unknown} raw - parsed JSON
 * @returns {PreviewConfig}
 * @throws when the document is not an object, names no views, or a view is incomplete
 */
export function parseConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('preview config: expected a JSON object at the top level')
  }
  /** @type {Record<string, any>} */
  const document = raw
  const views = document.views
  if (!Array.isArray(views) || views.length === 0) {
    throw new Error('preview config: "views" must be a non-empty array of view declarations')
  }
  const seen = new Set()
  const parsed = views.map((spec, index) => {
    if (!spec || typeof spec !== 'object') {
      throw new Error(`preview config: views[${index}] must be an object`)
    }
    const id = typeof spec.id === 'string' ? spec.id.trim() : ''
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
      throw new Error(
        `preview config: views[${index}].id must be a lowercase slug, got ${JSON.stringify(spec.id)}`,
      )
    }
    if (seen.has(id)) throw new Error(`preview config: duplicate view id "${id}"`)
    seen.add(id)
    if (spec.ready !== undefined && spec.ready !== null) {
      if (!Array.isArray(spec.ready) || spec.ready.some((s) => typeof s !== 'string' || !s)) {
        throw new Error(`preview config: views[${index}].ready must be an array of selectors`)
      }
    }
    if (spec.tab !== undefined && spec.tab !== null && typeof spec.tab !== 'string') {
      throw new Error(`preview config: views[${index}].tab must be a string or null`)
    }
    if (spec.open !== undefined && (typeof spec.open !== 'string' || !spec.open)) {
      throw new Error(`preview config: views[${index}].open must be a non-empty selector`)
    }
    if (spec.harness !== undefined && spec.harness !== 'PANEL') {
      throw new Error(`preview config: views[${index}].harness must be "PANEL" when set`)
    }
    return {
      id,
      title: typeof spec.title === 'string' ? spec.title : undefined,
      tab: spec.tab === undefined ? id : spec.tab,
      ready: spec.ready === null ? null : spec.ready || [],
      open: typeof spec.open === 'string' ? spec.open : undefined,
      harness: spec.harness === 'PANEL' ? 'PANEL' : undefined,
      note: typeof spec.note === 'string' ? spec.note : undefined,
    }
  })
  const browser = document.browser && typeof document.browser === 'object' ? document.browser : {}
  const deviceScaleFactor =
    Number.isFinite(browser.deviceScaleFactor) && browser.deviceScaleFactor > 0
      ? browser.deviceScaleFactor
      : 1
  return {
    console:
      typeof document.console === 'string' && document.console ? document.console : undefined,
    fixture: document.fixture === 'file' ? 'file' : 'inline',
    minHeight:
      Number.isFinite(document.minHeight) && document.minHeight > 0
        ? Math.round(document.minHeight)
        : 900,
    browser: { deviceScaleFactor },
    histogram: parseHistogram(document.histogram),
    views: parsed,
  }
}

/**
 * Validates the optional severity bands; `DEFAULT_HISTOGRAM` when absent.
 *
 * @param {unknown} raw
 * @returns {HistogramBin[]}
 */
export function parseHistogram(raw) {
  if (raw === undefined) return (DEFAULT_HISTOGRAM || []).map((bin) => ({ ...bin }))
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('preview config: "histogram" must be a non-empty array of bands')
  }
  const bins = raw.map((bin, index) => {
    if (!bin || typeof bin !== 'object') {
      throw new Error(`preview config: histogram[${index}] must be an object`)
    }
    /** @type {Record<string, any>} */
    const band = bin
    const from = Number(band.from)
    const to =
      band.to === null || band.to === undefined || band.to === 'Infinity'
        ? Infinity
        : Number(band.to)
    if (!Number.isFinite(from) || from < 0) {
      throw new Error(`preview config: histogram[${index}].from must be a number >= 0`)
    }
    if (!(to === Infinity || (Number.isFinite(to) && to > from))) {
      throw new Error(`preview config: histogram[${index}].to must be above "from"`)
    }
    if (!['ok', 'warn', 'fail'].includes(band.level)) {
      throw new Error(`preview config: histogram[${index}].level must be ok, warn or fail`)
    }
    return { from, to, level: band.level }
  })
  return bins.sort((a, b) => a.from - b.from)
}

/**
 * Turns the declared views into the capture list: one entry per view and width.
 *
 * The filename is stable and carries both keys, so a baseline directory and a diff run agree on
 * names without a manifest.
 *
 * @param {ViewSpec[]} views
 * @param {{ widths?: { key: string, width: number }[] }} [options]
 * @returns {Capture[]}
 */
export function resolveCaptures(views, options = {}) {
  if (!Array.isArray(views)) throw new Error('resolveCaptures needs an array of views')
  const widths = options.widths || WIDTHS
  const captures = []
  for (const view of views) {
    const id = typeof view === 'string' ? view : view && view.id
    if (!id) throw new Error('resolveCaptures: every view needs an id')
    const spec = typeof view === 'string' ? { id, tab: id } : view
    for (const { key, width } of widths) {
      captures.push({
        view: spec,
        widthKey: key,
        width,
        name: `${id}-${key}`,
        // `__` keeps the view id and the width key separable in a filename.
        file: `${id}__${key}.png`,
      })
    }
  }
  return captures
}

/**
 * The severity band a change falls into, by the config's own histogram.
 *
 * @param {number} percentDiff
 * @param {HistogramBin[]} histogram
 * @returns {string} `ok`, `warn` or `fail`; `unknown` when no band covers the value
 */
export function bandFor(
  percentDiff,
  histogram = /** @type {HistogramBin[]} */ (DEFAULT_HISTOGRAM),
) {
  for (const bin of histogram) {
    const below = bin.to === Infinity || percentDiff < bin.to
    if (percentDiff >= bin.from && below) return bin.level
  }
  return 'unknown'
}

/**
 * Builds the machine-readable report the CLI prints on stdout.
 *
 * @param {'baseline' | 'diff'} mode
 * @param {Array<{
 *   name: string,
 *   view: string,
 *   widthKey: string,
 *   width: number,
 *   file: string,
 *   status: 'baseline' | 'pass' | 'fail' | 'missing' | 'error',
 *   percentDiff?: number,
 *   threshold?: number,
 *   band?: string,
 *   error?: string,
 *   diffFile?: string,
 * }>} entries
 * @param {{ threshold?: number, baseline?: string, diffDir?: string }} [meta]
 */
export function buildReport(mode, entries, meta = {}) {
  const counts = { pass: 0, fail: 0, missing: 0, error: 0 }
  for (const entry of entries) {
    if (entry.status === 'pass' || entry.status === 'baseline') counts.pass += 1
    else if (entry.status === 'fail') counts.fail += 1
    else if (entry.status === 'missing') counts.missing += 1
    else counts.error += 1
  }
  const ok =
    mode === 'baseline'
      ? counts.fail === 0 && counts.missing === 0 && counts.error === 0
      : counts.fail === 0 && counts.missing === 0 && counts.error === 0
  return {
    ok,
    mode,
    generatedAt: new Date().toISOString(),
    threshold: meta.threshold,
    baseline: meta.baseline,
    diffDir: meta.diffDir,
    counts: { ...counts, total: entries.length },
    entries,
  }
}

/**
 * Renders the report for a terminal: one line per capture, then a verdict.
 *
 * @param {ReturnType<typeof buildReport>} report
 * @param {{ color?: boolean }} [options]
 */
export function formatReport(report, options = {}) {
  const on = options.color !== false
  const paint = (code, text) => (on ? `\u001b[${code}m${text}\u001b[0m` : text)
  const lines = []
  if (report.mode === 'baseline') {
    lines.push(`preview baseline: ${report.counts.total} capture(s) written`)
  } else {
    lines.push(
      `preview diff: ${report.counts.total} capture(s), threshold ${report.threshold}% of changed pixels`,
    )
  }
  for (const entry of report.entries) {
    const label = `${entry.view} ${entry.widthKey}`.padEnd(28)
    if (entry.status === 'baseline') {
      lines.push(`  ${paint('32', 'BASE')} ${label}`)
      continue
    }
    if (entry.status === 'missing') {
      lines.push(`  ${paint('33', 'MISS')} ${label} no baseline image (run --baseline <dir> first)`)
      continue
    }
    if (entry.status === 'error') {
      lines.push(`  ${paint('35', 'ERR ')} ${label} ${entry.error}`)
      continue
    }
    const mark = entry.status === 'pass' ? paint('32', 'PASS') : paint('31', 'FAIL')
    const share = typeof entry.percentDiff === 'number' ? `${entry.percentDiff}%` : '?'
    const band = entry.band && entry.band !== 'ok' ? ` ${paint('33', `[${entry.band}]`)}` : ''
    lines.push(`  ${mark} ${label} ${share} changed${band}`)
  }
  const { pass, fail, missing, error } = report.counts
  const verdict = report.ok
    ? report.mode === 'baseline'
      ? 'baseline written'
      : 'within threshold'
    : `${fail} over threshold, ${missing} missing, ${error} error(s)`
  lines.push(
    `${report.ok ? paint('32', 'OK') : paint('31', 'FAILED')} ${verdict} ` +
      `(${pass} ok, ${fail} fail, ${missing} missing, ${error} error)`,
  )
  return lines.join('\n')
}
