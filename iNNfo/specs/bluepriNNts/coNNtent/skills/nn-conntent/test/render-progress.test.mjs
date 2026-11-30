/**
 * nn-conntent/test/render-progress.test.mjs
 *
 * Issue #1128: a long render printed one line and then nothing for minutes. The measured
 * cause is NOT what the issue states: `renderOneFormat` accepted `onProgress`, put it on
 * `renderDeps`, and `tryHyperframesRender` never called it — the listener was dropped on
 * the floor. So the tick is emitted by the render driver itself, per rendered format, and
 * the reporter throttles it.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { tryHyperframesRender } from '../scripts/hyperframes-render.mjs'
import { cliReporter } from '../scripts/lib/compile.mjs'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nn-render-progress-'))
const done = (dir) => fs.rmSync(dir, { recursive: true, force: true })

/** A manifest that emits a real project into a temp dir, with no avatar/component work. */
function manifestFor(dir) {
  return {
    width: 640,
    height: 360,
    fps: 15,
    totalDurationInFrames: 450,
    tracks: { scenes: [], overlays: [] },
    metadata: { hyperframesDir: path.join(dir, 'hyperframes', '640x360') },
  }
}

test('tryHyperframesRender calls onProgress once per rendered format (issue #1128)', async () => {
  const dir = tmp()
  const events = []
  try {
    const manifest = manifestFor(dir)
    const outputPath = path.join(dir, 'hyperframes', '640x360', 'out.mp4')
    fs.mkdirSync(path.dirname(outputPath), { recursive: true })
    // The injected runner writes the output the driver then checks for.
    const run = () => {
      fs.writeFileSync(outputPath, 'mp4')
      return { status: 0, stdout: '', stderr: '' }
    }
    const res = await tryHyperframesRender(
      { manifest, outputPath, projectDir: manifest.metadata.hyperframesDir, gsapPath: writeGsap(dir) },
      { run, cliPath: 'fake-cli', onProgress: (e) => events.push(e) },
    )
    assert.equal(res.rendered, true)
    const ticks = events.filter((e) => e.phase === 'render-progress')
    assert.equal(ticks.length, 1, 'one tick per rendered format, not zero and not per frame')
    assert.equal(ticks[0].format, '640x360')
    assert.equal(ticks[0].frames, 450)
    assert.equal(ticks[0].done, 1)
    assert.equal(ticks[0].total, 1)
  } finally {
    done(dir)
  }
})

test('a failed render emits no progress tick', async () => {
  const dir = tmp()
  const events = []
  try {
    const manifest = manifestFor(dir)
    const outputPath = path.join(dir, 'hyperframes', '640x360', 'out.mp4')
    const res = await tryHyperframesRender(
      { manifest, outputPath, projectDir: manifest.metadata.hyperframesDir, gsapPath: writeGsap(dir) },
      { run: () => ({ status: 3, stdout: '', stderr: 'boom' }), cliPath: 'fake-cli', onProgress: (e) => events.push(e) },
    )
    assert.equal(res.rendered, false)
    assert.equal(events.filter((e) => e.phase === 'render-progress').length, 0)
  } finally {
    done(dir)
  }
})

test('cliReporter prints render progress at a throttled cadence, not one line per frame', () => {
  const lines = []
  const original = console.log
  console.log = (m) => lines.push(String(m))
  try {
    // A 2000-frame render emits 2000 events; the reporter must print far fewer.
    for (let done = 1; done <= 2000; done++) {
      cliReporter({ phase: 'render-progress', done, total: 2000, frames: 2000, format: '1920x1080' })
    }
  } finally {
    console.log = original
  }
  assert.ok(lines.length > 1, 'the render must show it is moving')
  assert.ok(lines.length <= 25, `throttled: printed ${lines.length} lines for 2000 frames`)
  assert.match(lines[0], /1920x1080/)
  assert.match(lines.at(-1), /100%|2000/, 'the final line reaches completion')
})

test('render-start still prints its single banner', () => {
  const lines = []
  const original = console.log
  console.log = (m) => lines.push(String(m))
  try {
    cliReporter({ phase: 'render-start', frames: 450 })
  } finally {
    console.log = original
  }
  assert.equal(lines.length, 1)
  assert.match(lines[0], /450 frames/)
})

/** Writes a stand-in GSAP build so project emission never needs the real dependency. */
function writeGsap(dir) {
  const gsap = path.join(dir, 'gsap.min.js')
  fs.writeFileSync(gsap, '/* gsap */')
  return gsap
}
