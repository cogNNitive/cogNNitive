#!/usr/bin/env node
/**
 * scripts/check/check-nn-core-public-api.test.mjs
 *
 * The export-surface gate for `nn-core/src/public.ts`: the names exported there must equal the
 * committed snapshot `public-api.json`, so a name never enters or leaves the public API by
 * accident. Each case builds a throwaway repository holding a `public.ts` and a snapshot.
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  checkPublicApi,
  extractExports,
  SNAPSHOT_REL,
  writeSnapshot,
} from './check-nn-core-public-api.mjs'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'check', 'check-nn-core-public-api.mjs')

const scratch = []

/** A repository root with the given `public.ts` source and, optionally, a committed snapshot. */
function fakeRepo(source, snapshot) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-core-public-api-'))
  scratch.push(root)
  const core = path.join(root, 'iNNfo', 'packages', 'nn-core')
  fs.mkdirSync(path.join(core, 'src'), { recursive: true })
  fs.writeFileSync(path.join(core, 'src', 'public.ts'), source)
  if (snapshot !== undefined) {
    fs.writeFileSync(path.join(root, SNAPSHOT_REL), `${JSON.stringify(snapshot, null, 2)}\n`)
  }
  return root
}

const SOURCE = `
// a comment that mentions export { notAName } must not count
export { alpha, beta as renamed } from './a.js'
export type { Gamma } from './b.js'
export { delta } from './c.js'
export const EPSILON = 1
export function zeta(): void {}
export async function eta(): Promise<void> {}
export interface Theta {}
export type Iota = string
export class Kappa {}
`

const NAMES = {
  values: ['EPSILON', 'Kappa', 'alpha', 'delta', 'eta', 'renamed', 'zeta'],
  types: ['Gamma', 'Iota', 'Theta'],
}

after(() => {
  for (const dir of scratch) fs.rmSync(dir, { recursive: true, force: true })
})

describe('extractExports', () => {
  it('lists value and type exports separately, sorted, honouring `as` renames', () => {
    assert.deepEqual(extractExports(SOURCE), NAMES)
  })

  it('reads multi-line export lists and ignores comments', () => {
    const src = `export {\n  one,\n  // two,\n  three as four,\n} from './x.js'\n/* export { five } */`
    assert.deepEqual(extractExports(src), { values: ['four', 'one'], types: [] })
  })

  it('refuses `export *`, which would hide the surface from the snapshot', () => {
    assert.throws(() => extractExports(`export * from './x.js'`), /export \*/)
  })
})

describe('checkPublicApi', () => {
  it('passes when the exports equal the snapshot', () => {
    const res = checkPublicApi({ repoRoot: fakeRepo(SOURCE, NAMES) })
    assert.equal(res.ok, true, res.error)
  })

  it('fails when an export is added without updating the snapshot, naming it', () => {
    const res = checkPublicApi({
      repoRoot: fakeRepo(`${SOURCE}\nexport function brandNew(): void {}\n`, NAMES),
    })
    assert.equal(res.ok, false)
    assert.deepEqual(res.added, ['brandNew'])
    assert.deepEqual(res.removed, [])
    assert.match(res.error, /brandNew/)
    assert.match(res.error, /--update/)
  })

  it('fails when an export is removed without updating the snapshot, naming it', () => {
    const res = checkPublicApi({
      repoRoot: fakeRepo(SOURCE.replace('export { delta } from', '// gone from'), NAMES),
    })
    assert.equal(res.ok, false)
    assert.deepEqual(res.removed, ['delta'])
    assert.match(res.error, /removed/)
  })

  it('treats a value turning into a type as a change', () => {
    const res = checkPublicApi({
      repoRoot: fakeRepo(
        SOURCE.replace('export { delta } from', 'export type { delta } from'),
        NAMES,
      ),
    })
    assert.equal(res.ok, false)
  })

  it('fails when there is no snapshot', () => {
    const res = checkPublicApi({ repoRoot: fakeRepo(SOURCE) })
    assert.equal(res.ok, false)
    assert.match(res.error, /public-api\.json/)
  })
})

describe('command line', () => {
  const run = (root, ...args) =>
    spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8',
      env: { ...process.env, INNFO_REPO_ROOT: root },
    })

  it('exits 0 on a match and 1 on drift', () => {
    assert.equal(run(fakeRepo(SOURCE, NAMES)).status, 0)
    assert.equal(run(fakeRepo(`${SOURCE}\nexport const extra = 1\n`, NAMES)).status, 1)
  })

  it('--update rewrites the snapshot so the next check passes', () => {
    const root = fakeRepo(`${SOURCE}\nexport const extra = 1\n`, NAMES)
    assert.equal(run(root, '--update').status, 0)
    assert.equal(run(root).status, 0)
    const snapshot = JSON.parse(fs.readFileSync(path.join(root, SNAPSHOT_REL), 'utf8'))
    assert.ok(snapshot.values.includes('extra'))
  })

  it('writeSnapshot records exactly what extractExports reads', () => {
    const root = fakeRepo(SOURCE)
    writeSnapshot({ repoRoot: root })
    assert.equal(checkPublicApi({ repoRoot: root }).ok, true)
  })
})
