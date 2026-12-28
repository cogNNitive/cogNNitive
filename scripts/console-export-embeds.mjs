/**
 * scripts/console-export-embeds.mjs, part of `export-console.mjs`.
 *
 * Files the console carries inside itself: run artifacts and user avatars.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { insideRoot } from './console-export-assets.mjs'
import { writeExportWarning } from './console-export-output.mjs'

/*
 * What a console carries of a run's files. It is emailed and opened with no server, so the
 * person deciding must see what they decide on inside the file itself. Caps keep one large
 * recording from making the console unsendable; anything over them stays on the owner's
 * machine and the console says so.
 */
const EMBED_TEXT_CAP = 200_000

const EMBED_IMAGE_CAP = 1_500_000

const EMBED_MEDIA_CAP = 3_000_000

export const EMBED_TOTAL_CAP = 8_000_000

const EMBED_TEXT_EXT = new Set([
  'md',
  'txt',
  'csv',
  'tsv',
  'json',
  'yaml',
  'yml',
  'srt',
  'vtt',
  'log',
  'xml',
  'html',
])

const EMBED_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
  mp4: 'video/mp4',
  webm: 'video/webm',
}

/** Replaces each `{name}` with its run parameter; `{run}` is the run id. Unknown ones stay. */
function fillRunSlots(text, params, runId) {
  const values = { ...(params ?? {}) }
  if (runId) values.run = runId
  return String(text).replace(/\{([A-Za-z_][\w-]*)\}/g, (whole, name) =>
    Object.prototype.hasOwnProperty.call(values, name) && values[name] !== null
      ? String(values[name])
      : whole,
  )
}

/** A user picture is a thumbnail: larger files fall back to initials (#1637). */
const AVATAR_CAP = 48 * 1024

/** The image formats an avatar may be, recognised by their leading bytes, never the name. */
function avatarMimeOf(bytes) {
  const at = (i, hex) => bytes.subarray(i, i + hex.length / 2).toString('hex') === hex
  if (at(0, '89504e470d0a1a0a')) return 'image/png'
  if (at(0, 'ffd8ff')) return 'image/jpeg'
  if (at(0, '47494638')) return 'image/gif'
  if (at(0, '52494646') && at(8, '57454250')) return 'image/webp'
  return null
}

/**
 * Embeds each User's `avatar` as `avatarData: { mime, data }` (#1637). The path must stay
 * inside the domaiNN (symlinks resolved), the file must be at most AVATAR_CAP bytes (checked
 * before reading) and its bytes must be a PNG, JPEG, GIF or WebP. Anything else is warned
 * about and left out, so the console draws the user's initials.
 */
export function embedUserAvatars(root, elements, warn = writeExportWarning) {
  for (const el of elements) {
    if (!el || el.concept !== 'User' || (el.blueprint && el.blueprint !== 'users')) continue
    const path = typeof el.fields?.avatar === 'string' ? el.fields.avatar.trim() : ''
    if (!path) continue
    const who = el.slug || el.id
    const skip = (why) => warn(`avatar of user "${who}" not embedded: ${why} (${path})`)
    const abs = insideRoot(root, path)
    if (!abs) {
      skip(
        existsSync(resolve(root, path)) ? 'outside the domaiNN' : 'missing or outside the domaiNN',
      )
      continue
    }
    let size
    try {
      size = statSync(abs).size
    } catch {
      skip('unreadable')
      continue
    }
    if (size > AVATAR_CAP) {
      skip(`larger than ${AVATAR_CAP} bytes`)
      continue
    }
    const bytes = readFileSync(abs)
    const mime = avatarMimeOf(bytes)
    if (!mime) {
      skip('not a PNG, JPEG, GIF or WebP image')
      continue
    }
    el.avatarData = { mime, data: bytes.toString('base64') }
  }
}

/**
 * The run's file artifacts the console embeds, by artifact slug: `{ path, kind, bytes }` plus
 * `text` (text files) or `data` (base64 of an image, audio or video), or `omitted` with the
 * reason it stayed on the owner's machine (`missing`, `too-large`, `budget`, `unsupported`).
 * Only artifacts the run produced are read, at the path the run recorded.
 */
export function embedRunArtifacts(root, graph, record, budget = { left: EMBED_TOTAL_CAP }) {
  const out = {}
  for (const [slug, def] of Object.entries(graph.artifacts ?? {})) {
    const row = record.artifacts?.[slug]
    if (!row || (row.status !== 'produced' && row.status !== 'validated')) continue
    if (row.kind && row.kind !== 'file') continue
    // The order nn-mcp's `artifactPathCandidate` resolves: the recorded value, the declared
    // `at`, then the file a `verify: file:` check names.
    const verify = typeof def.verify === 'string' ? /^file:\s*(.+)$/.exec(def.verify.trim()) : null
    const at =
      typeof def.at === 'string' ? fillRunSlots(def.at, record.params, record.id).trim() : ''
    const path =
      typeof row.value === 'string' && row.value.trim()
        ? row.value.trim()
        : at
          ? at
          : verify
            ? fillRunSlots(verify[1].trim(), record.params, record.id)
            : ''
    if (!path) continue
    const shown = path.replace(/\\/g, '/')
    const abs = insideRoot(root, path)
    if (!abs || !existsSync(abs)) {
      out[slug] = { path: shown, omitted: 'missing' }
      continue
    }
    let bytes
    try {
      bytes = readFileSync(abs)
    } catch {
      out[slug] = { path: shown, omitted: 'missing' }
      continue
    }
    const ext = (shown.split('.').pop() || '').toLowerCase()
    const mime = EMBED_MIME[ext]
    const kind = EMBED_TEXT_EXT.has(ext) ? 'text' : mime ? mime.split('/')[0] : 'unsupported'
    const cap =
      kind === 'text'
        ? EMBED_TEXT_CAP
        : kind === 'image'
          ? EMBED_IMAGE_CAP
          : kind === 'audio' || kind === 'video'
            ? EMBED_MEDIA_CAP
            : 0
    const actualRev = createHash('sha256').update(bytes).digest('hex')
    const revMismatch =
      typeof row.rev === 'string' && row.rev.trim() !== '' && row.rev.trim() !== actualRev
    const base = {
      path: shown,
      kind,
      bytes: bytes.length,
      ...(revMismatch ? { mismatch: true } : {}),
    }
    if (kind === 'unsupported') out[slug] = { ...base, omitted: 'unsupported' }
    else if (bytes.length > cap) out[slug] = { ...base, omitted: 'too-large' }
    else if (bytes.length > budget.left) out[slug] = { ...base, omitted: 'budget' }
    else {
      budget.left -= bytes.length
      out[slug] =
        kind === 'text'
          ? { ...base, text: bytes.toString('utf8') }
          : { ...base, mime, data: bytes.toString('base64') }
    }
  }
  return out
}
