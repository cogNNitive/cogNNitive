const assert = require('assert')
const { createNormalizer } = require('../../scripts/lib/normalizer')

const md = (frontmatter) => Buffer.from(`---\n${frontmatter}\n---\n# Title\n\nBody.\n`, 'utf8')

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

  console.log('\n--- test-normalizer-metadata ---')
  const normalize = createNormalizer({ projectDir: process.cwd() })

  await it('cited_works in the raw frontmatter is carried to the sidecar metadata', async () => {
    const { metadata } = await normalize({
      path: 'sources/import/a.md',
      ext: 'md',
      bytes: md('cited_works:\n  - Smith 2020'),
    })
    assert.deepStrictEqual(metadata.cited_works, ['Smith 2020'])
  })

  await it('a references key is not an alias of cited_works', async () => {
    const { metadata } = await normalize({
      path: 'sources/import/a.md',
      ext: 'md',
      bytes: md('references:\n  - Smith 2020'),
    })
    assert.strictEqual(metadata.cited_works, undefined)
  })

  return { passed, failed }
}

module.exports = { run }
