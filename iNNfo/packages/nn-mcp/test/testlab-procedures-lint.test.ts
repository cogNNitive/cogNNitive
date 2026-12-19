import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validateProcedure } from '../src/tools/validate-procedure.js'

/**
 * Every procedure the TestLab fixture ships lints without the graph error
 * UNPRODUCED_ARTIFACT: an Artifact element is a produced output, and an external input belongs in
 * the step's `input::`, never in an Artifact block no step produces (TestLab_greeting declared a
 * Template Element that way).
 */

const LAB = join(import.meta.dirname!, '..', '..', '..', '..', 'test', 'fixtures', 'testlab')
let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-testlab-lint-')))
  cpSync(LAB, root, { recursive: true })
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  process.env.INNFO_GLOBAL_DIR = join(root, '.global')
  process.env.INNFO_SKILLS_DIR = join(root, '.skills')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
})

afterEach(() => {
  delete process.env.INNFO_CACHE_DIR
  delete process.env.INNFO_GLOBAL_DIR
  delete process.env.INNFO_SKILLS_DIR
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

describe('TestLab procedures', () => {
  it('declare no artifact that no step produces', async () => {
    const files = readdirSync(join(root, 'procedures')).filter((f) => f.endsWith('_NN.md'))
    expect(files).toContain('TestLab_greeting_procedures_NN.md')
    for (const file of files) {
      const result = await validateProcedure(root, { path: `procedures/${file}` })
      const codes = [...result.errors, ...result.warnings].map((d) => d.code)
      expect(codes, file).not.toContain('UNPRODUCED_ARTIFACT')
    }
  })
})
