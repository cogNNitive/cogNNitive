/**
 * scripts/preview/png.mjs
 *
 * A PNG encoder and decoder for the capture loop. The decoder has no dependencies on purpose:
 * the preview has to read a screenshot wherever Node runs, and a screenshot is a very plain
 * pixel array anyway.
 *
 * Encoder: 8-bit RGBA, filter 0 (None) per scanline, compressed with Node's built-in zlib.
 * Decoder: every colour type, bit depth 8 and 16, all five filters, multiple IDAT chunks and
 * stored, fixed-Huffman or dynamic-Huffman deflate.
 */

import { deflateSync } from 'node:zlib'

const SIGNATURE = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

/**
 * @param {Uint8Array} bytes
 * @returns {number} the CRC-32 of `bytes`, as PNG (and zip) define it
 */
export function crc32(bytes) {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  const body = out.subarray(4, 8 + data.length)
  view.setUint32(8 + data.length, crc32(body))
  return out
}

/**
 * Encodes a PNG file's IDAT: the pixel rows, deflated.
 *
 * Node's own zlib does the compression. Nothing is installed for it (it is built in), and a
 * preview image is data for a human, not a byte a contract pins: the encoder makes small files
 * while the decoder stays dependency-free, which is the half that has to run anywhere.
 *
 * @param {Uint8Array} raw - filtered scanlines
 * @returns {Uint8Array}
 */
export function deflate(raw) {
  return new Uint8Array(deflateSync(Buffer.from(raw), { level: 6 }))
}

/**
 * Encodes an RGBA pixel buffer as a PNG file.
 *
 * @param {{ width: number, height: number, rgba: Uint8ClampedArray | Uint8Array }} image
 * @returns {Uint8Array}
 */
export function encodePng(image) {
  const { width, height, rgba } = image
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error(`encodePng: invalid size ${width}x${height}`)
  }
  if (rgba.length !== width * height * 4) {
    throw new Error(`encodePng: expected ${width * height * 4} RGBA bytes, got ${rgba.length}`)
  }
  const rowBytes = width * 4 + 1
  const raw = new Uint8Array(rowBytes * height)
  for (let y = 0; y < height; y++) {
    raw[y * rowBytes] = 0 // filter: None
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * rowBytes + 1)
  }
  const ihdr = new Uint8Array(13)
  const view = new DataView(ihdr.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // colour type: RGBA
  ihdr[10] = 0 // deflate
  ihdr[11] = 0 // adaptive filtering
  ihdr[12] = 0 // no interlace

  const parts = [
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflate(raw)),
    chunk('IEND', new Uint8Array(0)),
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

/**
 * A synchronous inflate (RFC 1951) that understands stored, fixed-Huffman and dynamic-
 * Huffman blocks. It is a general decoder rather than a ZIP-friendly one on purpose:
 * Chromium's PNGs use dynamic Huffman.
 *
 * @param {Uint8Array} input - zlib stream (RFC 1950 wrapper included)
 * @returns {Uint8Array}
 */
export function inflateZlib(input) {
  if (input.length < 2) throw new Error('inflate: stream too short')
  const cmf = input[0]
  const flg = input[1]
  if ((cmf & 0x0f) !== 8) throw new Error('inflate: not a deflate stream')
  if ((cmf * 256 + flg) % 31 !== 0) throw new Error('inflate: bad zlib header checksum')
  if (flg & 0x20) throw new Error('inflate: preset dictionary is not supported')
  return inflateRaw(input.subarray(2))
}

/**
 * @param {Uint8Array} data - raw deflate blocks (no zlib wrapper)
 * @returns {Uint8Array}
 */
export function inflateRaw(data) {
  // One growable buffer, not a chunk per symbol: a screenshot is millions of symbols and an
  // append-per-literal list makes the decode quadratic.
  let out = new Uint8Array(Math.max(1024, data.length * 3))
  let produced = 0
  let pos = 0
  let bitBuf = 0
  let bitCount = 0

  const reserve = (extra) => {
    if (produced + extra <= out.length) return
    let size = out.length
    while (size < produced + extra) size *= 2
    const grown = new Uint8Array(size)
    grown.set(out.subarray(0, produced))
    out = grown
  }

  const readByte = () => {
    if (pos >= data.length) throw new Error('inflate: unexpected end of stream')
    return data[pos++]
  }
  const bits = (n) => {
    while (bitCount < n) {
      bitBuf |= readByte() << bitCount
      bitCount += 8
    }
    const value = bitBuf & ((1 << n) - 1)
    bitBuf >>>= n
    bitCount -= n
    return value
  }
  const alignToByte = () => {
    // Drop the bits left in the current, partially consumed byte. `bitBuf` and `pos` stay
    // consistent, so the stored block's LEN field is read from where the reader is.
    const drop = bitCount % 8
    bitBuf >>>= drop
    bitCount -= drop
  }
  /**
   * A stored block's payload is byte-aligned and read through the bit reader, which may
   * have pulled whole bytes past it. Those come back, in the order they were pulled.
   */
  const giveBack = () => {
    const whole = Math.floor(bitCount / 8)
    for (let i = 0; i < whole; i++) {
      pos -= 1
      if (data[pos] === undefined) throw new Error('inflate: alignment walked off the stream')
    }
    bitBuf = 0
    bitCount = 0
  }
  const finishBytes = () => out.slice(0, produced)

  /** @type {Map<number, number> | null} */
  let fixedLiteral = null
  /** @type {Map<number, number> | null} */
  let fixedDistance = null

  function buildFixed() {
    /** @type {number[]} */
    const literalLengths = []
    for (let s = 0; s < 288; s++) {
      literalLengths.push(s < 144 ? 8 : s < 256 ? 9 : s < 280 ? 7 : 8)
    }
    fixedLiteral = canonical(literalLengths)
    fixedDistance = canonical(new Array(32).fill(5))
  }

  /**
   * Decodes one symbol through a lookup table, one bit at a time.
   *
   * Deflate packs Huffman codes most-significant-bit first inside a stream that is otherwise
   * least-significant-bit first, so `bits(1)` hands them over reversed. The table is keyed on
   * `length << 15 | code`, where `code` is the canonical MSB-first number, and the bits read so
   * far are reversed as they accumulate. A lookup is O(1), which matters: a screenshot is
   * millions of symbols.
   *
   * @param {Map<number, number>} table - `(length << 15 | code) -> symbol`
   */
  function decodeSymbol(table) {
    let reversed = 0
    for (let len = 1; len <= 15; len++) {
      reversed |= bits(1) << (len - 1)
      const symbol = table.get(len * 32768 + reverseBits(reversed, len))
      if (symbol !== undefined) return symbol
    }
    throw new Error('inflate: invalid Huffman code')
  }

  const LENGTH_BASE = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131,
    163, 195, 227, 258,
  ]
  const LENGTH_EXTRA = [
    0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
  ]
  const DIST_BASE = [
    1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049,
    3073, 4097, 6145, 8193, 12289, 16385, 24577,
  ]
  const DIST_EXTRA = [
    0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13,
    13,
  ]
  const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]

  let final = 0
  while (!final) {
    final = bits(1)
    const type = bits(2)
    if (type === 0) {
      alignToByte()
      const len = readByte() | (readByte() << 8)
      const nlen = readByte() | (readByte() << 8)
      if ((len ^ 0xffff) !== nlen) throw new Error('inflate: stored block length mismatch')
      reserve(len)
      out.set(data.subarray(pos, pos + len), produced)
      produced += len
      pos += len
      giveBack()
      continue
    }
    let literalTable
    let distanceTable
    if (type === 1) {
      if (!fixedLiteral) buildFixed()
      literalTable = fixedLiteral
      distanceTable = fixedDistance
    } else if (type === 2) {
      const hlit = bits(5) + 257
      const hdist = bits(5) + 1
      const hclen = bits(4) + 4
      const clLengths = new Array(19).fill(0)
      for (let i = 0; i < hclen; i++) clLengths[CL_ORDER[i]] = bits(3)
      const clTable = canonical(clLengths)
      const lengths = []
      while (lengths.length < hlit + hdist) {
        const symbol = decodeSymbol(clTable)
        if (symbol < 16) lengths.push(symbol)
        else if (symbol === 16) {
          const repeat = bits(2) + 3
          const prev = lengths[lengths.length - 1] || 0
          for (let i = 0; i < repeat; i++) lengths.push(prev)
        } else if (symbol === 17) {
          const repeat = bits(3) + 3
          for (let i = 0; i < repeat; i++) lengths.push(0)
        } else {
          const repeat = bits(7) + 11
          for (let i = 0; i < repeat; i++) lengths.push(0)
        }
      }
      literalTable = canonical(lengths.slice(0, hlit))
      distanceTable = canonical(lengths.slice(hlit))
    } else {
      throw new Error(`inflate: invalid block type ${type}`)
    }

    for (;;) {
      const symbol = decodeSymbol(literalTable)
      if (symbol < 256) {
        reserve(1)
        out[produced++] = symbol
        continue
      }
      if (symbol === 256) break
      const lengthIndex = symbol - 257
      if (lengthIndex < 0 || lengthIndex >= LENGTH_BASE.length) {
        throw new Error(`inflate: bad length symbol ${symbol}`)
      }
      const length = LENGTH_BASE[lengthIndex] + bits(LENGTH_EXTRA[lengthIndex])
      const distSymbol = decodeSymbol(distanceTable)
      if (distSymbol >= DIST_BASE.length)
        throw new Error(`inflate: bad distance symbol ${distSymbol}`)
      const distance = DIST_BASE[distSymbol] + bits(DIST_EXTRA[distSymbol])
      // Byte by byte, never a slice: a distance smaller than the length overlaps the output
      // being written, which is exactly how deflate encodes a run of one value.
      if (distance > produced) {
        throw new Error(`inflate: distance ${distance} beyond output start (produced ${produced})`)
      }
      reserve(length)
      for (let i = 0; i < length; i++) out[produced + i] = out[produced - distance + i]
      produced += length
    }
  }
  return finishBytes()
}

/**
 * Builds the lookup table `decodeSymbol` walks: code lengths per symbol in, `(length << 15 |
 * code)` keys out.
 * @param {number[]} lengths
 * @returns {Map<number, number>}
 */
function canonical(lengths) {
  const maxBits = Math.max(0, ...lengths)
  const blCount = new Array(maxBits + 1).fill(0)
  for (const len of lengths) if (len > 0) blCount[len] += 1
  // RFC 1951 3.2.2: the first code of length b follows the last code of length b-1 and
  // the count of codes at b-1.
  const nextCode = new Array(maxBits + 1).fill(0)
  let code = 0
  for (let b = 1; b <= maxBits; b++) {
    code = (code + blCount[b - 1]) << 1
    nextCode[b] = code >>> 0
  }
  const table = new Map()
  for (let symbol = 0; symbol < lengths.length; symbol++) {
    const len = lengths[symbol]
    if (!len) continue
    table.set(len * 32768 + nextCode[len]++, symbol)
  }
  return table
}

/**
 * Reverses the low `n` bits of `value`. A Huffman code arrives bit-reversed because deflate
 * reads its bit stream least-significant-bit first while it packs codes MSB-first.
 * @param {number} value
 * @param {number} n
 * @returns {number}
 */
function reverseBits(value, n) {
  let out = 0
  for (let i = 0; i < n; i++) out |= ((value >> i) & 1) << (n - 1 - i)
  return out
}

/**
 * Decodes a PNG file into RGBA pixels.
 *
 * @param {Uint8Array} bytes
 * @returns {{ width: number, height: number, rgba: Uint8ClampedArray }}
 */
export function decodePng(bytes) {
  for (let i = 0; i < SIGNATURE.length; i++) {
    if (bytes[i] !== SIGNATURE[i]) throw new Error('decodePng: not a PNG file')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 8
  let width = 0
  let height = 0
  let bitDepth = 8
  let colorType = 6
  let interlace = 0
  const idat = []
  let palette = null
  let transparency = null
  let seenHeader = false

  while (offset < bytes.length) {
    const length = view.getUint32(offset)
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    )
    const data = bytes.subarray(offset + 8, offset + 8 + length)
    if (type === 'IHDR') {
      width = view.getUint32(offset + 8)
      height = view.getUint32(offset + 12)
      bitDepth = data[8]
      colorType = data[9]
      interlace = data[12]
      seenHeader = true
    } else if (type === 'PLTE') {
      palette = data
    } else if (type === 'tRNS') {
      transparency = data
    } else if (type === 'IDAT') {
      idat.push(data)
    } else if (type === 'IEND') {
      break
    }
    offset += 12 + length
  }
  if (!seenHeader) throw new Error('decodePng: missing IHDR')
  if (interlace !== 0) throw new Error('decodePng: interlaced PNGs are not supported')
  if (bitDepth !== 8 && bitDepth !== 16) {
    throw new Error(`decodePng: unsupported bit depth ${bitDepth}`)
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType]
  if (!channels) throw new Error(`decodePng: unsupported colour type ${colorType}`)

  const joined = new Uint8Array(idat.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of idat) {
    joined.set(part, at)
    at += part.length
  }
  // A PNG IDAT is a zlib stream (RFC 1950), Chromium's included. The encoder here writes
  // raw deflate blocks to keep its bytes deterministic, so a stream without the two-byte
  // header is read as raw - the check is the same one zlib itself uses.
  const wrapped =
    joined.length >= 2 && (joined[0] & 0x0f) === 8 && (joined[0] * 256 + joined[1]) % 31 === 0
  const raw = wrapped ? inflateZlib(joined) : inflateRaw(joined)
  const bytesPerPixel = Math.max(1, Math.floor((channels * bitDepth) / 8))
  const stride = width * bytesPerPixel
  const expected = (stride + 1) * height
  if (raw.length < expected) {
    throw new Error(`decodePng: expected ${expected} bytes of image data, got ${raw.length}`)
  }

  const pixels = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    const out = pixels.subarray(y * stride, (y + 1) * stride)
    const prev = y > 0 ? pixels.subarray((y - 1) * stride, y * stride) : null
    for (let x = 0; x < stride; x++) {
      const a = x >= bytesPerPixel ? out[x - bytesPerPixel] : 0
      const b = prev ? prev[x] : 0
      const c = prev && x >= bytesPerPixel ? prev[x - bytesPerPixel] : 0
      out[x] = unfilter(filter, line[x], a, b, c)
    }
  }

  const rgba = new Uint8ClampedArray(width * height * 4)
  const readAt = (line, index) => (bitDepth === 16 ? line[index * 2] : line[index])
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4
      const line = pixels.subarray(y * stride, (y + 1) * stride)
      if (colorType === 6) {
        rgba[dst] = readAt(line, x * 4)
        rgba[dst + 1] = readAt(line, x * 4 + 1)
        rgba[dst + 2] = readAt(line, x * 4 + 2)
        rgba[dst + 3] = readAt(line, x * 4 + 3)
      } else if (colorType === 2) {
        rgba[dst] = readAt(line, x * 3)
        rgba[dst + 1] = readAt(line, x * 3 + 1)
        rgba[dst + 2] = readAt(line, x * 3 + 2)
        rgba[dst + 3] = 255
      } else if (colorType === 0) {
        const v = readAt(line, x)
        rgba[dst] = v
        rgba[dst + 1] = v
        rgba[dst + 2] = v
        rgba[dst + 3] = 255
      } else if (colorType === 4) {
        const v = readAt(line, x * 2)
        rgba[dst] = v
        rgba[dst + 1] = v
        rgba[dst + 2] = v
        rgba[dst + 3] = readAt(line, x * 2 + 1)
      } else {
        const index = readAt(line, x)
        rgba[dst] = palette ? palette[index * 3] : 0
        rgba[dst + 1] = palette ? palette[index * 3 + 1] : 0
        rgba[dst + 2] = palette ? palette[index * 3 + 2] : 0
        rgba[dst + 3] =
          transparency && transparency[index] !== undefined ? transparency[index] : 255
      }
    }
  }
  return { width, height, rgba }
}

function unfilter(filter, value, a, b, c) {
  switch (filter) {
    case 0:
      return value
    case 1:
      return (value + a) & 0xff
    case 2:
      return (value + b) & 0xff
    case 3:
      return (value + ((a + b) >> 1)) & 0xff
    case 4: {
      const p = a + b - c
      const pa = Math.abs(p - a)
      const pb = Math.abs(p - b)
      const pc = Math.abs(p - c)
      const pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      return (value + pred) & 0xff
    }
    default:
      throw new Error(`decodePng: unknown filter ${filter}`)
  }
}
