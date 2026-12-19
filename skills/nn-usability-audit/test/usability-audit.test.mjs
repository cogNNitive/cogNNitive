// Contract of the nn-usability-audit skill: the sandbox never touches the real domaiNN, the driver
// degrades to an install recipe without Playwright, and the skill text keeps its four phases.
import assert from 'node:assert/strict'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  INSTALL_RECIPE,
  loadPlaywright,
  parseArgs,
  runActions,
} from '../scripts/console-driver.mjs'
import { findServeScript, isInside, prepareSandbox } from '../scripts/prepare-sandbox.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SKILL_DIR = path.resolve(HERE, '..')
const SERVE_SCRIPT = path.resolve(SKILL_DIR, '..', 'nn-navigation', 'scripts', 'serve-console.mjs')
const SKILL = readFileSync(path.join(SKILL_DIR, 'SKILL.md'), 'utf8')

function tempDir(label) {
  return mkdtempSync(path.join(tmpdir(), `nn-ua-${label}-`))
}

/** A minimal domaiNN with files the copy must keep and folders it must leave behind. */
function fakeDomain() {
  const dir = tempDir('domain')
  writeFileSync(path.join(dir, 'domaiNN_NN.md'), '# domaiNN\n')
  writeFileSync(path.join(dir, 'domaiNN_console.html'), '<html></html>')
  mkdirSync(path.join(dir, 'procedures'))
  writeFileSync(path.join(dir, 'procedures', 'x_procedures_NN.md'), '# x\n')
  for (const skipped of ['node_modules', '.git', '.cache']) {
    mkdirSync(path.join(dir, skipped))
    writeFileSync(path.join(dir, skipped, 'f.txt'), 'x')
  }
  return dir
}

function snapshot(dir) {
  const out = {}
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) walk(p)
      else out[path.relative(dir, p)] = readFileSync(p, 'utf8')
    }
  }
  walk(dir)
  return out
}

describe('prepareSandbox', () => {
  it('copies the domaiNN, makes an empty home, and leaves the original untouched', () => {
    const domain = fakeDomain()
    const out = path.join(tempDir('out'), 'audit')
    const before = snapshot(domain)
    try {
      const sb = prepareSandbox({ domain, out, port: 9123, serveScript: SERVE_SCRIPT })
      assert.deepEqual(snapshot(domain), before)
      assert.ok(existsSync(path.join(sb.domain, 'procedures', 'x_procedures_NN.md')))
      for (const skipped of ['node_modules', '.git', '.cache'])
        assert.ok(!existsSync(path.join(sb.domain, skipped)))
      assert.deepEqual(readdirSync(sb.home), [], 'HOME starts empty')
      assert.deepEqual(readdirSync(sb.profile), [], 'the browser profile starts empty')
      assert.equal(sb.env.HOME, sb.home)
      assert.equal(sb.env.USERPROFILE, sb.home)
      assert.equal(sb.serve.url, 'http://127.0.0.1:9123/domaiNN_console.html')
      assert.deepEqual(sb.serve.args, [sb.domain, '--port', '9123'])
      assert.ok(existsSync(sb.serve.script), 'the nn-navigation serve script is used')
    } finally {
      rmSync(domain, { recursive: true, force: true })
      rmSync(path.dirname(out), { recursive: true, force: true })
    }
  })

  it('refuses an audit folder inside the domaiNN, and writes nothing', () => {
    const domain = fakeDomain()
    const before = snapshot(domain)
    try {
      assert.throws(
        () => prepareSandbox({ domain, out: path.join(domain, 'audit') }),
        /must not contain each other/,
      )
      assert.deepEqual(snapshot(domain), before)
      assert.ok(!existsSync(path.join(domain, 'audit')))
    } finally {
      rmSync(domain, { recursive: true, force: true })
    }
  })

  it('refuses a folder that is not a domaiNN and a non-empty audit folder', () => {
    const notDomain = tempDir('plain')
    const domain = fakeDomain()
    const busy = tempDir('busy')
    writeFileSync(path.join(busy, 'keep.txt'), 'x')
    try {
      assert.throws(
        () => prepareSandbox({ domain: notDomain, out: path.join(tempDir('o'), 'a') }),
        /not a domaiNN folder/,
      )
      assert.throws(() => prepareSandbox({ domain, out: busy }), /not empty/)
    } finally {
      for (const d of [notDomain, domain, busy]) rmSync(d, { recursive: true, force: true })
    }
  })

  it('writes nothing when the serve script cannot be found', () => {
    const domain = fakeDomain()
    const out = path.join(tempDir('o'), 'a')
    try {
      assert.throws(
        () => prepareSandbox({ domain, out, lookup: { env: {}, cwd: out, home: out } }),
        /serve-console\.mjs not found/,
      )
      assert.ok(!existsSync(out))
    } finally {
      rmSync(domain, { recursive: true, force: true })
    }
  })

  it('findServeScript prefers the explicit path, then the environment', () => {
    const dir = tempDir('serve')
    const a = path.join(dir, 'a.mjs')
    const b = path.join(dir, 'b.mjs')
    writeFileSync(a, '')
    writeFileSync(b, '')
    try {
      assert.equal(
        findServeScript({ explicit: a, env: { NN_SERVE_CONSOLE: b }, cwd: dir, home: dir }),
        a,
      )
      assert.equal(findServeScript({ env: { NN_SERVE_CONSOLE: b }, cwd: dir, home: dir }), b)
      assert.equal(findServeScript({ env: {}, cwd: dir, home: dir }), undefined)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('isInside is true for the folder itself and its children only', () => {
    assert.ok(isInside('/a/b', '/a/b'))
    assert.ok(isInside('/a/b', '/a/b/c'))
    assert.ok(!isInside('/a/b', '/a/bc'))
    assert.ok(!isInside('/a/b', '/a'))
  })
})

describe('console-driver', () => {
  it('without Playwright it fails with the install recipe, not a stack trace', async () => {
    const empty = tempDir('nopw')
    try {
      await assert.rejects(loadPlaywright({ bases: [empty] }), (/** @type {any} */ err) => {
        assert.equal(err.code, 'PLAYWRIGHT_NOT_FOUND')
        assert.equal(err.message, INSTALL_RECIPE)
        assert.match(err.message, /npm install --prefix .* playwright/)
        assert.match(err.message, /cli\.js install chromium/)
        return true
      })
    } finally {
      rmSync(empty, { recursive: true, force: true })
    }
  })

  it('resolves a Playwright installed in the folder NN_AUDIT_PLAYWRIGHT names', async () => {
    const tools = tempDir('pw')
    const pkg = path.join(tools, 'node_modules', 'playwright')
    mkdirSync(pkg, { recursive: true })
    writeFileSync(path.join(pkg, 'package.json'), '{"name":"playwright","main":"index.js"}')
    writeFileSync(path.join(pkg, 'index.js'), 'module.exports = { chromium: { marker: 1 } }')
    try {
      const api = await loadPlaywright({
        env: { NN_AUDIT_PLAYWRIGHT: tools },
        cwd: tempDir('cwd'),
        bases: [tools],
      })
      assert.equal(api.chromium.marker, 1)
    } finally {
      rmSync(tools, { recursive: true, force: true })
    }
  })

  it('the skill folder ships no package.json or lockfile', () => {
    for (const f of ['package.json', 'package-lock.json', 'node_modules']) {
      assert.ok(!existsSync(path.join(SKILL_DIR, f)), `${f} must not exist in the skill`)
    }
  })

  it('requires a profile and something to do', () => {
    assert.throws(() => parseArgs(['--actions', 'a.json']), /--profile/)
    assert.throws(() => parseArgs(['--profile', 'p']), /--actions/)
    assert.deepEqual(parseArgs(['--profile', 'p', '--url', 'u', '--headed']), {
      headed: true,
      profile: 'p',
      url: 'u',
    })
  })

  it('runActions reports each action, goes on after a failure, and stops on nothing', async () => {
    const calls = []
    const locator = (sel) => ({
      first: () => ({
        click: async () => {
          calls.push(`click ${sel}`)
          if (sel === 'bad') throw new Error('timeout\nlong log')
        },
        fill: async (v) => calls.push(`fill ${sel}=${v}`),
      }),
      innerText: async () => 'Mark as done — Run is paused.',
    })
    const page = {
      goto: async (u) => calls.push(`goto ${u}`),
      reload: async () => calls.push('reload'),
      locator,
      getByRole: (role, o) => ({
        last: () => ({ click: async () => calls.push(`${role} ${o.name} exact=${o.exact}`) }),
      }),
      waitForTimeout: async () => {},
      keyboard: { type: async () => {}, press: async (k) => calls.push(`press ${k}`) },
      evaluate: async () => 'clip text',
      screenshot: async ({ path: p }) => calls.push(`shot ${path.basename(p)}`),
    }
    const written = []
    const results = await runActions(
      page,
      [
        { goto: 'http://x/#a' },
        { click: 'bad' },
        { button: 'Mark as done' },
        { fill: ['#n', 'Ana'] },
        { expect: 'paused' },
        { expect: 'nope' },
        { shot: 's1' },
        { clip: 'c.txt' },
        { nonsense: 1 },
        { reload: true },
      ],
      { shots: '/s', tag: 't', write: (f, t) => written.push([path.basename(f), t]) },
    )
    assert.deepEqual(
      results.map((r) => r.ok),
      [true, false, true, true, true, false, true, true, false, true],
    )
    assert.equal(results[1].error, 'timeout', 'only the first line of the error is kept')
    assert.match(results[8].error, /unknown action/)
    assert.deepEqual(written, [['c.txt', 'clip text']])
    assert.ok(calls.includes('button Mark as done exact=true'))
    assert.ok(calls.includes('shot t-s1.png'))
  })
})

describe('SKILL.md contract', () => {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(SKILL)[1]

  it('names its triggers in English and Spanish', () => {
    for (const t of [
      'usability audit',
      'usability test',
      'simulate procedure',
      'simulacro',
      'auditoría de usabilidad',
      'handoff test',
      'user-flow simulation',
    ]) {
      assert.ok(fm.includes(t), `description names "${t}"`)
    }
  })

  it('keeps the four phases in order, with the two stops', () => {
    const at = (h) => SKILL.indexOf(h)
    const phases = [
      '## 1. Phase 1: Pick',
      '## 2. Phase 2: Simulate',
      '## 3. Phase 3: Report',
      '## 4. Phase 4: Decide',
    ]
    phases.forEach((h, i) =>
      assert.ok(at(h) > (i ? at(phases[i - 1]) : 0), `${h} exists, after the previous one`),
    )
    assert.match(SKILL, /list_blueprint_procedures/)
    assert.match(SKILL, /\*\*Stop and wait\.\*\*/)
    assert.match(
      SKILL,
      /\*\*all\*\*, \*\*pick some\*\*.*\*\*file them as an issue\*\*, \*\*not now\*\*/,
    )
  })

  it('protects the real domaiNN and separates the roles', () => {
    assert.match(SKILL, /passes that copy as `domain`/)
    for (const tool of [
      'procedure_start',
      'procedure_state',
      'procedure_record',
      'procedure_pending',
      'import_console',
    ]) {
      assert.ok(SKILL.includes(tool), `names ${tool}`)
    }
    assert.match(SKILL, /never recorded by the agent/)
  })

  it('every file the skill lists exists', () => {
    for (const f of [
      'scripts/prepare-sandbox.mjs',
      'scripts/console-driver.mjs',
      'references/checklist.md',
      'references/report-template.md',
    ]) {
      assert.ok(SKILL.includes('`' + f + '`'), `SKILL.md lists ${f}`)
      assert.ok(existsSync(path.join(SKILL_DIR, f)), `${f} exists`)
    }
  })
})
