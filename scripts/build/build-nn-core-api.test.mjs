#!/usr/bin/env node
/**
 * scripts/build/build-nn-core-api.test.mjs
 *
 * Guards the nn-core public-API release artifact: one dependency-free CommonJS file, its
 * TypeScript declarations and a sha256 digest, built from `nn-core/src/public.ts`.
 *
 * The bundle is built once and shared by every case: a build is the expensive part
 * (esbuild for the code, tsup for the declarations), and the cases only read it.
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  API_FILES,
  API_REL_DIR,
  buildNnCoreApi,
  checkNnCoreApi,
  digestLine,
} from './build-nn-core-api.mjs'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const require = createRequire(import.meta.url)

/** Node built-ins a dependency-free bundle may still `require`. */
const BUILTINS = new Set(require('node:module').builtinModules)

const scratch = []
function tmp(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  scratch.push(dir)
  return dir
}

/** A repository root whose committed API files are the given bytes. */
function fakeRepo(files) {
  const root = tmp('nn-core-api-repo-')
  const dir = path.join(root, API_REL_DIR)
  fs.mkdirSync(dir, { recursive: true })
  for (const [name, bytes] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), bytes)
  return root
}

describe('build-nn-core-api', () => {
  let built

  before(() => {
    const out = tmp('nn-core-api-out-')
    const status = buildNnCoreApi(REPO_ROOT, out, { quiet: true })
    assert.equal(status, 0, 'the build exits 0')
    built = out
  })

  after(() => {
    for (const dir of scratch) fs.rmSync(dir, { recursive: true, force: true })
  })

  it('writes the bundle, its declarations and its digest', () => {
    assert.deepEqual(
      fs.readdirSync(built).sort(),
      [API_FILES.bundle, API_FILES.types, API_FILES.digest].sort(),
    )
    assert.equal(API_FILES.bundle, 'nn-core-api.cjs')
    assert.equal(API_FILES.types, 'nn-core-api.d.ts')
    assert.equal(API_FILES.digest, 'nn-core-api.cjs.sha256')
  })

  it('digests the bundle bytes in sha256sum format', () => {
    const bytes = fs.readFileSync(path.join(built, API_FILES.bundle))
    const hex = crypto.createHash('sha256').update(bytes).digest('hex')
    assert.equal(
      fs.readFileSync(path.join(built, API_FILES.digest), 'utf8'),
      `${hex}  nn-core-api.cjs\n`,
    )
    assert.equal(digestLine(bytes), `${hex}  nn-core-api.cjs\n`)
  })

  it('is a single self-contained file: it requires nothing but Node built-ins', () => {
    const text = fs.readFileSync(path.join(built, API_FILES.bundle), 'utf8')
    const required = [...text.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1])
    assert.ok(required.length > 0, 'the bundle reads the filesystem, so it requires fs')
    for (const id of required) {
      const bare = id.replace(/^node:/, '')
      assert.ok(BUILTINS.has(bare) || BUILTINS.has(id), `unexpected require("${id}")`)
    }
    assert.doesNotMatch(text, /@cognnitive\/nn-mcp/, 'nn-core must not depend on nn-mcp')
    assert.doesNotMatch(text, /[A-Za-z]:[\\/]Users[\\/]/, 'no machine path leaks into the bytes')
  })

  it('exports the public names and works from a bare directory', () => {
    const dir = tmp('nn-core-api-use-')
    fs.copyFileSync(path.join(built, API_FILES.bundle), path.join(dir, API_FILES.bundle))
    const script = [
      `const api = require(${JSON.stringify(path.join(dir, API_FILES.bundle))})`,
      `const names = Object.keys(api).sort()`,
      `const out = {`,
      `  names,`,
      `  slug: api.slugify('Ñandú Plan'),`,
      `  yaml: api.parseYaml('a: 1\\nb: [x, y]\\n'),`,
      `  sha: typeof api.computeProposalSha([]),`,
      `  apply: typeof api.executeChangesetApply,`,
      `  write: typeof api.writeProposedChangeset,`,
      `}`,
      `process.stdout.write(JSON.stringify(out))`,
    ].join('\n')
    const res = spawnSync(process.execPath, ['-e', script], { cwd: dir, encoding: 'utf8' })
    assert.equal(res.status, 0, res.stderr)
    const out = JSON.parse(res.stdout)
    assert.equal(out.slug, 'nandu-plan')
    assert.deepEqual(out.yaml, { a: 1, b: ['x', 'y'] })
    assert.equal(out.sha, 'string')
    assert.equal(out.apply, 'function')
    assert.equal(out.write, 'function')
    for (const name of ['parseKnowledge', 'serializeChangeset', 'findScopeChain']) {
      assert.ok(out.names.includes(name), `${name} is exported`)
    }
    // The committed snapshot is what the gate pins; the bytes must carry exactly those values.
    const snapshot = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'iNNfo/packages/nn-core/public-api.json'), 'utf8'),
    )
    assert.deepEqual(out.names, snapshot.values)
  })

  it('declares the same names it exports', () => {
    const dts = fs.readFileSync(path.join(built, API_FILES.types), 'utf8')
    for (const name of ['executeChangesetApply', 'writeProposedChangeset', 'parseChangeset']) {
      assert.match(dts, new RegExp(`\\b${name}\\b`), `${name} is declared`)
    }
    assert.doesNotMatch(
      dts,
      /from ['"]\.\.?\//,
      'the declarations are one file, no relative imports',
    )
  })

  it('builds the same bytes twice', () => {
    const again = tmp('nn-core-api-again-')
    assert.equal(buildNnCoreApi(REPO_ROOT, again, { quiet: true }), 0)
    for (const name of Object.values(API_FILES)) {
      assert.ok(
        fs.readFileSync(path.join(built, name)).equals(fs.readFileSync(path.join(again, name))),
        `${name} is reproducible`,
      )
    }
  })

  describe('--check', () => {
    const committed = () =>
      Object.fromEntries(
        Object.values(API_FILES).map((n) => [n, fs.readFileSync(path.join(built, n))]),
      )

    it('passes when the committed files are a fresh build', () => {
      const res = checkNnCoreApi({ repoRoot: fakeRepo(committed()), freshDir: built })
      assert.equal(res.ok, true, res.error)
    })

    it('fails when a committed file is missing, naming it', () => {
      const files = committed()
      delete files[API_FILES.types]
      const res = checkNnCoreApi({ repoRoot: fakeRepo(files), freshDir: built })
      assert.equal(res.ok, false)
      assert.match(res.error, /nn-core-api\.d\.ts/)
    })

    it('fails when the bundle bytes drift from a fresh build, naming the file', () => {
      const files = committed()
      files[API_FILES.bundle] = Buffer.concat([files[API_FILES.bundle], Buffer.from('// stale\n')])
      const res = checkNnCoreApi({ repoRoot: fakeRepo(files), freshDir: built })
      assert.equal(res.ok, false)
      assert.match(res.error, /nn-core-api\.cjs\b/)
    })

    it('fails when the digest does not match the bundle it sits beside', () => {
      const files = committed()
      files[API_FILES.digest] = Buffer.from(`${'0'.repeat(64)}  nn-core-api.cjs\n`)
      const res = checkNnCoreApi({ repoRoot: fakeRepo(files), freshDir: built })
      assert.equal(res.ok, false)
      assert.match(res.error, /sha256/)
    })
  })
})
