/**
 * nn-conntent/scripts/lib/link-fallback.mjs
 *
 * The ONE list of link refusals the engine answers with a copy.
 *
 * Two modules stage files by hardlink and fall back to a copy when the filesystem refuses:
 * `stage-assets.mjs` (provider cache assets into a HyperFrames project) and `delivery.mjs`
 * (rendered outputs into `deliveries/v<N>/`). They carried separate lists and drifted: one
 * answered EACCES/EMLINK and the other did not, and neither answered EISDIR, which is what a
 * Google Drive mount reports on `linkSync` — so a Drive-hosted episode threw instead of copying
 * (issue #1127). One constant means the two can no longer disagree.
 *
 * A code is listed here when a copy is a CORRECT answer to it: the link was refused for a
 * reason the destination does not share, and the bytes are still what the caller asked for.
 * An error that is not here is a real failure and is rethrown.
 *
 * Zero external dependencies. ESM module.
 */

export const LINK_FALLBACK_CODES = new Set([
  // Different device/volume: link cannot cross a mount (the common Drive and external-disk case).
  'EXDEV',
  // No permission to link, or the filesystem refuses the operation outright.
  'EPERM',
  'EACCES',
  // The filesystem does not support hardlinks.
  'ENOTSUP',
  // Too many links on the inode.
  'EMLINK',
  // The destination path resolved to a directory: the link target is not usable as a file.
  // Reported by filesystems that back onto a Drive/sync mount (issue #1127).
  'EISDIR',
]);
