import { it } from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { inflateRawSync } from 'node:zlib'

it('exports lifecycle for each declared concept using its own schema', async () => {
  const tmp = await mkdtemp(join(tmpdir(), 'nn-filter-life-'))
  try {
    await cp(resolve('test/fixtures/testlab'), tmp, { recursive: true })
    const result = spawnSync(
      process.execPath,
      ['scripts/export-console.mjs', tmp, '--domain', '--no-open'],
      { encoding: 'utf8' },
    )
    assert.equal(result.status, 0, result.stderr)
    const html = await readFile(join(tmp, 'domaiNN_console.html'), 'utf8')
    const encoded = /id="nn-model">([^<]*)<\/script>/.exec(html)[1]
    const model = JSON.parse(inflateRawSync(Buffer.from(encoded.trim(), 'base64')))
    const run = model.elements.find(
      (e) => e.concept === 'Procedure Run' && e.fields.status === 'completed',
    )
    assert.ok(run)
    assert.deepEqual(run.lifecycle, { field: 'status', value: 'completed', terminal: true })
    const step = model.elements.find((e) => e.concept === 'Step Run' && e.fields.status === 'done')
    assert.ok(step)
    assert.deepEqual(step.lifecycle, { field: 'status', value: 'done', terminal: false })
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
})
