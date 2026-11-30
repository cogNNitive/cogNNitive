// The capture half of the preview loop. Skips itself wherever Playwright or Chromium is not
// available, so CI never depends on it: the pure contract (views, thresholds, reports, PNG,
// diff) runs everywhere, and this file only guards against the harness drifting away from the
// console it opens.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { loadPlaywright } from '../../scripts/preview/capture.mjs'
import { parseConfig, resolveCaptures } from '../../scripts/preview/views.mjs'
import { decodePng } from '../../scripts/preview/png.mjs'
import { readFileSync } from 'node:fs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const artifact = join(repoRoot, 'test', 'fixtures', 'testlab', 'domaiNN_console.html')
const configPath = join(repoRoot, 'scripts', 'preview', 'config.json')

/**
 * Finds the Chromium binary for the gated tests.
 * @returns {{ executablePath?: string, reason?: string }}
 */
function findChromium() {
  let playwright
  try {
    ;({ playwright } = loadPlaywright({ cwd: repoRoot }))
  } catch (error) {
    return { reason: `Playwright is not installed (${error.code})` }
  }
  if (process.env.PREVIEW_CHROMIUM) {
    return existsSync(process.env.PREVIEW_CHROMIUM)
      ? { executablePath: process.env.PREVIEW_CHROMIUM }
      : { reason: `PREVIEW_CHROMIUM does not exist: ${process.env.PREVIEW_CHROMIUM}` }
  }
  let reported = ''
  try {
    reported = playwright.chromium.executablePath()
  } catch {
    reported = ''
  }
  if (reported && existsSync(reported)) return { executablePath: reported }
  return {
    reason: `no Chromium at ${reported || 'the default path'}; run npx playwright install chromium or set PREVIEW_CHROMIUM`,
  }
}

const chromium = findChromium()
const gated = chromium.reason ? { skip: chromium.reason } : {}

test('capture: the declared config names real views and resolves to captures', () => {
  const config = parseConfig(JSON.parse(readFileSync(configPath, 'utf8')))
  assert.ok(config.views.length > 0)
  const captures = resolveCaptures(config.views)
  assert.equal(captures.length, config.views.length * 2)
  for (const capture of captures) {
    assert.match(capture.file, /^[a-z0-9-]+__(narrow|wide)\.png$/)
  }
})

test('capture: the declared console artifact exists', () => {
  const config = parseConfig(JSON.parse(readFileSync(configPath, 'utf8')))
  const target = config.console
    ? resolve(repoRoot, config.console)
    : join(repoRoot, 'test', 'fixtures', 'testlab', 'domaiNN_console.html')
  assert.ok(existsSync(target), `no console at ${target}: run the exporter first`)
})

test('capture: every declared view opens and renders without user data', gated, async () => {
  const { captureViews } = await import('../../scripts/preview/capture.mjs')
  const config = parseConfig(JSON.parse(readFileSync(configPath, 'utf8')))
  const captures = resolveCaptures(config.views).filter((capture) => capture.widthKey === 'narrow')
  const results = await captureViews({
    artifact,
    config,
    captures,
    executablePath: chromium.executablePath,
    log: () => {},
  })
  const failures = results.filter((result) => !result.ok)
  assert.deepEqual(
    failures.map((failure) => `${failure.capture.name}: ${failure.error}`),
    [],
    'every declared view must open; a view this console no longer draws belongs out of the config',
  )
  for (const result of results) {
    const image = decodePng(result.bytes)
    assert.ok(
      image.width > 0 && image.height > 100,
      `${result.capture.name} produced an empty image`,
    )
  }
})

test('capture: the same page twice is byte-identical', gated, async () => {
  const { captureViews } = await import('../../scripts/preview/capture.mjs')
  const { diffImages } = await import('../../scripts/preview/diff.mjs')
  const config = parseConfig(JSON.parse(readFileSync(configPath, 'utf8')))
  // The explorer is the view with animations and lazily-mounted cards, so it is the one that
  // proves the harness settles a page; a narrower view would not catch a regression there.
  const captures = resolveCaptures(config.views).filter(
    (capture) => capture.name === 'explorer-wide',
  )
  const options = {
    artifact,
    config,
    captures,
    executablePath: chromium.executablePath,
    log: () => {},
  }
  const [first] = await captureViews(options)
  const [second] = await captureViews(options)
  assert.ok(first.ok && second.ok, `captures failed: ${first.error || second.error}`)
  const diff = await diffImages(first.bytes, second.bytes, { decode: decodePng, threshold: 0 })
  assert.equal(
    diff.percentDiff,
    0,
    `the harness is not deterministic: ${diff.percentDiff}% of the page differs between runs`,
  )
})
