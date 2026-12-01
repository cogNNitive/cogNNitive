import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

// Every test file gets its own resolver cache. Without this, a suite that sets no
// INNFO_CACHE_DIR writes fetched or locally-read specs into the machine's shared
// `os.tmpdir()/innfo-specs`, where real domains read them back (see
// tests/cache-isolation.test.ts). Suites that set their own value still win.
if (!process.env.INNFO_CACHE_DIR) {
  process.env.INNFO_CACHE_DIR = mkdtempSync(join(tmpdir(), 'nn-core-test-cache-'))
}
