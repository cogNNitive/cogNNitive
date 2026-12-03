const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { recordProvenance } = require('./blueprint-provenance.js')
const { reconcileStateWithDisk, recordCliDeliveredSkills } = require('./skills-commands.js')

test('U2-8: reconcileStateWithDisk prunes deleted artifacts and syncs blueprint version from provenance', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-reconcile-'))
  try {
    const skillsDir = path.join(tmp, 'skills')
    const blueprintsDir = path.join(tmp, 'blueprints')
    const mcpDir = path.join(tmp, 'mcp')
    const consoleDir = path.join(tmp, 'console')
    for (const d of [skillsDir, blueprintsDir, mcpDir, consoleDir]) {
      fs.mkdirSync(d, { recursive: true })
    }

    fs.mkdirSync(path.join(skillsDir, 'nn-kept'), { recursive: true })
    fs.mkdirSync(path.join(blueprintsDir, 'coNNtent'), { recursive: true })
    recordProvenance(blueprintsDir, 'coNNtent', {
      source: 'file',
      version: 'V_0-35-5',
      origin: 'D:/packages/conntent_V_0-35-5.zip',
      digests: { 'spec_NN.md': 'sha256:' + 'a'.repeat(64) },
    })
    fs.writeFileSync(path.join(mcpDir, 'nn-mcp.bundle.js'), '// bundle', 'utf8')
    fs.writeFileSync(path.join(consoleDir, 'nn-console.bundle.js'), '// console', 'utf8')

    const state = {
      manifest: 'https://example.invalid/manifest.json',
      skills: {
        'nn-kept': { commit: 'c1', version: 'V_0-1-0' },
        'nn-gone': { commit: 'c1', version: 'V_0-1-0' },
      },
      blueprints: {
        coNNtent: { commit: 'c1', version: 'V_0-35-4' },
        'missing-bp': { commit: 'c2', version: 'V_0-1-0' },
      },
      mcp: {
        'nn-mcp': { commit: 'c3' },
        'old-mcp': { commit: 'c3' },
      },
      console: {
        'nn-console.bundle.js': { commit: 'c4' },
        'gone.css': { commit: 'c4' },
      },
      cli: {
        hyperframes: { version: '0.8.192', source_skill: 'nn-kept' },
        orphanCli: { version: '1.0.0', source_skill: 'nn-gone' },
      },
      projections: {},
    }

    const changed = reconcileStateWithDisk(state, { skillsDir, blueprintsDir, mcpDir, consoleDir })
    assert.equal(changed, true)
    assert.deepEqual(Object.keys(state.skills), ['nn-kept'])
    assert.deepEqual(Object.keys(state.blueprints), ['coNNtent'])
    assert.equal(state.blueprints.coNNtent.version, 'V_0-35-5')
    assert.deepEqual(Object.keys(state.mcp), ['nn-mcp'])
    assert.deepEqual(Object.keys(state.console), ['nn-console.bundle.js'])
    assert.deepEqual(Object.keys(state.cli), ['hyperframes'])
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})

test('U2-8: recordCliDeliveredSkills runs non-interactively and enforces timeout on hanging CLI', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-cli-timeout-'))
  const prevTimeout = process.env.SM_CLI_SKILLS_TIMEOUT_MS
  try {
    const skillDir = path.join(tmp, 'nn-video')
    const binDir = path.join(skillDir, 'node_modules', '.bin')
    const cliPkg = path.join(skillDir, 'node_modules', 'hyperframes')
    fs.mkdirSync(binDir, { recursive: true })
    fs.mkdirSync(cliPkg, { recursive: true })
    fs.writeFileSync(
      path.join(cliPkg, 'package.json'),
      JSON.stringify({ name: 'hyperframes', version: '0.8.192' }),
    )

    // Simulate a CLI binary that reads stdin (immediately EOF because stdio[0]='ignore') or sleeps past timeout
    const jsHelper = path.join(binDir, 'hyperframes-sleep.js')
    fs.writeFileSync(
      jsHelper,
      'process.chdir(require("os").tmpdir()); setTimeout(() => process.exit(0), 600);',
      'utf8',
    )
    if (process.platform === 'win32') {
      fs.writeFileSync(path.join(binDir, 'hyperframes.cmd'), `@node "${jsHelper}" %*\r\n`, 'utf8')
    } else {
      fs.writeFileSync(
        path.join(binDir, 'hyperframes'),
        `#!/bin/sh\nexec node "${jsHelper}" "$@"\n`,
        {
          mode: 0o755,
        },
      )
    }

    process.env.SM_CLI_SKILLS_TIMEOUT_MS = '150'
    const state = { skills: {}, cli: {} }
    const start = Date.now()
    recordCliDeliveredSkills(
      { cli: [{ name: 'hyperframes', agent_skills: true }] },
      skillDir,
      'nn-video',
      state,
    )
    const elapsed = Date.now() - start

    assert.ok(elapsed < 3000, `expected bounded timeout (<3000ms), got ${elapsed}ms`)
    assert.equal(state.cli.hyperframes.version, '0.8.192')
    assert.equal(state.cli.hyperframes.source_skill, 'nn-video')
  } finally {
    if (prevTimeout === undefined) delete process.env.SM_CLI_SKILLS_TIMEOUT_MS
    else process.env.SM_CLI_SKILLS_TIMEOUT_MS = prevTimeout
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 15, retryDelay: 100 })
  }
})
