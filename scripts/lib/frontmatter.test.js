#!/usr/bin/env node

/**
 * scripts/lib/frontmatter.test.js
 *
 * Characterization of the tooling frontmatter readers over one fixture set. Every
 * expectation here is what the readers did before they shared `frontmatter.js`.
 */

const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { pathToFileURL } = require('node:url')

const yaml = require('./yaml-lite.js')

const SCRIPTS = path.resolve(__dirname, '..')

const BLOCK = 'level: 2\nblueprint_version: "V_1-2-3"\nversion: \'2.0.0\'\n# comment\nplain: a b'
const doc = `---\n${BLOCK}\n---\nbody\n`

/** name -> { text, block (strict readers), lite (yaml-lite, throws => null) } */
const FIXTURES = {
  lf: { text: doc, block: BLOCK, lite: BLOCK },
  crlf: {
    text: doc.replace(/\n/g, '\r\n'),
    block: BLOCK.replace(/\n/g, '\r\n'),
    lite: BLOCK,
  },
  bom: { text: `\uFEFF${doc}`, block: null, lite: BLOCK },
  missing: { text: '# title\nbody\n', block: null, lite: null },
  unclosed: { text: '---\nlevel: 2\n', block: null, lite: null },
  leadingBlank: { text: `\n${doc}`, block: null, lite: BLOCK },
  bodyRule: { text: `${doc}\n---\nmore: 1\n---\n`, block: BLOCK, lite: BLOCK },
  onlyBodyRule: { text: 'intro\n---\nk: v\n---\n', block: null, lite: 'k: v' },
  longClose: { text: '---\nk: v\n----\n', block: 'k: v', lite: null },
  empty: { text: '---\n---\n', block: null, lite: '' },
}

async function main() {
  const version = await import(pathToFileURL(path.join(SCRIPTS, 'lib', 'blueprint-version.mjs')))
  const sync = await import(pathToFileURL(path.join(SCRIPTS, 'sync-versions.mjs')))
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'frontmatter-test-'))

  try {
    for (const [name, fx] of Object.entries(FIXTURES)) {
      const specDir = path.join(tmp, name, 'specs', 'demo')
      const skillDir = path.join(tmp, name, 'skills', 'demo')
      fs.mkdirSync(specDir, { recursive: true })
      fs.mkdirSync(skillDir, { recursive: true })
      const spec = path.join(specDir, 'spec_NN.md')
      fs.writeFileSync(spec, fx.text)
      fs.writeFileSync(path.join(skillDir, 'SKILL.md'), fx.text)

      // blueprint-version: raw block, CRLF kept, BOM not stripped.
      assert.strictEqual(version.readFrontmatter(spec), fx.block, `${name}: readFrontmatter`)

      assert.strictEqual(yaml.frontmatterBlock(fx.text), fx.block, `${name}: frontmatterBlock`)

      // yaml-lite: first `---` line anywhere, LF-joined, throws when absent.
      if (fx.lite === null) {
        assert.throws(() => yaml.parseFrontmatter(fx.text), /no YAML frontmatter/, name)
      } else {
        assert.strictEqual(yaml.parseFrontmatter(fx.text), fx.lite, `${name}: parseFrontmatter`)
      }

      const has =
        fx.block === BLOCK || (fx.block !== null && fx.block.includes('blueprint_version'))
      assert.deepStrictEqual(
        sync.collectBlueprintVersions(path.join(tmp, name, 'specs')),
        has ? { demo: 'V_1-2-3' } : {},
        `${name}: blueprint version`,
      )
      const skills = () => sync.collectSkillVersions(path.join(tmp, name, 'skills'))
      // SKILL_VERSION_RE only unwraps double quotes: single quotes stay in the value.
      if (has) assert.deepStrictEqual(skills(), { demo: "'2.0.0'" }, `${name}: skill version`)
      else assert.throws(skills, /no parseable frontmatter version/, name)

      const out = path.join(tmp, name, 'catalog.json')
      const run = spawnSync(
        process.execPath,
        [
          path.join(SCRIPTS, 'blueprint-catalog.mjs'),
          '--release-tag',
          'blueprints-v0.0.0',
          '--root',
          path.join(tmp, name, 'specs'),
          '--out',
          out,
        ],
        { encoding: 'utf8' },
      )
      assert.strictEqual(run.status, 0, run.stderr)
      const catalog = JSON.parse(fs.readFileSync(out, 'utf8'))
      assert.strictEqual(catalog.blueprints.demo?.adopted, has ? 'V_1-2-3' : undefined, name)
    }

    // The bundled copy the skills ship is the same reader.
    const shipped = require('../../skills/nn-preflight/scripts/lib/yaml-lite.js')
    for (const [name, fx] of Object.entries(FIXTURES)) {
      assert.strictEqual(shipped.frontmatterBlock(fx.text), fx.block, `${name}: shipped`)
    }

    assert.deepStrictEqual(yaml.parseFocusedYaml(yaml.parseFrontmatter(FIXTURES.crlf.text)), {
      level: '2',
      blueprint_version: 'V_1-2-3',
      version: '2.0.0',
      plain: 'a b',
    })
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  console.log('frontmatter reader characterization tests passed')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
