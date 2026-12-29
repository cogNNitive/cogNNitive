import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const SCRIPT = fileURLToPath(new URL('./generate-blueprint-manifests.mjs', import.meta.url))

function writeSpec(root, blueprintVersion, specVersion) {
  const dir = path.join(root, 'bluepriNNts', 'example')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(
    path.join(dir, 'spec_NN.md'),
    `---\nblueprint_version: "${blueprintVersion}"\nspec_version: "${specVersion}"\n---\n\n# Example\n`,
  )
}

test('blueprint.json versions are regenerated from spec_NN.md alone', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blueprint-manifests-'))
  try {
    writeSpec(root, 'V_0-1-0', 'V_0-2-0')
    const manifestPath = path.join(root, 'bluepriNNts', 'example', 'blueprint.json')
    fs.writeFileSync(
      manifestPath,
      JSON.stringify({
        name: 'example',
        version: 'V_0-0-9',
        format_version: 'V_0-1-9',
        distribution_url: 'stale',
      }) + '\n',
    )

    const stale = spawnSync(process.execPath, [SCRIPT, '--check', '--root', root], {
      encoding: 'utf8',
    })
    assert.equal(stale.status, 1, 'check mode must report the stale manifest')
    assert.match(stale.stderr, /bluepriNNts\/example\/blueprint\.json/)
    assert.equal(JSON.parse(fs.readFileSync(manifestPath, 'utf8')).version, 'V_0-0-9')

    const result = spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
    assert.deepEqual(JSON.parse(fs.readFileSync(manifestPath, 'utf8')), {
      name: 'example',
      version: 'V_0-1-0',
      format_version: 'V_0-2-0',
      distribution_url:
        'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/example',
    })

    writeSpec(root, 'V_0-2-0', 'V_0-3-0')
    const bumped = spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8' })
    assert.equal(bumped.status, 0, bumped.stderr)
    assert.deepEqual(JSON.parse(fs.readFileSync(manifestPath, 'utf8')), {
      name: 'example',
      version: 'V_0-2-0',
      format_version: 'V_0-3-0',
      distribution_url:
        'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/example',
    })
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
