import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { listBlueprintProcedures } from '../src/tools/spec.js'

/**
 * `list_blueprint_procedures` lists the procedures of a bluepriNNt; the procedures a domaiNN
 * authors itself (TestLab's `procedures/*_procedures_NN.md`) are reached with `path`. The two are
 * different questions, so the tool says so instead of returning nothing for the second one.
 */

const LAB = join(import.meta.dirname!, '..', '..', '..', '..', 'test', 'fixtures', 'testlab')
let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-list-procedures-')))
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

describe('list_blueprint_procedures over a domaiNN', () => {
  it('lists the domaiNN own procedures with path, and its description says so', async () => {
    const scoped = (await listBlueprintProcedures(root, { path: '.' })) as unknown as {
      ok: boolean
      procedures: Array<{ id: string }>
    }
    expect(scoped.ok).toBe(true)
    expect(scoped.procedures.map((p) => p.id)).toContain('testlab-admin-handover')
    const { toolDefinitions } = await import('../src/server.js')
    const description = toolDefinitions.find(
      (t) => t.name === 'list_blueprint_procedures',
    )?.description
    expect(description).toMatch(/domaiNN's own procedures/i)
    expect(description).toContain('path')
  })
})
