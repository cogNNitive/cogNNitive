import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

/** The largest body a URL fetch reads before it gives up. */
export const MAX_FETCH_BYTES = 5 * 1024 * 1024
/** How many redirects a fetch follows, each one checked like the first URL. */
export const MAX_REDIRECTS = 3

/** A URL the fetch refuses before it sends anything, or a body past the byte cap. */
export class FetchRefusedError extends Error {
  constructor(
    readonly code: 'URL_SCHEME_REFUSED' | 'URL_HOST_REFUSED' | 'URL_TOO_LARGE' | 'URL_REDIRECTS',
    message: string,
  ) {
    super(`${code}: ${message}`)
    this.name = 'FetchRefusedError'
  }
}

/**
 * Link-local and cloud metadata addresses: what a server-side fetch must never reach. Loopback
 * and private ranges stay allowed, since local development serves blueprints from them.
 */
function forbiddenAddress(address: string): boolean {
  const v4 = address.startsWith('::ffff:') ? address.slice('::ffff:'.length) : address
  if (isIP(v4) === 4) return v4 === '0.0.0.0' || v4.startsWith('169.254.')
  const v6 = address.toLowerCase()
  return v6 === '::' || /^fe[89ab][0-9a-f]:/.test(v6) || v6 === 'fd00:ec2::254'
}

async function checkUrl(raw: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new FetchRefusedError('URL_SCHEME_REFUSED', `"${raw}" is not an absolute URL.`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new FetchRefusedError(
      'URL_SCHEME_REFUSED',
      `only http and https are fetched, not ${url.protocol}`,
    )
  const host = url.hostname.replace(/^\[|\]$/g, '')
  // A name that does not resolve here fails the fetch on its own; only an address that does
  // resolve can be judged.
  const addresses = isIP(host)
    ? [host]
    : await lookup(host, { all: true }).then(
        (found) => found.map((a) => a.address),
        () => [] as string[],
      )
  const bad = addresses.find(forbiddenAddress)
  if (bad !== undefined || host.toLowerCase() === 'metadata.google.internal')
    throw new FetchRefusedError(
      'URL_HOST_REFUSED',
      `${url.hostname} resolves to a link-local or metadata address.`,
    )
  return url
}

/** Reads a body up to `maxBytes`, failing as soon as it grows past the cap. */
async function readCapped(resp: Response, maxBytes: number): Promise<string> {
  const tooLarge = () =>
    new FetchRefusedError('URL_TOO_LARGE', `the body is larger than ${maxBytes} bytes.`)
  if (!resp.body) {
    const text = await resp.text()
    if (Buffer.byteLength(text, 'utf-8') > maxBytes) throw tooLarge()
    return text
  }
  const reader = resp.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined)
      throw tooLarge()
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString('utf-8')
}

/**
 * Fetches a URL's text for a tool: http/https only, link-local and metadata hosts refused,
 * at most {@link MAX_REDIRECTS} redirects (each re-checked), an abort after `timeoutMs`, and a
 * body cap of `maxBytes`. A non-2xx answer throws `HTTP <status>: <text>`.
 */
export async function fetchText(
  raw: string,
  opts: { timeoutMs: number; maxBytes?: number; headers?: Record<string, string> },
): Promise<string> {
  const signal = AbortSignal.timeout(opts.timeoutMs)
  let current = raw
  for (let hop = 0; ; hop++) {
    const url = await checkUrl(current)
    const resp = await fetch(current, { signal, headers: opts.headers, redirect: 'manual' })
    const location = resp.status >= 300 && resp.status < 400 ? resp.headers?.get('location') : null
    if (location) {
      if (hop >= MAX_REDIRECTS)
        throw new FetchRefusedError('URL_REDIRECTS', `more than ${MAX_REDIRECTS} redirects.`)
      current = new URL(location, url).href
      continue
    }
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${resp.statusText}`)
    return readCapped(resp, opts.maxBytes ?? MAX_FETCH_BYTES)
  }
}
