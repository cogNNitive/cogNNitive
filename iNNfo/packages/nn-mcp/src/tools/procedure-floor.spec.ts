import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { listInstalledProcedures } from '@cognnitive/nn-core/engine/floor-procedures'
import { resolveProcedure } from './procedure-state.js'
import { procedureStart } from './procedure-record.js'

/**
 * S11 — a procedure a bluepriNNt package ships is startable by id from the domaiNN root.
 *
 * The last step of the `procedure_start` precedence scans the packages installed under
 * `specs/bluepriNNts/<name>/` when no scope declares the id, and only exactly one declaring
 * package resolves it. Measured 2026-11-26 on the music-bands PoC (Engram #3674, defect 9) the
 * same call resolved against the server root instead and wrote a stray run into another
 * domain, so this contract is pinned here: resolution is scoped to the caller's domaiNN, and
 * an ambiguous id is refused naming every candidate instead of picking one by scan order.
 */
const FIXTURES = resolve(import.meta.dirname!, '..', '..', '..', 'nn-core', 'tests', 'fixtures')
const FIX = join(FIXTURES, 'scoped-portfolio')

const procDoc = (title: string): string =>
  `---\nlevel: 3\ntitle: "${title}"\nknowledge_version: "V_0-1-0"\n---\n\n# NN Procedure\n`

let scratch: string

beforeAll(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), 'nn-procedure-floor-')))
})

afterAll(() => rmSync(scratch, { recursive: true, force: true }))

/** A copy of the portfolio fixture with the given packages installed in the domaiNN. */
function domainWith(packages: Array<{ name: string; procedures: string[] }>): string {
  const dir = join(scratch, `domain-${Math.random().toString(36).slice(2)}`)
  cpSync(FIX, dir, { recursive: true })
  for (const pkg of packages) {
    const base = join(dir, 'specs', 'bluepriNNts', pkg.name)
    mkdirSync(join(base, 'procedures'), { recursive: true })
    writeFileSync(join(base, 'spec_NN.md'), '---\nlevel: 2\nspec_version: "V_0-1-0"\n---\n')
    for (const id of pkg.procedures) {
      writeFileSync(join(base, 'procedures', `${id}_procedures_NN.md`), procDoc(id))
    }
  }
  return dir
}

describe('procedure resolution reaches a package installed in the domaiNN (S11)', () => {
  it('starts the real procedure for documenting a procedure from an installed package', async () => {
    const dir = domainWith([])
    const source = resolve(import.meta.dirname!, '../../../../specs/bluepriNNts/procedures')
    cpSync(source, join(dir, 'specs', 'bluepriNNts', 'procedures'), { recursive: true })
    cpSync(
      resolve(import.meta.dirname!, '../../../../specs/bluepriNNts/runs'),
      join(dir, 'specs', 'bluepriNNts', 'runs'),
      { recursive: true },
    )
    cpSync(
      resolve(import.meta.dirname!, '../../../../specs/iNNfo_V_0-9-0_NN.md'),
      join(dir, 'specs', 'iNNfo_V_0-9-0_NN.md'),
    )
    cpSync(
      resolve(import.meta.dirname!, '../../../../specs/defiNNition_V_0-1-0_NN.md'),
      join(dir, 'specs', 'defiNNition_V_0-1-0_NN.md'),
    )
    const result = await procedureStart(dir, {
      procedure: 'document-sop',
      run: 'document-procedure-test',
      params: { intake: 'brief.md', sop: 'procedures/new_procedures_NN.md' },
    })
    expect(result.ok, JSON.stringify(result)).toBe(true)
    expect(result).toHaveProperty('run', 'document-procedure-test')
  })
  it('lists the procedures each installed package ships', async () => {
    const dir = domainWith([{ name: 'mypkg', procedures: ['only-here'] }])
    const installed = await listInstalledProcedures(dir)
    const mine = installed.find((p) => p.name === 'mypkg')
    expect(mine).toBeDefined()
    expect(mine!.procedures.map((d) => d.id)).toContain('only-here')
  })

  it('resolves an id that only an installed package declares, from the domaiNN root', async () => {
    const dir = domainWith([{ name: 'mypkg', procedures: ['only-here'] }])
    const resolved = await resolveProcedure(dir, 'only-here')
    expect(resolved.ok).toBe(true)
    if (!resolved.ok) return
    expect(resolved.procedure.address).toBe(
      'bluepriNNt:mypkg/procedures/only-here_procedures_NN.md',
    )
  })

  it('refuses an ambiguous id naming every declaring package instead of choosing by scan order', async () => {
    const dir = domainWith([
      { name: 'alpha', procedures: ['shared-id'] },
      { name: 'beta', procedures: ['shared-id'] },
    ])
    const resolved = await resolveProcedure(dir, 'shared-id')
    expect(resolved.ok).toBe(false)
    if (resolved.ok) return
    expect(resolved.code).toBe('PROCEDURE_NOT_FOUND')
    expect(resolved.detail).toContain('alpha')
    expect(resolved.detail).toContain('beta')
  })

  it('still refuses an id no scope and no package declares', async () => {
    const dir = domainWith([{ name: 'mypkg', procedures: ['only-here'] }])
    const resolved = await resolveProcedure(dir, 'nowhere-at-all')
    expect(resolved.ok).toBe(false)
    if (resolved.ok) return
    expect(resolved.code).toBe('PROCEDURE_NOT_FOUND')
  })
})
