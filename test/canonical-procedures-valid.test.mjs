import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readdir } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const domain = `${root}iNNfo`
const mcp = fileURLToPath(new URL('../iNNfo/packages/nn-mcp/bin/nn-mcp.bundle.js', import.meta.url))
const procedureRoots = [
  'specs/bluepriNNts/domaiNN/procedures',
  'specs/bluepriNNts/procedures/procedures',
  'specs/bluepriNNts/artifacts/procedures',
  'specs/bluepriNNts/sources/procedures',
  'specs/bluepriNNts/changes/procedures',
  'specs/bluepriNNts/users/procedures',
]

async function procedurePaths(dir) {
  const entries = await readdir(`${domain}/${dir}`, { withFileTypes: true })
  const paths = []
  for (const entry of entries) {
    const relative = `${dir}/${entry.name}`
    if (entry.isDirectory()) paths.push(...(await procedurePaths(relative)))
    else if (entry.isFile() && entry.name.endsWith('_procedures_NN.md')) paths.push(relative)
  }
  return paths
}

test('all canonical procedures validate without errors or prose/folder warnings', async () => {
  const server = spawn(process.execPath, [mcp], { cwd: root, stdio: ['pipe', 'pipe', 'pipe'] })
  const pending = new Map()
  let seq = 0
  let stderr = ''
  server.stderr.setEncoding('utf8').on('data', (chunk) => (stderr += chunk))
  server.once('exit', (code) => {
    for (const { reject } of pending.values()) reject(new Error(`nn-mcp exited ${code}: ${stderr}`))
  })
  createInterface({ input: server.stdout }).on('line', (line) => {
    const message = JSON.parse(line)
    const waiter = pending.get(message.id)
    if (!waiter) return
    pending.delete(message.id)
    if (message.error) waiter.reject(new Error(JSON.stringify(message.error)))
    else waiter.resolve(message.result)
  })
  const request = (method, params) =>
    new Promise((resolve, reject) => {
      pending.set(++seq, { resolve, reject })
      server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: seq, method, params })}\n`)
    })
  try {
    await request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'canonical-procedures-validation', version: '1.0.0' },
    })
    server.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`,
    )
    const paths = (await Promise.all(procedureRoots.map(procedurePaths))).flat().sort()
    const results = []
    for (const path of paths) {
      const response = await request('tools/call', {
        name: 'validate_procedure',
        arguments: { domain, path },
      })
      results.push({ path, ...JSON.parse(response.content[0].text) })
    }
    // A `<package>/<slug>` call resolves against the packages a domaiNN installs, and `iNNfo/` is
    // no domaiNN, so this file cannot judge it. scripts/check/check-procedures-runnable.mjs checks every
    // such call against the shipped tree.
    const needsInstalledPackages = (diagnostic) =>
      ['CALL_PACKAGE_NOT_INSTALLED', 'CALL_TARGET_NOT_FOUND'].includes(diagnostic.code) &&
      /calls "[^"/]+\/[^"/]+"/.test(diagnostic.message)
    const failures = results.flatMap((result) => [
      ...result.errors
        .filter((diagnostic) => !needsInstalledPackages(diagnostic))
        .map((diagnostic) => `${result.path}: ${diagnostic.code}: ${diagnostic.message}`),
      ...result.warnings
        .filter((diagnostic) =>
          /prose condition|condition.*prose|folder|directory|FILE_ARTIFACT_MANY_WRITERS|UNPRODUCIBLE_LABEL|DUPLICATE_FIELD/i.test(
            `${diagnostic.code ?? ''} ${diagnostic.message}`,
          ),
        )
        .map((diagnostic) => `${result.path}: ${diagnostic.code}: ${diagnostic.message}`),
    ])
    assert.equal(paths.length, 29, `expected 29 Core procedure documents, found ${paths.length}`)
    assert.equal(failures.length, 0, failures.join('\n'))
  } finally {
    server.stdin.end()
    server.kill()
  }
})
