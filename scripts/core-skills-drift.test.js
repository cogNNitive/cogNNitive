/**
 * scripts/core-skills-drift.test.js
 *
 * Guards the core skills the bundle distributes against drifting from the code they
 * describe: skill names, the entry menu, the shipped procedures and the MCP tools.
 * Zero external test framework dependencies (runs with plain node).
 */

const fs = require('fs')
const path = require('path')
const assert = require('assert')
const { parseFocusedYaml } = require('./lib/yaml-parser.js')

const ROOT = path.resolve(__dirname, '..')
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8')

const manifest = parseFocusedYaml(read('manifest', 'source.yaml')) || {}
const SKILLS = (manifest.skills || []).map((s) => s.name)
const SKILL_TEXT = new Map(SKILLS.map((n) => [n, read('skills', n, 'SKILL.md')]))
const ALL_TEXT = [...SKILL_TEXT.values()].join('\n')

/** Names that are not skills but share the `nn-` prefix. */
const NOT_A_SKILL = new Set(['nn-mcp', 'nn-core', 'nn-model', 'nn-drafts', 'nn-console'])

/** Backticked `nn-*` tokens in a text that name no distributed skill. */
function danglingSkillNames(text, skills) {
  const known = new Set(skills)
  return [...new Set(text.match(/`nn-[a-z]+(?:-[a-z]+)*`/g) || [])]
    .map((t) => t.slice(1, -1))
    .filter((t) => !known.has(t) && !NOT_A_SKILL.has(t))
}

/** Runner ids derive from procedure filenames, not the Procedure element slug. */
function shippedProcedureSlugs() {
  const root = path.join(ROOT, 'iNNfo', 'specs', 'bluepriNNts')
  const slugs = []
  for (const bp of fs.readdirSync(root)) {
    const dir = path.join(root, bp, 'procedures')
    if (!fs.existsSync(dir)) continue
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('_procedures_NN.md') || f.startsWith('usage')) continue
      slugs.push(
        f
          .replace(/_procedures_NN\.md$/, '')
          .toLowerCase()
          .replace(/_/g, '-'),
      )
    }
  }
  return slugs
}

/** Tool names the MCP server registers. */
function mcpToolNames() {
  const dir = ['iNNfo', 'packages', 'nn-mcp', 'src', 'tools', 'registry']
  const src = fs
    .readdirSync(path.join(ROOT, ...dir))
    .map((f) => read(...dir, f))
    .join('\n')
  return [...src.matchAll(/^ {4}name: '([a-z_]+)',/gm)].map((m) => m[1])
}

let passed = 0
let failed = 0
const test = (name, fn) => {
  try {
    fn()
    console.log(`✔ ${name}`)
    passed++
  } catch (err) {
    console.error(`✖ ${name}`)
    console.error(err)
    failed++
  }
}

test('every distributed core skill name starts with nn and matches its folder and frontmatter', () => {
  assert.ok(SKILLS.length > 0, 'the manifest declares skills')
  for (const name of SKILLS) {
    assert.ok(/^nn(-[a-z]+)*$/.test(name), `${name} must be nn or start with nn-`)
    const fm = /^name:\s*(\S+)/m.exec(SKILL_TEXT.get(name))
    assert.strictEqual(fm && fm[1], name, `skills/${name}/SKILL.md frontmatter name`)
  }
})

test('every `requires` entry names a distributed skill', () => {
  for (const s of manifest.skills || []) {
    for (const r of s.requires || []) assert.ok(SKILLS.includes(r), `${s.name} requires ${r}`)
  }
})

test('no distributed skill names a skill that is not distributed', () => {
  for (const [name, text] of SKILL_TEXT) {
    assert.deepStrictEqual(danglingSkillNames(text, SKILLS), [], `${name} names a missing skill`)
  }
})

test('the nn menu letters match the manifest description of nn', () => {
  const fromManifest = (/job loop menu \(([^)]*)\)/.exec(
    (manifest.skills.find((s) => s.name === 'nn') || {}).description || '',
  ) || [null, ''])[1].match(/\[([a-z])\]/g)
  const fromSkill = SKILL_TEXT.get('nn').match(/^\[([a-z])\] /gm)
  assert.ok(fromManifest && fromManifest.length > 0, 'the manifest description lists the menu')
  for (const letter of fromManifest) {
    assert.ok(fromSkill.includes(letter + ' '), `nn SKILL.md has no ${letter} menu line`)
  }
})

test('every shipped procedure is named in nn-procedures', () => {
  const slugs = shippedProcedureSlugs()
  assert.ok(slugs.length >= 13, `found ${slugs.length} shipped procedures`)
  const owner = SKILL_TEXT.get('nn-procedures')
  const missing = slugs.filter((s) => !owner.includes('`' + s + '`'))
  assert.deepStrictEqual(missing, [], 'procedures no skill tells an agent about')
})

test('every MCP tool is documented in a distributed skill', () => {
  const tools = mcpToolNames()
  assert.ok(tools.length >= 30, `found ${tools.length} registered tools`)
  const missing = tools.filter((t) => !new RegExp('\\b' + t + '\\b').test(ALL_TEXT))
  assert.deepStrictEqual(missing, [], 'tools no skill documents')
})

test('the guards can go red: planted drift is flagged', () => {
  assert.deepStrictEqual(danglingSkillNames('see `nn-site-generator`', SKILLS), [
    'nn-site-generator',
  ])
  assert.deepStrictEqual(danglingSkillNames('see `nn-procedures`', SKILLS), [])
  assert.ok(!/^nn(-[a-z]+)*$/.test('procedures'), 'a name without the prefix is refused')
})

console.log(`\nAll core-skills-drift tests finished: ${passed} passed, ${failed} failed.`)
if (failed > 0) process.exit(1)
