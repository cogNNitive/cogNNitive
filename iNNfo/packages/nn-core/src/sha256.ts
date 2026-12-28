import { createHash } from 'node:crypto'

/** SHA-256 of `bytes` (a string is encoded as UTF-8), lowercase hex. Node only. */
export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash('sha256').update(bytes).digest('hex')
}
