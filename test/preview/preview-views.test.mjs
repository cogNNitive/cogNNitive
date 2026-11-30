// Pure contract for the preview loop: view resolution, thresholds, bands and the report.
// No browser and no filesystem, so this runs in CI where Chromium is not installed.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  DEFAULT_HISTOGRAM,
  bandFor,
  buildReport,
  formatReport,
  parseConfig,
  parseHistogram,
  resolveCaptures,
} from '../../scripts/preview/views.mjs'
import {
  CHANNELS,
  composeSideBySide,
  diffImages,
  parseThreshold,
  sizeMismatchRatio,
} from '../../scripts/preview/diff.mjs'

const minimalConfig = () => ({ views: [{ id: 'domain' }, { id: 'explorer', tab: 'explorer' }] })

test('views: a minimal config fills the defaults', () => {
  const config = parseConfig(minimalConfig())
  assert.equal(config.fixture, 'inline')
  assert.equal(config.minHeight, 900)
  assert.equal(config.browser.deviceScaleFactor, 1)
  assert.equal(config.views.length, 2)
  assert.equal(config.views[0].tab, 'domain', 'a view without tab clicks its own id')
  assert.deepEqual(config.views[0].ready, [])
})

test('views: tab null is the landing view and ready null skips the selector check', () => {
  const config = parseConfig({ views: [{ id: 'landing', tab: null, ready: null }] })
  assert.equal(config.views[0].tab, null)
  assert.equal(config.views[0].ready, null)
})

test('views: a config with no views is refused', () => {
  assert.throws(() => parseConfig({ views: [] }), /non-empty array/)
  assert.throws(() => parseConfig({}), /non-empty array/)
  assert.throws(() => parseConfig([]), /JSON object/)
  assert.throws(() => parseConfig(null), /JSON object/)
})

test('views: ids are slugs, unique, and tabs are strings or null', () => {
  assert.throws(() => parseConfig({ views: [{ id: 'Domain' }] }), /lowercase slug/)
  assert.throws(() => parseConfig({ views: [{ id: 'a b' }] }), /lowercase slug/)
  assert.throws(() => parseConfig({ views: [{ id: 'x' }, { id: 'x' }] }), /duplicate view id "x"/)
  assert.throws(
    () => parseConfig({ views: [{ id: 'x', tab: 42 }] }),
    /tab must be a string or null/,
  )
})

test('views: ready must be an array of non-empty selectors', () => {
  assert.throws(() => parseConfig({ views: [{ id: 'x', ready: 'div' }] }), /ready must be an array/)
  assert.throws(() => parseConfig({ views: [{ id: 'x', ready: [''] }] }), /ready must be an array/)
})

test('views: resolveCaptures emits one entry per view and width, in a stable order', () => {
  const config = parseConfig(minimalConfig())
  const captures = resolveCaptures(config.views)
  assert.deepEqual(
    captures.map((c) => c.name),
    ['domain-narrow', 'domain-wide', 'explorer-narrow', 'explorer-wide'],
  )
  assert.deepEqual(
    captures.map((c) => c.file),
    ['domain__narrow.png', 'domain__wide.png', 'explorer__narrow.png', 'explorer__wide.png'],
  )
  assert.deepEqual(
    captures.map((c) => c.width),
    [760, 1440, 760, 1440],
  )
})

test('views: resolveCaptures accepts width overrides and plain view ids', () => {
  const captures = resolveCaptures(['domain'], { widths: [{ key: 'wide', width: 1440 }] })
  assert.equal(captures.length, 1)
  assert.equal(captures[0].file, 'domain__wide.png')
  assert.equal(captures[0].view.tab, 'domain')
})

test('thresholds: a percentage parses, garbage and out-of-range are refused', () => {
  assert.equal(parseThreshold('0.5'), 0.5)
  assert.equal(parseThreshold('0'), 0)
  assert.equal(parseThreshold('100'), 100)
  assert.equal(parseThreshold(2.25), 2.25)
  assert.throws(() => parseThreshold('abc'), /number of percent/)
  assert.throws(() => parseThreshold('-1'), /between 0 and 100/)
  assert.throws(() => parseThreshold('101'), /between 0 and 100/)
  assert.throws(() => parseThreshold(''), /empty/)
})

test('bands: the default histogram separates ok, warn and fail', () => {
  assert.equal(bandFor(0, DEFAULT_HISTOGRAM), 'ok')
  assert.equal(bandFor(0.04, DEFAULT_HISTOGRAM), 'ok')
  assert.equal(bandFor(0.05, DEFAULT_HISTOGRAM), 'warn')
  assert.equal(bandFor(0.49, DEFAULT_HISTOGRAM), 'warn')
  assert.equal(bandFor(0.5, DEFAULT_HISTOGRAM), 'fail')
  assert.equal(bandFor(99, DEFAULT_HISTOGRAM), 'fail')
})

test('bands: a config histogram is validated and sorted', () => {
  const bins = parseHistogram([
    { from: 1, to: null, level: 'fail' },
    { from: 0, to: 1, level: 'ok' },
  ])
  assert.deepEqual(
    bins.map((b) => b.from),
    [0, 1],
  )
  assert.equal(bins[1].to, Infinity, 'null "to" is the open top band')
  assert.throws(() => parseHistogram([{ from: 0, to: 1, level: 'meh' }]), /ok, warn or fail/)
  assert.throws(() => parseHistogram([{ from: 2, to: 1, level: 'ok' }]), /above "from"/)
  assert.throws(() => parseHistogram('x'), /non-empty array/)
})

/** A decoder for tests: an image is `{ width, height, fill: [r,g,b,a] }` encoded as RGBA. */
function encodePlain(image) {
  const rgba = new Uint8ClampedArray(image.width * image.height * CHANNELS)
  for (let i = 0; i < rgba.length; i += CHANNELS) {
    rgba[i] = image.fill[0]
    rgba[i + 1] = image.fill[1]
    rgba[i + 2] = image.fill[2]
    rgba[i + 3] = image.fill[3]
  }
  return { width: image.width, height: image.height, rgba }
}

/** The injected decode: two header bytes are the size, three are the fill colour. */
function decodePlain(bytes) {
  const [w, h, r, g, b] = bytes
  return encodePlain({ width: w, height: h, fill: [r, g, b, 255] })
}

test('diff: identical captures are 0% and pass at threshold 0', async () => {
  const result = await diffImages(
    Uint8Array.of(4, 4, 10, 10, 10),
    Uint8Array.of(4, 4, 10, 10, 10),
    {
      decode: decodePlain,
      threshold: 0,
    },
  )
  assert.equal(result.percentDiff, 0)
  assert.equal(result.diffPixels, 0)
  assert.equal(result.ok, true)
  assert.equal(result.sizeMismatch, false)
})

test('diff: a fully different capture is 100% and fails', async () => {
  const result = await diffImages(
    Uint8Array.of(4, 4, 0, 0, 0),
    Uint8Array.of(4, 4, 255, 255, 255),
    {
      decode: decodePlain,
      threshold: 0,
    },
  )
  assert.equal(result.percentDiff, 100)
  assert.equal(result.diffPixels, 16)
  assert.equal(result.ok, false)
})

test('diff: the threshold is what decides pass or fail on the same pair', async () => {
  const base = Uint8Array.of(4, 4, 0, 0, 0)
  const shot = Uint8Array.of(4, 4, 255, 255, 255)
  const strict = await diffImages(base, shot, { decode: decodePlain, threshold: 99 })
  const lenient = await diffImages(base, shot, { decode: decodePlain, threshold: 100 })
  assert.equal(strict.ok, false)
  assert.equal(lenient.ok, true)
})

test('diff: a taller capture counts the extra area as changed', async () => {
  const result = await diffImages(Uint8Array.of(4, 4, 9, 9, 9), Uint8Array.of(4, 8, 9, 9, 9), {
    decode: decodePlain,
    threshold: 0,
  })
  assert.equal(result.sizeMismatch, true)
  assert.equal(result.percentDiff, 50, 'half the capture is area the baseline does not have')
  assert.equal(result.ok, false)
  assert.equal(sizeMismatchRatio(16, 32), 1, 'twice the area is 100% extra')
  assert.equal(sizeMismatchRatio(32, 16), 0, 'a smaller capture adds no extra area')
  assert.equal(sizeMismatchRatio(0, 0), 0)
})

test('diff: a per-channel tolerance absorbs an antialiasing wobble', async () => {
  const base = Uint8Array.of(4, 4, 100, 100, 100)
  const shot = Uint8Array.of(4, 4, 102, 98, 101)
  const exact = await diffImages(base, shot, { decode: decodePlain, threshold: 0 })
  const loose = await diffImages(base, shot, {
    decode: decodePlain,
    threshold: 0,
    channelTolerance: 3,
  })
  assert.equal(exact.ok, false)
  assert.equal(loose.ok, true, 'all three channels are within 3')
})

test('diff: alpha counts, so a transparent-to-opaque change is a diff', async () => {
  const base = { width: 2, height: 1, rgba: Uint8ClampedArray.of(5, 5, 5, 0, 5, 5, 5, 0) }
  const shot = { width: 2, height: 1, rgba: Uint8ClampedArray.of(5, 5, 5, 255, 5, 5, 5, 0) }
  const decode = async () => ({ width: 2, height: 1, rgba: new Uint8ClampedArray([0]) })
  // Feed the rgba directly through a decoder that ignores the bytes.
  let call = 0
  const result = await diffImages(Uint8Array.of(0), Uint8Array.of(0), {
    threshold: 0,
    decode: async () => (call++ === 0 ? base : shot),
  })
  void decode
  assert.equal(result.diffPixels, 1, 'one of two pixels differs by alpha alone')
  assert.equal(result.ok, false)
})

test('diff: a missing decoder or a bad threshold is a programming error, not a diff', async () => {
  await assert.rejects(
    () => diffImages(Uint8Array.of(1), Uint8Array.of(1), { threshold: 0 }),
    /needs a decode/,
  )
  await assert.rejects(
    () => diffImages(Uint8Array.of(1), Uint8Array.of(1), { decode: decodePlain, threshold: -1 }),
    /between 0 and 100/,
  )
})

test('diff: the side-by-side image is two panes wide and paints differences', async () => {
  const base = { width: 2, height: 1, rgba: Uint8ClampedArray.of(0, 0, 0, 255, 1, 1, 1, 255) }
  const shot = { width: 2, height: 1, rgba: Uint8ClampedArray.of(0, 0, 0, 255, 9, 9, 9, 255) }
  let call = 0
  const result = await diffImages(Uint8Array.of(0), Uint8Array.of(0), {
    threshold: 0,
    decode: async () => (call++ === 0 ? base : shot),
  })
  const composed = composeSideBySide(result)
  assert.equal(composed.width, 4)
  assert.equal(composed.height, 1)
  // Left pane keeps the baseline, right pane paints the differing pixel magenta.
  assert.deepEqual(Array.from(composed.rgba.slice(0, 4)), [0, 0, 0, 255])
  assert.deepEqual(Array.from(composed.rgba.slice(8, 12)), [0, 0, 0, 255])
  assert.deepEqual(Array.from(composed.rgba.slice(12, 16)), [255, 0, 255, 255])
})

test('report: a diff report fails when any view is over threshold', () => {
  const report = buildReport(
    'diff',
    [
      {
        name: 'a-narrow',
        view: 'a',
        widthKey: 'narrow',
        width: 760,
        file: 'a__narrow.png',
        status: 'pass',
        percentDiff: 0,
      },
      {
        name: 'a-wide',
        view: 'a',
        widthKey: 'wide',
        width: 1440,
        file: 'a__wide.png',
        status: 'fail',
        percentDiff: 12.5,
      },
    ],
    { threshold: 0.5 },
  )
  assert.equal(report.ok, false)
  assert.deepEqual(report.counts, { pass: 1, fail: 1, missing: 0, error: 0, total: 2 })
  const text = formatReport(report, { color: false })
  assert.match(text, /a narrow\s+0% changed/)
  assert.match(text, /a wide\s+12\.5% changed/)
  assert.match(text, /FAILED 1 over threshold/)
})

test('report: a missing baseline is not a pass, and names the fix', () => {
  const report = buildReport(
    'diff',
    [
      {
        name: 'a-narrow',
        view: 'a',
        widthKey: 'narrow',
        width: 760,
        file: 'a__narrow.png',
        status: 'missing',
      },
    ],
    { threshold: 0.5 },
  )
  assert.equal(report.ok, false)
  assert.match(formatReport(report, { color: false }), /--baseline/)
})

test('report: a baseline report is green only when every capture wrote', () => {
  const written = buildReport(
    'baseline',
    [
      {
        name: 'a-narrow',
        view: 'a',
        widthKey: 'narrow',
        width: 760,
        file: 'a__narrow.png',
        status: 'baseline',
      },
    ],
    { threshold: 0.5 },
  )
  assert.equal(written.ok, true)
  assert.match(formatReport(written, { color: false }), /baseline written/)
  const half = buildReport(
    'baseline',
    [
      {
        name: 'a-narrow',
        view: 'a',
        widthKey: 'narrow',
        width: 760,
        file: 'a__narrow.png',
        status: 'baseline',
      },
      {
        name: 'a-wide',
        view: 'a',
        widthKey: 'wide',
        width: 1440,
        file: 'a__wide.png',
        status: 'missing',
      },
    ],
    { threshold: 0.5 },
  )
  assert.equal(half.ok, false)
})
