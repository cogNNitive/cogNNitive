const assert = require('assert')
const fs = require('fs')
const path = require('path')
const converters = require('../../scripts/lib/scanner-converters')
const processImages = require('../../scripts/process-images')

const SCRIPTS = path.resolve(__dirname, '..', '..', 'scripts')

async function run() {
  let passed = 0
  let failed = 0

  async function it(desc, fn) {
    try {
      await fn()
      console.log(`  PASS: ${desc}`)
      passed++
    } catch (err) {
      console.error(`  FAIL: ${desc}`)
      console.error(err)
      failed++
    }
  }

  console.log('\n--- test-optional-deps ---')

  await it('a missing converter dependency is skipped with an install hint, never installed', async () => {
    const deps = { '.zzz': { pkg: 'nn-missing-optional-dep', label: 'ZZZ' } }
    const res = await converters.ensureDependency('.zzz', deps)
    assert.strictEqual(res.ok, false)
    assert.ok(/is not installed/.test(res.reason), res.reason)
    assert.ok(res.reason.includes('npm install nn-missing-optional-dep'), res.reason)
  })

  await it('an installed dependency passes', async () => {
    const res = await converters.ensureDependency('.zzz', { '.zzz': { pkg: 'fs', label: 'fs' } })
    assert.strictEqual(res.ok, true)
  })

  await it('process-images fails with an install hint when sharp is missing', async () => {
    let error = null
    try {
      processImages.loadSharp(() => {
        throw Object.assign(new Error("Cannot find module 'sharp'"), { code: 'MODULE_NOT_FOUND' })
      })
    } catch (err) {
      error = err
    }
    assert.ok(error, 'loadSharp throws')
    assert.ok(/npm install sharp/.test(error.message), error.message)
  })

  await it('no nn-sources script runs npm install at runtime', async () => {
    for (const rel of ['process-images.js', 'lib/scanner-converters.js']) {
      const src = fs.readFileSync(path.join(SCRIPTS, rel), 'utf8')
      assert.ok(!/execSync\(\s*[`'"]npm install/.test(src), `${rel} runs npm install`)
    }
  })

  return { passed, failed }
}

module.exports = { run }
