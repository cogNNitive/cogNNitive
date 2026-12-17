const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { parseFocusedYaml } = require('./lib/yaml-parser.js')

test('distributed console assets scaffold and include a domain view and sheet', () => {
  const root = path.resolve(__dirname, '..')
  const manifest = parseFocusedYaml(
    fs.readFileSync(path.join(root, 'manifest/source.yaml'), 'utf8'),
  )
  assert.ok(manifest.skills.some((skill) => skill.name === 'nn-console'))
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-console-distribution-'))
  try {
    const assets = path.join(temp, 'console')
    const domain = path.join(temp, 'domain')
    fs.mkdirSync(assets)
    for (const asset of manifest.console_assets) {
      fs.copyFileSync(path.join(root, asset.file), path.join(assets, path.basename(asset.file)))
    }
    fs.cpSync(path.join(root, 'test/fixtures/testlab'), domain, { recursive: true })
    const exporter = path.join(assets, 'export-console.mjs')
    const run = (...args) => {
      const result = spawnSync(process.execPath, [exporter, domain, ...args], {
        encoding: 'utf8',
        env: { ...process.env, INNFO_CONSOLE_DIR: assets },
      })
      assert.equal(result.status, 0, result.stderr || result.stdout)
    }
    run('--new-view', 'test-view', '--template', 'blank', '--title', 'Test View')
    run('--new-sheet', 'test-sheet', '--concept', 'Procedure', '--title', 'Test Sheet')
    run('--domain', '--no-open')
    const html = fs.readFileSync(path.join(domain, 'domaiNN_console.html'), 'utf8')
    assert.match(html, /test-view/)
    assert.match(html, /test-sheet/)
  } finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
})
