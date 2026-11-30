/**
 * scripts/preview/diff.mjs
 *
 * Pure image comparison for the console preview loop: no filesystem, no browser, no
 * network. Raster decoding and diffing arrive as injected functions so the contract can
 * be exercised with plain arrays under `node --test`, and the CLI hands it a real PNG
 * decoder.
 */

/** Bytes per pixel, in RGBA order. */
export const CHANNELS = 4

/**
 * Extra area as a ratio of the baseline: the share of the capture for which the baseline has
 * nothing to compare against. Missing area is not penalised — a shorter capture is still
 * compared pixel by pixel over the part both images share.
 *
 * @param {number} baseCount - pixel count of the baseline capture
 * @param {number} shotCount - pixel count of the new capture
 * @returns {number} 0..1
 */
export function sizeMismatchRatio(baseCount, shotCount) {
  const base = Math.max(0, Number(baseCount) || 0)
  const shot = Math.max(0, Number(shotCount) || 0)
  if (base === 0) return shot === 0 ? 0 : 1
  return Math.min(1, Math.max(0, (shot - base) / base))
}

/**
 * @typedef {object} DiffOptions
 * @property {number} [threshold] - 0..100, the share of pixels allowed to change (default 0)
 * @property {number} [channelTolerance] - per-channel difference still counted as equal (default 0)
 * @property {(bytes: Uint8Array) => Promise<{ width: number, height: number, rgba: Uint8ClampedArray }> | { width: number, height: number, rgba: Uint8ClampedArray }} decode
 */

/**
 * @typedef {object} DiffResult
 * @property {boolean} ok - whether the capture stays under the threshold
 * @property {number} percentDiff - share of pixels that differ, 0..100
 * @property {number} diffPixels
 * @property {number} totalPixels
 * @property {number} threshold
 * @property {boolean} sizeMismatch
 * @property {{ width: number, height: number } | null} baseSize
 * @property {{ width: number, height: number } | null} shotSize
 * @property {{ bytes: Uint8Array, width: number, height: number, rgba: Uint8ClampedArray }} base
 * @property {{ bytes: Uint8Array, width: number, height: number, rgba: Uint8ClampedArray }} shot
 */

/**
 * @param {string} percent - a CLI value such as "0.5"
 * @returns {number} the parsed threshold in 0..100
 * @throws when the value is not a number in range
 */
export function parseThreshold(percent) {
  if (typeof percent === 'number') {
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      throw new Error(`threshold must be a number of percent between 0 and 100, got ${percent}`)
    }
    return percent
  }
  const raw = String(percent == null ? '' : percent).trim()
  if (raw === '') throw new Error('threshold is empty')
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`threshold must be a number of percent between 0 and 100, got "${percent}"`)
  }
  return value
}

/**
 * Compares one capture against its baseline.
 *
 * Both images are decoded with the injected `decode`, then compared pixel by pixel; a
 * pixel differs when any RGBA channel (alpha included) is off by more than
 * `channelTolerance`. When the sizes differ the ratio already carries the extra area; on
 * top of that, every pixel that both images share is still compared.
 *
 * @param {Uint8Array} baseBytes - PNG bytes of the baseline
 * @param {Uint8Array} shotBytes - PNG bytes of the new capture
 * @param {DiffOptions} options
 * @returns {Promise<DiffResult>}
 */
export async function diffImages(baseBytes, shotBytes, options) {
  const { decode, threshold = 0, channelTolerance = 0 } = options
  if (typeof decode !== 'function') throw new Error('diffImages needs a decode(bytes) function')
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
    throw new Error(`threshold must be a number of percent between 0 and 100, got ${threshold}`)
  }
  if (!Number.isFinite(channelTolerance) || channelTolerance < 0) {
    throw new Error(`channelTolerance must be a non-negative number, got ${channelTolerance}`)
  }

  const base = await decode(baseBytes)
  const shot = await decode(shotBytes)
  // An opaque white canvas the size of the baseline: the frame a larger capture is
  // painted onto, so "a new element appeared below the fold" reads as changed pixels
  // instead of as a size error.
  const frame = new Uint8ClampedArray(base.rgba.length).fill(255)
  frame.set(shot.rgba.subarray(0, Math.min(shot.rgba.length, frame.length)))

  let diffPixels = 0
  const shared = Math.min(base.rgba.length, frame.length) / CHANNELS
  for (let i = 0; i < shared; i++) {
    const at = i * CHANNELS
    if (
      Math.abs(base.rgba[at] - frame[at]) > channelTolerance ||
      Math.abs(base.rgba[at + 1] - frame[at + 1]) > channelTolerance ||
      Math.abs(base.rgba[at + 2] - frame[at + 2]) > channelTolerance ||
      Math.abs(base.rgba[at + 3] - frame[at + 3]) > channelTolerance
    ) {
      diffPixels += 1
    }
  }

  const totalPixels = Math.max(base.width * base.height, shot.width * shot.height)
  const extraArea = Math.max(0, shot.width * shot.height - base.width * base.height)
  // Extra area has no counterpart in the baseline, so it counts as changed; shared pixels add
  // on top, capped at 100.
  const sizePenalty = sizeMismatchRatio(base.width * base.height, shot.width * shot.height)
  const percentDiff = Math.min(
    100,
    Math.round(((diffPixels + extraArea) / totalPixels) * 10000) / 100,
  )

  return {
    ok: percentDiff <= threshold,
    percentDiff,
    diffPixels,
    totalPixels,
    threshold,
    sizeMismatch: sizePenalty > 0,
    baseSize: { width: base.width, height: base.height },
    shotSize: { width: shot.width, height: shot.height },
    base: { bytes: baseBytes, width: base.width, height: base.height, rgba: base.rgba },
    shot: { bytes: shotBytes, width: shot.width, height: shot.height, rgba: shot.rgba },
  }
}

/**
 * A two-pane PNG for a human: baseline on the left, the capture on the right, and every
 * differing pixel painted in `highlight` (magenta by default).
 *
 * @param {DiffResult} result
 * @param {{ highlight?: [number, number, number] }} [options]
 * @returns {{ width: number, height: number, rgba: Uint8ClampedArray }}
 */
export function composeSideBySide(result, options = {}) {
  const [hr, hg, hb] = options.highlight || [255, 0, 255]
  const base = result.base
  const shot = result.shot
  const width = Math.max(base.width, shot.width)
  const height = Math.max(base.height, shot.height)
  const outWidth = width * 2
  const out = new Uint8ClampedArray(outWidth * height * CHANNELS).fill(255)

  const paint = (image, offsetX) => {
    for (let y = 0; y < image.height; y++) {
      for (let x = 0; x < image.width; x++) {
        const src = (y * image.width + x) * CHANNELS
        const dst = (y * outWidth + offsetX + x) * CHANNELS
        out[dst] = image.rgba[src]
        out[dst + 1] = image.rgba[src + 1]
        out[dst + 2] = image.rgba[src + 2]
        out[dst + 3] = image.rgba[src + 3]
      }
    }
  }
  paint(base, 0)
  paint(shot, width)

  // Highlight only the shared rectangle on the capture half; extra area stays visible as
  // plain canvas, which is where the change actually is.
  const sharedW = Math.min(base.width, shot.width)
  const sharedH = Math.min(base.height, shot.height)
  for (let y = 0; y < sharedH; y++) {
    for (let x = 0; x < sharedW; x++) {
      const a = (y * base.width + x) * CHANNELS
      const b = (y * shot.width + x) * CHANNELS
      const differs =
        base.rgba[a] !== shot.rgba[b] ||
        base.rgba[a + 1] !== shot.rgba[b + 1] ||
        base.rgba[a + 2] !== shot.rgba[b + 2] ||
        base.rgba[a + 3] !== shot.rgba[b + 3]
      if (!differs) continue
      const dst = (y * outWidth + width + x) * CHANNELS
      out[dst] = hr
      out[dst + 1] = hg
      out[dst + 2] = hb
      out[dst + 3] = 255
    }
  }
  return { width: outWidth, height, rgba: out }
}
