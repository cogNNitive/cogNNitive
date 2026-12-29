#!/usr/bin/env node

/**
 * skills/nn-sources/test/unit/test-package-deps.js
 *
 * The nn-sources skill must never depend on the repository that contains it.
 *
 * `"cognnitive": "file:../.."` makes skills/nn-sources depend on the repo root,
 * which contains skills/nn-sources. npm resolves that to a junction at
 * node_modules/cognnitive pointing back into the package, so every `npm install`
 * plants a self-reference loop in the installed skill.
 *
 * Nothing in the skill imports the bare `cognnitive` package: nn-core arrives as
 * scripts/lib/nn-core.generated.cjs, rendered by scripts/build/build-core-mirrors.mjs.
 */

const assert = require('assert')
const fs = require('fs')
const path = require('path')

const SKILL = path.resolve(__dirname, '..', '..')
const REPO_ROOT = path.resolve(SKILL, '..', '..')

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
      console.error(`    ${err.message}`)
      failed++
    }
  }

  console.log('\n--- test-package-deps ---')

  await it('package.json does not depend on the repo that contains the skill', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(SKILL, 'package.json'), 'utf8'))
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) }
    for (const [name, spec] of Object.entries(deps)) {
      if (typeof spec !== 'string') continue
      const isSelfReference =
        /^file:\.\.(\/\.\.)*$/.test(spec) ||
        spec === '.' ||
        spec === './' ||
        spec.startsWith('file:.')
      assert.ok(
        !isSelfReference || name !== 'cognnitive',
        `"${name}": "${spec}" makes the skill depend on the repo containing it ` +
          `(resolved to ${path.relative(SKILL, REPO_ROOT)}), which npm turns into a ` +
          `self-referencing junction at node_modules/${name}`,
      )
    }
  })

  await it('package-lock.json carries no entry for the containing repo', () => {
    const lockPath = path.join(SKILL, 'package-lock.json')
    if (!fs.existsSync(lockPath)) return
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'))
    const rootDeps = (lock.packages && lock.packages[''] && lock.packages[''].dependencies) || {}
    assert.ok(
      !Object.prototype.hasOwnProperty.call(rootDeps, 'cognnitive'),
      'package-lock.json still declares "cognnitive" as a dependency',
    )
    const resolved = Object.keys(lock.packages || {}).filter(
      (p) => p === 'node_modules/cognnitive' || p.startsWith('node_modules/cognnitive/'),
    )
    assert.deepStrictEqual(resolved, [], `package-lock.json still resolves ${resolved.join(', ')}`)
  })

  await it('nn-core still arrives as the generated mirror, not as a package', () => {
    const mirror = path.join(SKILL, 'scripts', 'lib', 'nn-core.generated.cjs')
    assert.ok(fs.existsSync(mirror), 'scripts/lib/nn-core.generated.cjs is missing')
    const mod = require(mirror)
    assert.strictEqual(typeof mod.slugifyHeading, 'function', 'mirror lost slugifyHeading')
    assert.strictEqual(typeof mod.parseCitation, 'function', 'mirror lost parseCitation')
  })

  console.log(`\n  package-deps tests: ${passed} passed, ${failed} failed\n`)
  return { passed, failed }
}

module.exports = { run }

if (require.main === module) {
  run()
    .then((r) => process.exit(r.failed > 0 ? 1 : 0))
    .catch((err) => {
      console.error(err)
      process.exit(1)
    })
}
