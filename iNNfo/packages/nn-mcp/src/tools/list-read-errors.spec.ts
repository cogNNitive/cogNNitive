import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { join } from 'node:path'
import { rm, mkdir, writeFile } from 'node:fs/promises'

// A parse failure is what the read must surface; the real parser is lenient, so it is forced.
vi.mock('@cognnitive/nn-core', async (original) => ({
  ...(await original<typeof import('@cognnitive/nn-core')>()),
  parseKnowledge: () => {
    throw new Error('unparseable document')
  },
}))

const { readKnowledge } = await import('./list-read.js')

const rootDir = join(import.meta.dirname!, '..', '..', 'temp-test-list-read-errors')

describe('readKnowledge failures', () => {
  beforeEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
    await mkdir(rootDir, { recursive: true })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  it('surfaces a parse failure instead of reporting the document as not found', async () => {
    await writeFile(join(rootDir, 'Broken_NN.md'), '---\nlevel: 3\n---\n', 'utf-8')
    await expect(readKnowledge(rootDir, 'Broken')).rejects.toThrow('unparseable document')
  })
})
