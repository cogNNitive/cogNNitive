'use strict'

const { test, describe, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { execFileSync } = require('node:child_process')
const { createHash } = require('node:crypto')

const { verifyRepo } = require('./blueprint-repo-check.js')

const digestOf = (bytes) => 'sha256:' + createHash('sha256').update(bytes).digest('hex')

let repo
const git = (...args) =>
  execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

function writePackage(name, versions, { indexName = name } = {}) {
  mkdirSync(join(repo, name), { recursive: true })
  const entries = versions.map(([version, bytes]) => {
    const file = `${name}_${version}.zip`
    writeFileSync(join(repo, name, file), bytes)
    return { version, file, digest: digestOf(bytes) }
  })
  writeFileSync(
    join(repo, name, 'versions.json'),
    JSON.stringify({ ...(indexName ? { name: indexName } : {}), versions: entries }, null, 2),
  )
  writeFileSync(
    join(repo, name, 'blueprint.json'),
    JSON.stringify({ name, version: versions.at(-1)[0] }),
  )
}

function commitAll(message) {
  git('add', '-A')
  git('commit', '-q', '-m', message)
  return git('rev-parse', 'HEAD').trim()
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'bp-repo-check-'))
  git('init', '-q', '-b', 'main')
  git('config', 'user.email', 'test@example.test')
  git('config', 'user.name', 'test')
  git('config', 'core.autocrlf', 'false')
  writePackage('innovation', [['V_0-4-1', 'zip-041']])
  writePackage('metrics', [['V_0-3-0', 'zip-030']], { indexName: null })
})

afterEach(() => rmSync(repo, { recursive: true, force: true }))

describe('verifyRepo', () => {
  test('a PR adding a new version passes and names the changed package', () => {
    const base = commitAll('base')
    writePackage('innovation', [
      ['V_0-4-1', 'zip-041'],
      ['V_0-4-2', 'zip-042'],
    ])
    commitAll('add V_0-4-2')
    const result = verifyRepo(repo, { baseRef: base })
    assert.deepEqual(result.errors, [])
    assert.deepEqual(result.changed, ['innovation'])
  })

  test('refuses an archive whose bytes do not match its index digest', () => {
    const base = commitAll('base')
    writeFileSync(join(repo, 'innovation', 'innovation_V_0-4-1.zip'), 'tampered')
    commitAll('tamper')
    const { errors } = verifyRepo(repo, { baseRef: base })
    assert.ok(errors.some((e) => e.includes('innovation_V_0-4-1.zip') && e.includes('digest')))
  })

  test('refuses an index entry whose archive is missing', () => {
    const base = commitAll('base')
    rmSync(join(repo, 'innovation', 'innovation_V_0-4-1.zip'))
    commitAll('drop archive')
    const { errors } = verifyRepo(repo, { baseRef: base })
    assert.ok(errors.some((e) => e.includes('innovation_V_0-4-1.zip') && e.includes('missing')))
  })

  test('refuses a changed archive for an existing version', () => {
    const base = commitAll('base')
    writePackage('innovation', [['V_0-4-1', 'rebuilt-041']])
    commitAll('rebuild V_0-4-1')
    const { errors } = verifyRepo(repo, { baseRef: base })
    assert.ok(errors.some((e) => e.includes('V_0-4-1') && e.includes('existing version')))
  })

  test('refuses removing a published version from the index', () => {
    const base = commitAll('base')
    writePackage('innovation', [['V_0-4-2', 'zip-042']])
    commitAll('replace the index')
    const { errors } = verifyRepo(repo, { baseRef: base })
    assert.ok(errors.some((e) => e.includes('V_0-4-1') && e.includes('removed')))
  })

  test('refuses deleting a whole published package directory', () => {
    const base = commitAll('base')
    rmSync(join(repo, 'innovation'), { recursive: true, force: true })
    commitAll('delete the package')
    const { errors } = verifyRepo(repo, { baseRef: base })
    assert.ok(
      errors.some((e) => e.includes('innovation V_0-4-1') && e.includes('removed from the index')),
    )
  })

  test('a changed package must carry its own name in versions.json', () => {
    const base = commitAll('base')
    writePackage(
      'metrics',
      [
        ['V_0-3-0', 'zip-030'],
        ['V_0-3-1', 'zip-031'],
      ],
      { indexName: null },
    )
    commitAll('metrics without a name')
    const missing = verifyRepo(repo, { baseRef: base }).errors
    assert.ok(missing.some((e) => e.includes('metrics/versions.json') && e.includes('name')))

    writePackage(
      'metrics',
      [
        ['V_0-3-0', 'zip-030'],
        ['V_0-3-1', 'zip-031'],
      ],
      { indexName: 'innovation' },
    )
    commitAll('metrics with the wrong name')
    const wrong = verifyRepo(repo, { baseRef: base }).errors
    assert.ok(wrong.some((e) => e.includes('metrics/versions.json') && e.includes('"innovation"')))
  })

  test('an untouched package without a name is not held to the name rule', () => {
    const base = commitAll('base')
    writePackage('innovation', [
      ['V_0-4-1', 'zip-041'],
      ['V_0-4-2', 'zip-042'],
    ])
    commitAll('only innovation changes')
    assert.deepEqual(verifyRepo(repo, { baseRef: base }).errors, [])
  })
})
