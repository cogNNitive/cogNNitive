import { describe, it, expect } from 'vitest'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { defaultCacheDir } from '@cognnitive/nn-core/engine/resolver-node'

// Measured 2026-12-01: suites that wrote ancestor stubs as local files (and set no
// INNFO_CACHE_DIR) had the resolver copy them into the machine's shared
// `os.tmpdir()/innfo-specs` cache, which then broke every real domain resolving
// iNNfo_V_0-7-0 on that machine. No suite may reach the shared cache.
describe('resolver cache isolation for the whole suite', () => {
  it('points the default cache away from the shared OS cache without any per-suite setup', () => {
    const shared = resolve(join(tmpdir(), 'innfo-specs'))
    expect(process.env.INNFO_CACHE_DIR).toBeTruthy()
    expect(resolve(defaultCacheDir())).not.toBe(shared)
    expect(resolve(defaultCacheDir()).startsWith(shared)).toBe(false)
  })
})
