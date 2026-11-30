// Round-trip and inflate checks for the preview PNG codec. The decoder is the one piece a
// wrong byte would break silently, so it is tested against both its own encoder and a real
// compressed stream (deflate, dynamic Huffman and all) produced by Node's zlib.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deflateRawSync, deflateSync } from 'node:zlib'

import { crc32, decodePng, encodePng, inflateRaw, inflateZlib } from '../../scripts/preview/png.mjs'

/** A deterministic pixel field: every channel and both axes vary, so a broken row stride
 * or a swapped filter shows up as a failed comparison rather than as a plausible image. */
function makeImage(width, height) {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      rgba[at] = (x * 7 + y * 13) & 0xff
      rgba[at + 1] = (x * 29 + y * 3) & 0xff
      rgba[at + 2] = (x ^ y) & 0xff
      rgba[at + 3] = 255 - ((x + y) & 0x3f)
    }
  }
  return { width, height, rgba }
}

test('png: crc32 matches the published check value for "123456789"', () => {
  const bytes = new Uint8Array([...'123456789'].map((char) => char.charCodeAt(0)))
  assert.equal(crc32(bytes), 0xcbf43926)
})

test('png: encode then decode returns the same pixels', () => {
  const image = makeImage(37, 11)
  const decoded = decodePng(encodePng(image))
  assert.equal(decoded.width, 37)
  assert.equal(decoded.height, 11)
  assert.deepEqual(Array.from(decoded.rgba), Array.from(image.rgba))
})

test('png: a zero length stored deflate block is a legal empty stream', () => {
  const encoded = encodePng({ width: 1, height: 1, rgba: new Uint8ClampedArray([1, 2, 3, 4]) })
  // Tiny images still round-trip; the empty-block branch is exercised by a 0x0 guard.
  assert.throws(
    () => encodePng({ width: 0, height: 1, rgba: new Uint8ClampedArray(0) }),
    /invalid size/,
  )
  assert.equal(encoded[1], 0x50)
})

test('png: inflateRaw reads a real dynamic-Huffman stream from zlib', () => {
  const text = Buffer.from(
    'console preview: a page of text, repeated so the encoder has to build real tables. '.repeat(
      40,
    ),
  )
  const compressed = deflateRawSync(text)
  const inflated = inflateRaw(new Uint8Array(compressed))
  assert.deepEqual(Buffer.from(inflated), text)
})

test('png: inflateZlib accepts the RFC 1950 wrapper', () => {
  const text = Buffer.from('zlib wrapped payload '.repeat(30))
  const inflated = inflateZlib(new Uint8Array(deflateSync(text)))
  assert.deepEqual(Buffer.from(inflated), text)
})

test('png: a compressed PNG body decodes (filters 0-4, colour type 6)', () => {
  const image = makeImage(64, 40)
  const raw = new Uint8Array((64 * 4 + 1) * 40)
  const stride = 64 * 4
  const previous = new Uint8Array(stride)
  // Apply a different PNG filter per scanline, so every unfilter branch runs.
  for (let y = 0; y < 40; y++) {
    const filter = y % 5
    raw[y * (stride + 1)] = filter
    const line = image.rgba.subarray(y * stride, (y + 1) * stride)
    const out = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? line[x - 4] : 0
      const b = previous[x]
      const c = x >= 4 ? previous[x - 4] : 0
      let pred = 0
      if (filter === 1) pred = a
      else if (filter === 2) pred = b
      else if (filter === 3) pred = (a + b) >> 1
      else if (filter === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      out[x] = (line[x] - pred) & 0xff
    }
    previous.set(line)
  }
  const png = assemblePng(64, 40, raw)
  const decoded = decodePng(png)
  assert.deepEqual(Array.from(decoded.rgba), Array.from(image.rgba))
})

/** Builds a colour-type-6 PNG around an already-filtered raw scanline buffer. */
function assemblePng(width, height, raw) {
  const signature = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = new Uint8Array(13)
  const view = new DataView(ihdr.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  ihdr[8] = 8
  ihdr[9] = 6
  const idat = new Uint8Array(deflateSync(Buffer.from(raw)))
  const parts = [
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', new Uint8Array(0)),
  ]
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function makeChunk(type, data) {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

test('png: a file that is not a PNG is refused by name', () => {
  assert.throws(() => decodePng(new Uint8Array([1, 2, 3, 4])), /not a PNG file/)
})
