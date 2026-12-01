import { describe, it, expect } from 'vitest'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { defaultCacheDir } from '../src/cache-dir.js'

// The changeset index and resolver cache default to the machine's shared
// `os.tmpdir()/innfo-specs`; real domains read it back. No suite may write it.
describe('cache isolation for the whole suite', () => {
  it('points the default cache away from the shared OS cache without any per-suite setup', () => {
    const shared = resolve(join(tmpdir(), 'innfo-specs'))
    expect(process.env.INNFO_CACHE_DIR).toBeTruthy()
    expect(resolve(defaultCacheDir()).startsWith(shared)).toBe(false)
  })
})
