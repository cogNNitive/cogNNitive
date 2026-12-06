'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { stageNnCoreApi, nnCoreApiCdnNames } = require('./nn-core-api-cdn.js')

const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex')

function makeRepo({ digest } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-core-api-cdn-'))
  const bin = path.join(root, 'iNNfo', 'packages', 'nn-core', 'bin')
  fs.mkdirSync(bin, { recursive: true })
  const code = Buffer.from('"use strict";module.exports={};\n')
  fs.writeFileSync(path.join(bin, 'nn-core-api.cjs'), code)
  fs.writeFileSync(path.join(bin, 'nn-core-api.d.ts'), 'export declare const x: 1;\n')
  fs.writeFileSync(
    path.join(bin, 'nn-core-api.cjs.sha256'),
    digest ?? `${sha(code)}  nn-core-api.cjs\n`,
  )
  return { root, code }
}

test('the CDN names carry the release version, beside nn-mcp-v<version>.bundle.js', () => {
  assert.deepEqual(nnCoreApiCdnNames('1.2.3'), {
    bundle: 'nn-core-api-v1.2.3.cjs',
    types: 'nn-core-api-v1.2.3.d.ts',
    digest: 'nn-core-api-v1.2.3.cjs.sha256',
  })
})

test('stages the bundle and declarations byte for byte and names the CDN file in the digest', () => {
  const { root, code } = makeRepo()
  const cdn = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-core-api-cdn-out-'))
  const staged = stageNnCoreApi(root, cdn, '1.2.3')

  assert.deepEqual(staged.sort(), Object.values(nnCoreApiCdnNames('1.2.3')).sort())
  assert.ok(fs.readFileSync(path.join(cdn, 'nn-core-api-v1.2.3.cjs')).equals(code))
  assert.equal(
    fs.readFileSync(path.join(cdn, 'nn-core-api-v1.2.3.d.ts'), 'utf8'),
    'export declare const x: 1;\n',
  )
  assert.equal(
    fs.readFileSync(path.join(cdn, 'nn-core-api-v1.2.3.cjs.sha256'), 'utf8'),
    `${sha(code)}  nn-core-api-v1.2.3.cjs\n`,
    '`sha256sum -c` works on the downloaded pair',
  )
})

test('stages nothing when the repository holds no API bundle', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-core-api-cdn-empty-'))
  const cdn = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-core-api-cdn-out-'))
  assert.deepEqual(stageNnCoreApi(root, cdn, '1.2.3'), [])
  assert.deepEqual(fs.readdirSync(cdn), [])
})

test('refuses to publish a bundle whose committed digest does not match its bytes', () => {
  const { root } = makeRepo({ digest: `${'0'.repeat(64)}  nn-core-api.cjs\n` })
  const cdn = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-core-api-cdn-out-'))
  assert.throws(() => stageNnCoreApi(root, cdn, '1.2.3'), /sha256/)
  assert.deepEqual(fs.readdirSync(cdn), [], 'nothing is half-published')
})
