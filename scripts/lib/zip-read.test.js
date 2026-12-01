'use strict'

/**
 * scripts/lib/zip-read.test.js
 *
 * The archive reader accepts what standard zip tools write (directory entries included) and
 * refuses what would hurt the installer: path traversal, and archives or entries larger than
 * the documented limits.
 */

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { crc32, deflateRawSync } = require('node:zlib')

const { readZip, MAX_ARCHIVE_BYTES, MAX_UNPACKED_BYTES } = require('./zip-read.js')

/** A deflate ZIP. A name ending in `/` is written the way `zip -r` writes a directory. */
function zip(files) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const [file, content] of Object.entries(files)) {
    const name = Buffer.from(file, 'utf8')
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8')
    const isDir = file.endsWith('/')
    const packed = isDir ? Buffer.alloc(0) : deflateRawSync(raw)
    const method = isDir ? 0 : 8
    const crc = isDir ? 0 : crc32(raw)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(method, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(packed.length, 18)
    local.writeUInt32LE(isDir ? 0 : raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    locals.push(local, name, packed)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(method, 10)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(packed.length, 20)
    central.writeUInt32LE(isDir ? 0 : raw.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, name)
    offset += 30 + name.length + packed.length
  }
  const directory = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, directory, end])
}

test('directory entries written by standard zip tools are skipped, not refused', () => {
  const entries = readZip(
    zip({
      'procedures/': '',
      'procedures/a_procedures_NN.md': 'step\n',
      'skills/demo/': '',
      'spec_NN.md': 'level: 2\n',
    }),
  )
  assert.deepEqual(
    entries.map((e) => e.path),
    ['procedures/a_procedures_NN.md', 'spec_NN.md'],
  )
  assert.equal(entries[1].data.toString('utf8'), 'level: 2\n')
})

test('a directory entry that traverses is still refused', () => {
  for (const bad of ['../evil/', '/abs/', 'a/../../b/', 'C:/win/']) {
    assert.throws(() => readZip(zip({ [bad]: '', 'spec_NN.md': 'x' })), /unsafe path/, bad)
  }
  assert.throws(() => readZip(zip({ '../x.md': 'x' })), /unsafe path/)
})

test('an entry that inflates past the unpacked limit is refused with a clear error', () => {
  const bomb = Buffer.alloc(64 * 1024, 0) // compresses to a few hundred bytes
  assert.throws(
    () => readZip(zip({ 'spec_NN.md': bomb }), { maxUnpackedBytes: 16 * 1024 }),
    /unpacks to more than 16384 bytes/,
  )
  // The limit is a total across entries, not per entry.
  const half = Buffer.alloc(10 * 1024, 0)
  assert.throws(
    () => readZip(zip({ 'a.md': half, 'b.md': half }), { maxUnpackedBytes: 16 * 1024 }),
    /unpacks to more than 16384 bytes/,
  )
  assert.equal(readZip(zip({ 'a.md': half }), { maxUnpackedBytes: 16 * 1024 }).length, 1)
})

test('an archive larger than the archive limit is refused before it is parsed', () => {
  const archive = zip({ 'spec_NN.md': Buffer.alloc(4096, 7) })
  assert.throws(
    () => readZip(archive, { maxArchiveBytes: 100 }),
    /archive is \d+ bytes, over the 100-byte limit/,
  )
})

test('the documented limits are the defaults', () => {
  assert.equal(MAX_ARCHIVE_BYTES, 64 * 1024 * 1024)
  assert.equal(MAX_UNPACKED_BYTES, 256 * 1024 * 1024)
})
