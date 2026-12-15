// Behaviour of `scripts/serve-console.mjs`: the loopback HTTP server that lets a console
// deep link reach T3 Code's chat as a normal clickable `http://127.0.0.1:<port>/…` URL
// (the `file:` scheme is turned into a file chip that drops the `#…` fragment).
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'

import { deepLinkUrl, parseArgs, serveConsole } from './serve-console.mjs'

const HERE = new URL('.', import.meta.url)

async function tempDomain() {
  const dir = await mkdtemp(join(tmpdir(), 'nn-serve-console-'))
  await mkdir(join(dir, 'sub'), { recursive: true })
  await writeFile(join(dir, 'domaiNN_NN.md'), '# NN domaiNN\n')
  await writeFile(join(dir, 'domaiNN_console.html'), '<!doctype html><title>console</title>')
  await writeFile(join(dir, 'sub', 'extra.json'), '{"ok":true}')
  return dir
}

function get(url) {
  return fetch(url)
}

describe('serveConsole', () => {
  it('serves the domain console with the fragment-safe no-store headers', async () => {
    const dir = await tempDomain()
    const srv = await serveConsole(dir, { port: 0 })
    try {
      assert.match(srv.url, /^http:\/\/127\.0\.0\.1:\d+\/$/)
      const res = await get(srv.url)
      assert.equal(res.status, 200)
      assert.match(res.headers.get('content-type') ?? '', /text\/html/)
      assert.equal(res.headers.get('cache-control'), 'no-store')
      assert.match(await res.text(), /<title>console<\/title>/)
    } finally {
      await srv.close()
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('serves files beside the console (the console is one file, but export assets can sit next to it)', async () => {
    const dir = await tempDomain()
    const srv = await serveConsole(dir, { port: 0 })
    try {
      const res = await get(`${srv.url}sub/extra.json`)
      assert.equal(res.status, 200)
      assert.match(res.headers.get('content-type') ?? '', /application\/json/)
      assert.deepEqual(await res.json(), { ok: true })
    } finally {
      await srv.close()
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('refuses path traversal and unknown files with 404', async () => {
    const dir = await tempDomain()
    const srv = await serveConsole(dir, { port: 0 })
    try {
      const sneaky = await get(`${srv.url}..%2F..%2Fetc%2Fpasswd`)
      assert.equal(sneaky.status, 404)
      const missing = await get(`${srv.url}nope.html`)
      assert.equal(missing.status, 404)
    } finally {
      await srv.close()
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('refuses a folder that carries no domaiNN_console.html', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nn-serve-empty-'))
    try {
      await writeFile(join(dir, 'domaiNN_NN.md'), '# NN domaiNN\n')
      await assert.rejects(() => serveConsole(dir, { port: 0 }), /domaiNN_console\.html/)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('builds a deep link on its own origin, keeping the fragment intact', async () => {
    const dir = await tempDomain()
    const srv = await serveConsole(dir, { port: 0 })
    try {
      const link = deepLinkUrl(
        srv.url,
        '#navigator&focus=NN_Resources_resources&concept=Resource&element=NN_Resources_resources%40r1',
      )
      assert.ok(link.startsWith(srv.url))
      assert.ok(link.includes('#navigator&focus=NN_Resources_resources'))
      const res = await get(link)
      assert.equal(res.status, 200)
    } finally {
      await srv.close()
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('parseArgs', () => {
  it('accepts a folder and a port', () => {
    assert.deepEqual(parseArgs(['D:/domains/iNNtake_NN', '--port', '8899']), {
      domain: 'D:/domains/iNNtake_NN',
      port: 8899,
      host: '127.0.0.1',
    })
  })

  it('defaults to the default port and loopback host', () => {
    assert.equal(parseArgs(['D:/domains/iNNtake_NN']).port, 8899)
    assert.equal(parseArgs(['D:/domains/iNNtake_NN']).host, '127.0.0.1')
  })

  it('refuses to bind a non-loopback host', () => {
    assert.throws(
      () => parseArgs(['D:/domains/iNNtake_NN', '--host', '0.0.0.0']),
      /loopback|127\.0\.0\.1/,
    )
  })

  it('refuses a bad port', () => {
    assert.throws(() => parseArgs(['D:/domains/iNNtake_NN', '--port', 'nope']), /port/)
  })
})

/** Starts the CLI on `script` and resolves with the URL it prints; the child is returned to kill. */
async function startCli(script, dir) {
  const child = spawn(process.execPath, [script, dir, '--port', '0'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const url = await new Promise((resolve, reject) => {
    let out = ''
    const timer = setTimeout(() => reject(new Error(`no url printed; output: ${out}`)), 5000)
    child.stdout.on('data', (chunk) => {
      out += String(chunk)
      const m = out.match(/http:\/\/127\.0\.0\.1:\d+\//)
      if (m) {
        clearTimeout(timer)
        resolve(m[0])
      }
    })
    child.stderr.on('data', (chunk) => (out += String(chunk)))
    child.once('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`server exited ${code}: ${out}`))
    })
  }).catch((error) => {
    child.kill()
    throw error
  })
  return { child, url }
}

const SCRIPT = join(HERE.pathname.replace(/^\/([A-Za-z]:)/, '$1'), 'serve-console.mjs')

describe('CLI', () => {
  it('prints the URL it serves on, and serves the console on it', async () => {
    const dir = await tempDomain()
    const { child, url } = await startCli(SCRIPT, dir)
    try {
      const res = await get(url)
      assert.equal(res.status, 200)
    } finally {
      child.kill()
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('starts when invoked through a symlinked folder', async () => {
    // The install lays `~/.claude/skills/nn-navigation` out as a link to the real folder; a
    // main-module guard that compares the typed path with the resolved one exits silently.
    // A junction needs no privilege on Windows and resolves the same way a symlink does.
    const dir = await tempDomain()
    const linkDir = await mkdtemp(join(tmpdir(), 'nn-serve-console-link-'))
    const link = join(linkDir, 'nn-navigation')
    await symlink(dirname(SCRIPT), link, 'junction')
    const { child, url } = await startCli(join(link, 'serve-console.mjs'), dir)
    try {
      const res = await get(url)
      assert.equal(res.status, 200)
    } finally {
      child.kill()
      await rm(dir, { recursive: true, force: true })
      await rm(linkDir, { recursive: true, force: true })
    }
  })
})
