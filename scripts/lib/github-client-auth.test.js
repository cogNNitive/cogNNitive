'use strict'

/**
 * scripts/lib/github-client-auth.test.js
 *
 * The GitHub token is a credential for GitHub, not for whoever a URL names. Blueprint installs
 * route untrusted addresses (`--blueprint-url`, third-party channels) through this client, so
 * `Authorization` is attached only to the three GitHub hosts the installer really talks to, over
 * https, and the decision is taken again on every redirect hop.
 */

const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')

const client = require('./github-client.js')

const TOKEN = 'ghp_must_not_leak'

function withToken(fn) {
  return async () => {
    const saved = {
      GITHUB_TOKEN: process.env.GITHUB_TOKEN,
      GH_TOKEN: process.env.GH_TOKEN,
      WEB_RELEASE_TOKEN: process.env.WEB_RELEASE_TOKEN,
    }
    process.env.GITHUB_TOKEN = TOKEN
    delete process.env.GH_TOKEN
    delete process.env.WEB_RELEASE_TOKEN
    try {
      await fn()
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
      }
    }
  }
}

/** A local server that records the Authorization header of every request it sees. */
function recordingServer(routes) {
  return new Promise((resolve) => {
    const seen = []
    const server = http.createServer((req, res) => {
      seen.push({ url: req.url, authorization: req.headers.authorization || null })
      const route = routes[req.url]
      if (!route) {
        res.writeHead(404)
        res.end('not found')
        return
      }
      route(req, res)
    })
    server.listen(0, '127.0.0.1', () =>
      resolve({
        base: `http://127.0.0.1:${server.address().port}`,
        seen,
        close: () => new Promise((r) => server.close(r)),
      }),
    )
  })
}

test(
  'authHeaders attaches the token only to the GitHub hosts, over https',
  withToken(() => {
    for (const url of [
      'https://api.github.com/repos/o/r',
      'https://raw.githubusercontent.com/o/r/main/x.json',
      'https://codeload.github.com/o/r/tar.gz/abc',
    ]) {
      assert.deepEqual(client.authHeaders(url), { Authorization: `Bearer ${TOKEN}` }, url)
    }
    for (const url of [
      'http://api.github.com/repos/o/r',
      'https://example.com/pkg/versions.json',
      'https://api.github.com.evil.test/x',
      'https://evil.test/api.github.com',
      'http://127.0.0.1:8080/x',
      'not a url',
    ]) {
      assert.deepEqual(client.authHeaders(url), {}, url)
    }
    // No URL, no host to trust: nothing is attached.
    assert.deepEqual(client.authHeaders(), {})
  }),
)

test(
  'fetchString and downloadFile never send the token to a third-party host',
  withToken(async () => {
    const server = await recordingServer({
      '/versions.json': (req, res) => res.end('{"versions":[]}'),
      '/pkg.zip': (req, res) => res.end('zip-bytes'),
    })
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gh-auth-'))
    try {
      assert.equal(await client.fetchString(`${server.base}/versions.json`), '{"versions":[]}')
      await client.downloadFile(`${server.base}/pkg.zip`, path.join(tmp, 'pkg.zip'))
      assert.equal(fs.readFileSync(path.join(tmp, 'pkg.zip'), 'utf8'), 'zip-bytes')
      assert.equal(server.seen.length, 2)
      for (const hit of server.seen) assert.equal(hit.authorization, null, hit.url)
    } finally {
      await server.close()
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  }),
)

test(
  'a redirect from a GitHub host to another origin drops the token on the next hop',
  withToken(async () => {
    const realFetch = globalThis.fetch
    const calls = []
    globalThis.fetch = async (url, init) => {
      calls.push({ url: String(url), authorization: init.headers.Authorization || null })
      if (String(url).startsWith('https://codeload.github.com/')) {
        return new globalThis.Response(null, {
          status: 302,
          headers: { location: 'https://attacker.test/collect' },
        })
      }
      return new globalThis.Response('payload', { status: 200 })
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gh-auth-'))
    try {
      assert.equal(await client.fetchString('https://codeload.github.com/o/r/x'), 'payload')
      await client.downloadFile('https://codeload.github.com/o/r/y', path.join(tmp, 'y'))
    } finally {
      globalThis.fetch = realFetch
      fs.rmSync(tmp, { recursive: true, force: true })
    }
    // Four hops were made: the stub really intercepted, so the assertions below can go red.
    assert.equal(calls.length, 4, JSON.stringify(calls))
    assert.equal(calls[0].authorization, `Bearer ${TOKEN}`)
    assert.equal(calls[1].url, 'https://attacker.test/collect')
    assert.equal(calls[1].authorization, null)
    assert.equal(calls[2].authorization, `Bearer ${TOKEN}`)
    assert.equal(calls[3].authorization, null)
  }),
)

test('downloadFile refuses a body larger than maxBytes and leaves no file behind', async () => {
  const big = Buffer.alloc(4096, 1)
  const server = await recordingServer({
    '/big.zip': (req, res) => res.end(big),
    '/big-chunked.zip': (req, res) => {
      // No content-length: the limit must hold while streaming, not only from the header.
      res.writeHead(200, { 'Transfer-Encoding': 'chunked' })
      res.write(big.subarray(0, 2048))
      res.end(big.subarray(2048))
    },
  })
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gh-size-'))
  try {
    for (const route of ['/big.zip', '/big-chunked.zip']) {
      const dest = path.join(tmp, route.slice(1))
      await assert.rejects(
        () => client.downloadFile(`${server.base}${route}`, dest, { maxBytes: 1024 }),
        /exceeds the 1024-byte limit/,
      )
      assert.equal(fs.existsSync(dest), false, route)
    }
    // Under the limit it still downloads.
    const ok = path.join(tmp, 'ok.zip')
    await client.downloadFile(`${server.base}/big.zip`, ok, { maxBytes: 8192 })
    assert.equal(fs.statSync(ok).size, 4096)
  } finally {
    await server.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
