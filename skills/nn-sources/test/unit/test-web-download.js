const assert = require('assert')
const fs = require('fs')
const http = require('http')
const os = require('os')
const path = require('path')
const webImport = require('../../scripts/webImport')

/** A local server on 127.0.0.1 whose routes the cases below exercise. */
function startServer() {
  const server = http.createServer((req, res) => {
    if (req.url === '/ok.txt') {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('hello\n')
    } else if (req.url === '/declared-big') {
      res.writeHead(200, { 'content-type': 'text/plain', 'content-length': '2048' })
      res.end('x'.repeat(2048))
    } else if (req.url === '/chunked-big') {
      res.writeHead(200, { 'content-type': 'text/plain' })
      for (let i = 0; i < 8; i++) res.write('y'.repeat(512))
      res.end()
    } else if (req.url === '/hang') {
      // Never answers; the client timeout must fire.
    } else {
      res.writeHead(404)
      res.end()
    }
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

const importedFiles = (root) => {
  const dir = path.join(root, 'sources', 'import')
  return fs.existsSync(dir) ? fs.readdirSync(dir) : []
}

async function run() {
  let passed = 0
  let failed = 0

  const server = await startServer()
  const base = `http://127.0.0.1:${server.address().port}`
  const sockets = new Set()
  server.on('connection', (s) => {
    sockets.add(s)
    s.on('close', () => sockets.delete(s))
  })

  async function it(desc, fn) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-web-download-'))
    try {
      await fn(root)
      console.log(`  PASS: ${desc}`)
      passed++
    } catch (err) {
      console.error(`  FAIL: ${desc}`)
      console.error(err)
      failed++
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  }

  const rejects = async (promise, re, label) => {
    let error = null
    try {
      await promise
    } catch (err) {
      error = err
    }
    assert.ok(error, `${label}: expected a rejection`)
    assert.ok(re.test(error.message), `${label}: ${error.message}`)
  }

  console.log('\n--- test-web-download ---')

  try {
    await it('a loopback http download lands in sources/import', async (root) => {
      const res = await webImport.downloadToImport(`${base}/ok.txt`, root)
      assert.strictEqual(fs.readFileSync(res.absPath, 'utf8'), 'hello\n')
    })

    await it('only http and https are allowed', async (root) => {
      for (const url of ['file:///etc/passwd', 'ftp://example.com/a.txt', 'data:text/plain,hi']) {
        await rejects(webImport.downloadToImport(url, root), /http or https/i, url)
      }
      assert.deepStrictEqual(importedFiles(root), [])
    })

    await it('link-local and metadata addresses are refused', async (root) => {
      for (const url of [
        'http://169.254.169.254/latest/meta-data/',
        'http://[fe80::1]/',
        'http://metadata.google.internal/computeMetadata/v1/',
        'http://[fd00:ec2::254]/',
        'http://[::ffff:169.254.169.254]/',
        'http://2852039166/',
      ]) {
        await rejects(webImport.downloadToImport(url, root), /link-local|metadata/i, url)
      }
    })

    await it('a declared content-length above the cap is refused before reading', async (root) => {
      await rejects(
        webImport.downloadToImport(`${base}/declared-big`, root, { maxBytes: 1024 }),
        /exceeds/i,
        'declared',
      )
      assert.deepStrictEqual(importedFiles(root), [])
    })

    await it('a streamed body is capped while it is read', async (root) => {
      await rejects(
        webImport.downloadToImport(`${base}/chunked-big`, root, { maxBytes: 1024 }),
        /exceeds/i,
        'chunked',
      )
      assert.deepStrictEqual(importedFiles(root), [])
    })

    await it('a server that never answers times out', async (root) => {
      await rejects(
        webImport.downloadToImport(`${base}/hang`, root, { timeoutMs: 300 }),
        /timed out|timeout|aborted/i,
        'hang',
      )
    })

    await it('the default cap is 50 MB and the default timeout 30 s', async () => {
      assert.strictEqual(webImport.MAX_DOWNLOAD_BYTES, 50 * 1024 * 1024)
      assert.strictEqual(webImport.DOWNLOAD_TIMEOUT_MS, 30000)
      assert.strictEqual(webImport.downloadToOriginal, undefined, 'the dead alias is gone')
    })
  } finally {
    for (const s of sockets) s.destroy()
    await new Promise((resolve) => server.close(resolve))
  }

  return { passed, failed }
}

module.exports = { run }
