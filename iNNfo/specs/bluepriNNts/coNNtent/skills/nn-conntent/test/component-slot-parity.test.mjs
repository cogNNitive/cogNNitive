/**
 * nn-conntent/test/component-slot-parity.test.mjs
 *
 * The blueprint ships every overlay component twice: once in the library portfolio that
 * `resolveComponents` walks (`library/components/<name>/index.html`) and once as the packaged
 * slot the pipeline stages into a project (`skills/nn-conntent/slots/<name>.html`). Both are
 * reachable at runtime, so the two copies are one artifact that happens to have two paths.
 *
 * Today they are byte-identical. Nothing pinned that: `safe-area` and `component-type-floor`
 * read both sides, but each applies the same assertion to each file separately, so both copies
 * can drift together and still pass. This test compares them, and fails when they diverge.
 *
 * Deliberately not answered here: which side is the generated one. That is a separate
 * decision (risk item 5) and fixing the direction of generation is out of this test's scope.
 * This file only states that the pair agrees; it does not care how that is achieved.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGE = path.resolve(SKILL, '..', '..')

/** The components that exist in both copies. */
const NAMES = ['b-roll', 'caption', 'lower-third', 'quote', 'title', 'watermark']

const libraryFile = (name) => path.join(PACKAGE, 'library', 'components', name, 'index.html')
const slotFile = (name) => path.join(SKILL, 'slots', `${name}.html`)

/** The first line where two texts differ, so a failure names the drift instead of only its size. */
function firstDivergence(a, b) {
  const left = a.split('\n')
  const right = b.split('\n')
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    if (left[i] !== right[i]) {
      return `line ${i + 1}\n  library: ${left[i] ?? '<end of file>'}\n  slot:    ${right[i] ?? '<end of file>'}`
    }
  }
  return null
}

test('every component ships the same bytes in the library and as a packaged slot', () => {
  for (const name of NAMES) {
    const library = libraryFile(name)
    const slot = slotFile(name)
    assert.ok(fs.existsSync(library), `${name}: the library copy exists at ${library}`)
    assert.ok(fs.existsSync(slot), `${name}: the packaged slot exists at ${slot}`)

    const a = fs.readFileSync(library)
    const b = fs.readFileSync(slot)
    if (a.equals(b)) continue

    // Not `deepEqual` on the decoded strings: a different line ending or BOM is a real
    // divergence between the two copies, and the buffers compare it honestly.
    assert.fail(
      `${name}: library/components/${name}/index.html and slots/${name}.html have diverged\n` +
        `${
          firstDivergence(a.toString('utf8'), b.toString('utf8')) ??
          'the files differ only in encoding or line endings'
        }`,
    )
  }
})

test('the paired component list is complete: no copy exists on only one side', () => {
  const libraryDir = path.join(PACKAGE, 'library', 'components')
  const slotsDir = path.join(SKILL, 'slots')
  const library = fs
    .readdirSync(libraryDir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() && fs.existsSync(path.join(libraryDir, entry.name, 'index.html')),
    )
    .map((entry) => entry.name)
  const slots = fs
    .readdirSync(slotsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.html$/i.test(entry.name))
    .map((entry) => path.basename(entry.name, '.html'))

  const onlyLibrary = library.filter((name) => !slots.includes(name))
  const onlySlot = slots.filter((name) => !library.includes(name))
  assert.deepEqual(
    { onlyLibrary, onlySlot },
    { onlyLibrary: [], onlySlot: [] },
    'a component that exists on one side only is not covered by the parity check above',
  )
  assert.deepEqual(
    [...library].sort(),
    [...NAMES].sort(),
    'NAMES is the list this file pins; add the component here when the portfolio grows',
  )
})
