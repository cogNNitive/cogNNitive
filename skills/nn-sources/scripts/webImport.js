const path = require('path')
const { parseName, writeOnce } = require('./lib/nn-core.generated.cjs')

const IMPORT_DIR = 'sources/import'

/**
 * webImport.js — download a resource from a URL directly into sources/import/,
 * so it flows through the normal scan/normalize pipeline like any manually
 * dropped file (no new branches, no separate ingestion path).
 *
 * Zero npm dependencies: uses Node's native `fetch` and simple string/regex
 * HTML metadata parsing (no cheerio/jsdom).
 */

const CONTENT_TYPE_EXT_MAP = {
  'text/html': '.html',
  'application/xhtml+xml': '.html',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/markdown': '.md',
  'text/csv': '.csv',
  'application/json': '.json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
}

function extFromContentType(contentType) {
  if (!contentType) return null
  const mime = contentType.split(';')[0].trim().toLowerCase()
  return CONTENT_TYPE_EXT_MAP[mime] || null
}

function extFromUrl(url) {
  try {
    const { pathname } = new URL(url)
    const ext = path.extname(pathname)
    return ext || null
  } catch {
    return null
  }
}

function sanitizeFilenameFromUrl(url, ext) {
  let base
  try {
    const { pathname } = new URL(url)
    base = path.basename(pathname)
    try {
      base = decodeURIComponent(base)
    } catch {
      // leave percent-encoded if it can't be decoded
    }
  } catch {
    base = ''
  }
  if (!base || base === '/') base = 'download'
  base = base.replace(/[^a-zA-Z0-9._-]+/g, '_')

  const finalExt = ext || '.html'
  if (!base.toLowerCase().endsWith(finalExt.toLowerCase())) {
    base = base.replace(/\.[^.]+$/, '')
    if (!base) base = 'download'
    base += finalExt
  }
  return base
}

function decodeEntities(str) {
  return String(str)
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
}

function matchMetaTag(html, attr, value) {
  const re = new RegExp(`<meta[^>]+${attr}=["']${value}["'][^>]*>`, 'i')
  const tag = html.match(re)
  if (!tag) return null
  const contentMatch = tag[0].match(/content=["']([^"']*)["']/i)
  return contentMatch ? decodeEntities(contentMatch[1].trim()) : null
}

/**
 * Extract basic metadata from an HTML document using simple string/regex
 * parsing (zero-dep). Best-effort: never throws, only returns keys it could
 * confidently find — <title>, og:title, og:description, meta author/description,
 * and JSON-LD blocks.
 */
function extractHtmlMetadata(html) {
  const meta = {}
  if (!html || typeof html !== 'string') return meta

  try {
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
    if (titleMatch) meta.title = decodeEntities(titleMatch[1].trim())

    const ogTitle = matchMetaTag(html, 'property', 'og:title')
    if (ogTitle) meta.title = ogTitle

    const ogDescription = matchMetaTag(html, 'property', 'og:description')
    const metaDescription = matchMetaTag(html, 'name', 'description')
    if (ogDescription) meta.description = ogDescription
    else if (metaDescription) meta.description = metaDescription

    const metaAuthor = matchMetaTag(html, 'name', 'author')
    if (metaAuthor) meta.author = metaAuthor
  } catch {
    // best-effort — never fail the import over metadata parsing
  }

  try {
    const ldMatches = [
      ...html.matchAll(
        /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
      ),
    ]
    for (const m of ldMatches) {
      try {
        const data = JSON.parse(m[1].trim())
        const obj = Array.isArray(data) ? data[0] : data
        if (obj && typeof obj === 'object') {
          if (!meta.title && typeof obj.headline === 'string') meta.title = obj.headline
          if (!meta.title && typeof obj.name === 'string') meta.title = obj.name
          if (!meta.description && typeof obj.description === 'string')
            meta.description = obj.description
          if (!meta.author) {
            if (typeof obj.author === 'string') meta.author = obj.author
            else if (
              obj.author &&
              typeof obj.author === 'object' &&
              typeof obj.author.name === 'string'
            )
              meta.author = obj.author.name
          }
        }
      } catch {
        // malformed JSON-LD block — ignore and continue
      }
    }
  } catch {
    // best-effort
  }

  // Drop empty/falsy keys — only include what was actually found.
  for (const key of Object.keys(meta)) {
    if (!meta[key]) delete meta[key]
  }

  return meta
}

const MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024
const DOWNLOAD_TIMEOUT_MS = 30000

/** Cloud metadata endpoints reachable by name. Loopback and private hosts stay allowed for local dev. */
const METADATA_HOSTS = new Set([
  'metadata.google.internal',
  'metadata',
  'instance-data',
  'instance-data.ec2.internal',
])

/**
 * Refuses a URL that is not http(s), or whose host is a link-local or cloud
 * metadata address. Only literal addresses and well-known names are checked:
 * a public name that resolves to such an address is not caught here.
 */
function assertFetchableUrl(url) {
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    throw new Error(`Refused: "${url}" is not a valid URL.`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Refused: only http or https URLs can be imported, got ${parsed.protocol}`)
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (METADATA_HOSTS.has(host) || host === 'fd00:ec2::254') {
    throw new Error(`Refused: ${host} is a cloud metadata address.`)
  }
  if (
    /^169\.254\.\d{1,3}\.\d{1,3}$/.test(host) ||
    /^fe[89ab][0-9a-f]?:/.test(host) ||
    /^::ffff:a9fe:/.test(host)
  ) {
    throw new Error(`Refused: ${host} is a link-local address.`)
  }
}

/** Reads the body with a running byte cap, so an endless or oversized stream is cut off. */
async function readCapped(response, maxBytes, url) {
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new Error(
      `Refused: ${url} declares ${declared} bytes, which exceeds the ${maxBytes}-byte limit.`,
    )
  }
  if (!response.body) return Buffer.alloc(0)
  const reader = response.body.getReader()
  const chunks = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => {})
      throw new Error(`Refused: ${url} exceeds the ${maxBytes}-byte limit.`)
    }
    chunks.push(Buffer.from(value))
  }
  return Buffer.concat(chunks)
}

/**
 * Download `url` straight into `<projectDir>/sources/import/`,
 * the same dropbox the user drags manually-collected files into. The extension is
 * decided from the response's Content-Type header, falling back to the URL's
 * own extension.
 *
 * Returns a manifest describing what was saved — callers (the CLI or the
 * agent) are responsible for feeding `origin_uri`/`retrieved_at`/`meta` into
 * scanner.scanAndProcess's `webImportMeta` option so it ends up in the
 * normalized frontmatter.
 */
async function downloadToImport(url, projectDir, options = {}) {
  if (typeof fetch !== 'function') {
    throw new Error('Native fetch is not available in this Node.js runtime (requires Node 18+).')
  }

  assertFetchableUrl(url)
  const maxBytes = options.maxBytes ?? MAX_DOWNLOAD_BYTES
  const timeoutMs = options.timeoutMs ?? DOWNLOAD_TIMEOUT_MS
  const signal = AbortSignal.timeout(timeoutMs)
  let response
  let buffer
  try {
    response = await fetch(url, { signal })
    if (response.ok) buffer = await readCapped(response, maxBytes, url)
  } catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new Error(`Download of ${url} timed out after ${timeoutMs} ms.`)
    }
    throw err
  }
  if (!response.ok) {
    throw new Error(`Failed to download ${url}: HTTP ${response.status} ${response.statusText}`)
  }

  const contentType = response.headers.get('content-type')
  const ext = extFromContentType(contentType) || extFromUrl(url) || '.html'

  // The download is a new write-once family member under sources/import/, always
  // suffixed; identical bytes dedupe against the latest member. It is cognitivized
  // by the scan that follows, which also receives the URL metadata.
  const subdir = options.subdir ? options.subdir.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '') : ''
  const dir = subdir ? `${IMPORT_DIR}/${subdir}` : IMPORT_DIR
  const filename = options.filename || sanitizeFilenameFromUrl(url, ext)
  const parsed = parseName(filename)
  const written = await writeOnce(
    projectDir,
    {
      dir,
      key: parsed.kind === 'file' ? parsed.key : filename,
      ext: parsed.kind === 'file' ? parsed.ext : '',
    },
    buffer,
    { now: options.now },
  )
  const destPath = path.join(projectDir, written.path)

  const retrievedAt = new Date().toISOString()
  const relPath = path.relative(path.join(projectDir, IMPORT_DIR), destPath).replace(/\\/g, '/')

  const result = {
    relPath,
    absPath: destPath,
    deduplicated: written.status === 'deduplicated',
    contentType: contentType || null,
    originUri: url,
    retrievedAt,
    meta: {
      origin_uri: url,
      type: options.type || 'url_snapshot',
      format: ext.startsWith('.') ? ext.substring(1) : ext,
      ...(options.tags ? { tags: options.tags } : {}),
    },
  }

  if (ext === '.html' || ext === '.htm') {
    const extracted = extractHtmlMetadata(buffer.toString('utf8'))
    result.meta = { ...result.meta, ...extracted }
  }

  return result
}

module.exports = {
  downloadToImport,
  MAX_DOWNLOAD_BYTES,
  DOWNLOAD_TIMEOUT_MS,
  extractHtmlMetadata,
  extFromContentType,
  extFromUrl,
  sanitizeFilenameFromUrl,
}
