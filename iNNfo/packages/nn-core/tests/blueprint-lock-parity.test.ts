import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as ts from '../src/changeset/engine/blueprint-lock.js'

// The skills-manager writes `.blueprint-lock.json` through scripts/lib/blueprint-provenance.js
// and the engine through blueprint-lock.ts. Both runtimes read what the other wrote, so the
// two writers must produce the same bytes and the same digests.
const require = createRequire(import.meta.url)
const js = require('../../../../scripts/lib/blueprint-provenance.js') as typeof ts

const COMMIT = 'A'.repeat(40)

describe('the TS and JS blueprint lock writers agree byte for byte', () => {
  let scratch: string
  let pkg: string

  beforeEach(() => {
    scratch = mkdtempSync(join(tmpdir(), 'nn-lock-parity-'))
    pkg = join(scratch, 'fixture')
    mkdirSync(join(pkg, 'skills', 'nn-fixture'), { recursive: true })
    writeFileSync(join(pkg, 'spec_NN.md'), '---\nlevel: 2\n---\n')
    writeFileSync(join(pkg, 'skills', 'nn-fixture', 'SKILL.md'), '# skill\n')
    writeFileSync(join(pkg, 'clip.bin'), Buffer.from([0, 0xff, 0x80]))
    writeFileSync(join(pkg, '.blueprint-lock.json'), '{}')
    writeFileSync(join(pkg, 'x.tmp-123'), 'ignored')
  })

  afterEach(() => rmSync(scratch, { recursive: true, force: true }))

  it('digests a tree identically', () => {
    const digests = ts.digestTree(pkg)
    expect(digests).toEqual(js.digestTree(pkg))
    expect(Object.keys(digests).sort()).toEqual([
      'clip.bin',
      'skills/nn-fixture/SKILL.md',
      'spec_NN.md',
    ])
  })

  it('records the same entries into the same bytes', () => {
    const tsDir = join(scratch, 'ts')
    const jsDir = join(scratch, 'js')
    const entries: Array<[string, Parameters<typeof ts.recordProvenance>[2]]> = [
      [
        'fixture',
        {
          version: 'V_1-2-0',
          tag: 'fixture-v1.2.0',
          commit: COMMIT,
          distribution_url: 'https://raw.githubusercontent.com/o/r/main/fixture',
          digests: ts.digestTree(pkg),
          source: 'channel',
          archive_digest: 'ABCDEF',
        },
      ],
      ['tagged', { version: 'V_0-1-0', commit: 'v0.1.0' }],
      ['bare', {}],
    ]
    for (const [name, entry] of entries) {
      expect(ts.recordProvenance(tsDir, name, entry)).toEqual(
        js.recordProvenance(jsDir, name, entry),
      )
    }
    const tsBytes = readFileSync(join(tsDir, '.blueprint-lock.json'), 'utf-8')
    expect(tsBytes).toBe(readFileSync(join(jsDir, '.blueprint-lock.json'), 'utf-8'))
    expect(JSON.parse(tsBytes).format_version).toBe(1)
    expect(ts.readLock(jsDir)).toEqual(js.readLock(tsDir))
  })

  it('reports the same local drift', () => {
    const digests = ts.digestTree(pkg)
    writeFileSync(join(pkg, 'spec_NN.md'), 'edited')
    writeFileSync(join(pkg, 'new.md'), 'added')
    rmSync(join(pkg, 'clip.bin'))
    const drift = ts.localDrift(pkg, digests, 'V_1-2-0')
    expect(drift).toEqual(js.localDrift(pkg, digests, 'V_1-2-0'))
    expect(drift?.differing).toEqual([
      'clip.bin (missing)',
      'new.md (added)',
      'spec_NN.md (modified)',
    ])
    expect(ts.localDrift(pkg, ts.digestTree(pkg), 'V_1-2-0')).toBeNull()
  })

  it('reads an unreadable lock as not ok in both runtimes', () => {
    const dir = join(scratch, 'broken')
    mkdirSync(dir)
    writeFileSync(join(dir, '.blueprint-lock.json'), '{"blueprints": []}')
    expect(ts.readLock(dir).ok).toBe(false)
    expect(ts.readLock(dir)).toEqual(js.readLock(dir))
  })
})
