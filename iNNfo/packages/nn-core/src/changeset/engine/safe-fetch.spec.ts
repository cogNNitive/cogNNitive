import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fetchText } from './safe-fetch.js'
import { validateKnowledgeUrl } from './validate.js'

let server: Server
let base: string

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/big') {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('x'.repeat(4096))
    } else if (req.url === '/to-metadata') {
      res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' })
      res.end()
    } else if (req.url === '/loop') {
      res.writeHead(302, { location: '/loop' })
      res.end()
    } else {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('small body')
    }
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())))

describe('fetchText', () => {
  it('reads a body under the cap from a loopback host', async () => {
    await expect(fetchText(`${base}/small`, { timeoutMs: 5_000 })).resolves.toBe('small body')
  })

  it('refuses a scheme other than http and https', async () => {
    await expect(fetchText('file:///etc/passwd', { timeoutMs: 5_000 })).rejects.toMatchObject({
      code: 'URL_SCHEME_REFUSED',
    })
  })

  it.each(['http://169.254.169.254/latest/meta-data/', 'http://[fe80::1]/', 'http://0.0.0.0/'])(
    'refuses the link-local or metadata address %s',
    async (url) => {
      await expect(fetchText(url, { timeoutMs: 5_000 })).rejects.toMatchObject({
        code: 'URL_HOST_REFUSED',
      })
    },
  )

  it('fails a body past the byte cap', async () => {
    await expect(
      fetchText(`${base}/big`, { timeoutMs: 5_000, maxBytes: 1024 }),
    ).rejects.toMatchObject({ code: 'URL_TOO_LARGE' })
  })

  it('re-checks every redirect target', async () => {
    await expect(fetchText(`${base}/to-metadata`, { timeoutMs: 5_000 })).rejects.toMatchObject({
      code: 'URL_HOST_REFUSED',
    })
  })

  it('stops after three redirects', async () => {
    await expect(fetchText(`${base}/loop`, { timeoutMs: 5_000 })).rejects.toMatchObject({
      code: 'URL_REDIRECTS',
    })
  })
})

describe('validate_knowledge_url fetch guard', () => {
  it('refuses a file: URL with a typed code', async () => {
    const r = await validateKnowledgeUrl(process.cwd(), 'file:///etc/passwd')
    expect(r.valid).toBe(false)
    expect(r.errors[0]).toMatchObject({ code: 'URL_SCHEME_REFUSED' })
  })

  it('refuses the metadata address with a typed code', async () => {
    const r = await validateKnowledgeUrl(process.cwd(), 'http://169.254.169.254/latest/meta-data/')
    expect(r.valid).toBe(false)
    expect(r.errors[0]).toMatchObject({ code: 'URL_HOST_REFUSED' })
  })
})
