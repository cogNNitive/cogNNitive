const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const evictSkillsCommands = require('./lib/test-fixtures/evict-skills-commands.js')

test('a core blueprint install fails rather than silently dropping package procedures', async () => {
  const clientPath = require.resolve('./lib/github-client.js')
  const commandsPath = require.resolve('./lib/skills-commands.js')
  const client = require(clientPath)
  const original = client.downloadFile
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-core-install-'))
  try {
    client.downloadFile = async (url, dest) => {
      if (url.includes('codeload.github.com')) throw new Error('archive unavailable')
      fs.writeFileSync(dest, '# spec only\n')
    }
    evictSkillsCommands()
    const { installBlueprintAtCommit } = require(commandsPath)
    await assert.rejects(
      installBlueprintAtCommit(
        {
          name: 'procedures',
          repo: 'o/r',
          path: 'iNNfo/specs/bluepriNNts/procedures/spec_NN.md',
          commit: 'abc1234',
        },
        path.join(root, 'blueprints'),
        { skills: {}, blueprints: {}, projections: {} },
        path.join(root, 'skills'),
      ),
      /archive unavailable/,
    )
    assert.equal(fs.existsSync(path.join(root, 'blueprints', 'procedures.md')), false)
  } finally {
    client.downloadFile = original
    evictSkillsCommands()
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the procedures package survives installation, hydration and discovery', async () => {
  const client = require('./lib/github-client.js')
  const atomic = require('./lib/atomic-fs.js')
  const commandsPath = require.resolve('./lib/skills-commands.js')
  const download = client.downloadFile
  const extract = atomic.extractTarball
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-core-chain-'))
  try {
    client.downloadFile = async (_url, dest) => fs.writeFileSync(dest, 'archive')
    atomic.extractTarball = (_archive, dest) => {
      const source = path.resolve(__dirname, '../iNNfo/specs/bluepriNNts/procedures')
      const target = path.join(dest, 'repo', 'iNNfo/specs/bluepriNNts/procedures')
      fs.cpSync(source, target, { recursive: true })
    }
    evictSkillsCommands()
    const { installBlueprintAtCommit } = require(commandsPath)
    const globalDir = path.join(root, 'bluepriNNts')
    const skillsDir = path.join(root, 'skills')
    const domain = path.join(root, 'domain')
    fs.mkdirSync(domain)
    await installBlueprintAtCommit(
      {
        name: 'procedures',
        repo: 'o/r',
        path: 'iNNfo/specs/bluepriNNts/procedures/spec_NN.md',
        commit: 'chain-test',
      },
      globalDir,
      { skills: {}, blueprints: {}, projections: {} },
      skillsDir,
    )
    const { hydrateBlueprint, listBlueprintProcedures } =
      await import('@cognnitive/nn-core/engine/spec')
    await hydrateBlueprint(domain, 'procedures', { globalDir })
    const installed = path.join(
      domain,
      'specs/bluepriNNts/procedures/procedures/document_sop_procedures_NN.md',
    )
    assert.ok(fs.existsSync(installed))
    const result = await listBlueprintProcedures(
      domain,
      { blueprint_name: 'procedures' },
      { globalDir },
    )
    assert.ok(
      result.procedures.some((proc) => proc.path === 'procedures/document_sop_procedures_NN.md'),
    )
  } finally {
    client.downloadFile = download
    atomic.extractTarball = extract
    evictSkillsCommands()
    fs.rmSync(root, { recursive: true, force: true })
  }
})
