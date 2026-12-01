'use strict'

/**
 * Reads a ZIP archive into memory.
 *
 * A blueprint package is delivered as one file, and the installer must verify every byte
 * before it writes any of them, so this reads the whole archive first. Only the two methods a
 * package can legitimately carry are accepted: `store` (what the package builder writes) and
 * `deflate` (what every other archiver writes). Anything else is refused by name rather than
 * extracted as garbage.
 *
 * Directory entries (a name ending in `/`, which `zip -r` and every desktop archiver write) carry
 * no bytes and are skipped; their path is still checked, so a traversing directory is refused.
 *
 * Two limits bound what a hostile archive can cost before verification even starts:
 *   - MAX_ARCHIVE_BYTES (64 MiB): the archive itself. The largest package the builder writes is a
 *     few MiB; anything this size is not a blueprint.
 *   - MAX_UNPACKED_BYTES (256 MiB): the total every entry inflates to, enforced while inflating
 *     (`maxOutputLength`), so a zip bomb is refused instead of exhausting memory.
 */

const { inflateRawSync } = require('node:zlib')

const EOCD_SIGNATURE = 0x06054b50
const CENTRAL_SIGNATURE = 0x02014b50
const LOCAL_SIGNATURE = 0x04034b50

const MAX_ARCHIVE_BYTES = 64 * 1024 * 1024
const MAX_UNPACKED_BYTES = 256 * 1024 * 1024

/** A package path: relative, forward slashes, no traversal, no absolute drive. */
function isSafePackagePath(p) {
  if (typeof p !== 'string' || p === '') return false
  if (p.includes('\\') || p.startsWith('/') || /^[a-zA-Z]:/.test(p)) return false
  return !p.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')
}

function findEndOfCentralDirectory(buf) {
  const min = Math.max(0, buf.length - 22 - 0xffff)
  for (let i = buf.length - 22; i >= min; i -= 1) {
    if (buf.readUInt32LE(i) === EOCD_SIGNATURE) return i
  }
  return -1
}

/**
 * @param {Buffer} buf
 * @param {{ maxArchiveBytes?: number, maxUnpackedBytes?: number }} [limits]
 * @returns {{ path: string, data: Buffer }[]}
 */
function readZip(buf, limits = {}) {
  const maxArchive = limits.maxArchiveBytes ?? MAX_ARCHIVE_BYTES
  const maxUnpacked = limits.maxUnpackedBytes ?? MAX_UNPACKED_BYTES
  if (!Buffer.isBuffer(buf) || buf.length < 22) throw new Error('not a zip archive')
  if (buf.length > maxArchive) {
    throw new Error(`archive is ${buf.length} bytes, over the ${maxArchive}-byte limit`)
  }
  const eocd = findEndOfCentralDirectory(buf)
  if (eocd < 0) throw new Error('not a zip archive (no end of central directory)')
  const count = buf.readUInt16LE(eocd + 10)
  let offset = buf.readUInt32LE(eocd + 16)
  const entries = []
  let unpacked = 0
  const tooBig = () => new Error(`archive unpacks to more than ${maxUnpacked} bytes`)
  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > buf.length || buf.readUInt32LE(offset) !== CENTRAL_SIGNATURE) {
      throw new Error('corrupt central directory')
    }
    const method = buf.readUInt16LE(offset + 10)
    const compressedSize = buf.readUInt32LE(offset + 20)
    const nameLength = buf.readUInt16LE(offset + 28)
    const extraLength = buf.readUInt16LE(offset + 30)
    const commentLength = buf.readUInt16LE(offset + 32)
    const localOffset = buf.readUInt32LE(offset + 42)
    const name = buf.toString('utf8', offset + 46, offset + 46 + nameLength)
    offset += 46 + nameLength + extraLength + commentLength

    const isDirectory = name.endsWith('/')
    if (!isSafePackagePath(isDirectory ? name.slice(0, -1) : name)) {
      throw new Error(`unsafe path in archive: ${name}`)
    }
    if (isDirectory) continue
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) {
      throw new Error(`corrupt entry: ${name}`)
    }
    const localNameLength = buf.readUInt16LE(localOffset + 26)
    const localExtraLength = buf.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLength + localExtraLength
    const raw = buf.subarray(dataStart, dataStart + compressedSize)
    let data
    if (method === 0) {
      data = Buffer.from(raw)
    } else if (method === 8) {
      const budget = maxUnpacked - unpacked
      try {
        data = inflateRawSync(raw, { maxOutputLength: Math.max(1, budget) })
      } catch (err) {
        if (err && (err.code === 'ERR_BUFFER_TOO_LARGE' || err instanceof RangeError))
          throw tooBig()
        throw err
      }
    } else {
      throw new Error(`unsupported compression method ${method} for ${name}`)
    }
    unpacked += data.length
    if (unpacked > maxUnpacked) throw tooBig()
    entries.push({ path: name, data })
  }
  return entries
}

module.exports = { readZip, isSafePackagePath, MAX_ARCHIVE_BYTES, MAX_UNPACKED_BYTES }
