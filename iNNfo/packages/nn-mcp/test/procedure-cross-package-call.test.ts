import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureStart } from '../src/tools/procedure-record.js'
import { procedureState } from '../src/tools/procedure-state.js'
import { validateProcedure } from '../src/tools/validate-procedure.js'

/**
 * `call:: <package>/<slug>`: a step calls a procedure another installed bluepriNNt package ships.
 * The TestLab domaiNN installs the `procedures` package, whose usage procedure
 * (`using-the-domain-blueprint`, no slots) is the called one. A bare slug keeps naming a document
 * of the caller's own folder.
 */

const SLOW = { timeout: 120_000 }
const LAB = join(import.meta.dirname!, '..', '..', '..', '..', 'test', 'fixtures', 'testlab')
const QUALIFIED = 'procedures/using-the-domain-blueprint'

let root: string

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-cross-package-call-')))
  cpSync(LAB, root, { recursive: true })
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  process.env.INNFO_GLOBAL_DIR = join(root, '.global')
  process.env.INNFO_SKILLS_DIR = join(root, '.skills')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  // The invoice-intake step of the handover calls a document of its own folder; point it at the
  // installed package instead.
  const doc = join(root, 'procedures', 'TestLab_admin_handover_procedures_NN.md')
  const text = readFileSync(doc, 'utf8')
  expect(text).toContain('call:: admin-invoice-intake')
  writeFileSync(doc, text.replace('call:: admin-invoice-intake', `call:: ${QUALIFIED}`))
})

afterEach(() => {
  delete process.env.INNFO_CACHE_DIR
  delete process.env.INNFO_GLOBAL_DIR
  delete process.env.INNFO_SKILLS_DIR
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

type Result = { ok: boolean; code?: string; detail?: string; [key: string]: unknown }
const ok = <T extends Result>(r: T): T => {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}: ${JSON.stringify(r)}`)
  return r
}
interface State extends Result {
  step: {
    slug: string
    call?: { slug: string; procedure?: string }
    called_runs?: Array<{ run: string; status: string }>
  } | null
  caller?: string
}
const stateOf = async (run: string) => ok((await procedureState(root, { run })) as Result) as State

describe('a call to a procedure of another installed package', () => {
  it('is named by the qualified call and by the ref procedure_start takes', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    const s = await stateOf('inv')
    expect(s.step).toMatchObject({
      slug: 'invoice-intake',
      call: { slug: QUALIFIED, procedure: QUALIFIED },
    })
  })

  it('starts the called procedure by the qualified call and records the caller', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    ok(
      await procedureStart(root, {
        procedure: QUALIFIED,
        run: 'inv-usage',
        caller: 'inv@invoice-intake',
      }),
    )
    expect((await stateOf('inv-usage')).caller).toBe('inv@invoice-intake')
    expect((await stateOf('inv')).step?.called_runs).toEqual([{ run: 'inv-usage', status: 'open' }])
  })

  it('refuses a slug the package does not declare', SLOW, async () => {
    const r = await procedureStart(root, { procedure: 'procedures/no-such-slug', run: 'x' })
    expect(r).toMatchObject({ ok: false, code: 'PROCEDURE_NOT_FOUND' })
    expect(JSON.stringify(r)).toContain('no-such-slug')
  })

  it('refuses a package the domaiNN has not installed, and says so', SLOW, async () => {
    const r = await procedureStart(root, {
      procedure: 'ghost/using-the-domain-blueprint',
      run: 'x',
    })
    expect(r).toMatchObject({ ok: false, code: 'PROCEDURE_NOT_FOUND' })
    expect(JSON.stringify(r)).toMatch(/ghost.*not installed/i)
  })

  it('does not let a bare slug reach into another package', SLOW, async () => {
    ok(await procedureStart(root, { procedure: 'testlab-admin-handover', run: 'inv' }))
    const r = await procedureStart(root, {
      procedure: 'using-the-domain-blueprint',
      run: 'x',
      caller: 'inv@invoice-intake',
    })
    expect(r).toMatchObject({ ok: false, code: 'PROCEDURE_NOT_FOUND' })
  })
})

describe('validate_procedure on a qualified call', () => {
  const doc = (call: string) => `---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Caller"
---

# NN Procedure

## NN Procedure: Caller
slug:: caller
short_name:: Caller
category:: custom
summary:: Calls a procedure of another package.

### NN Step: Hand over
slug:: hand-over
step_type:: task
executor:: human
call:: ${call}
Start the called procedure.
`
  const codesOf = async (call: string) => {
    const r = await validateProcedure(root, { content: doc(call) })
    return [...r.errors, ...r.warnings].map((e) => e.code)
  }

  it('accepts a slug the installed package declares', SLOW, async () => {
    const codes = await codesOf(QUALIFIED)
    expect(codes).not.toContain('CALL_PACKAGE_NOT_INSTALLED')
    expect(codes).not.toContain('CALL_TARGET_NOT_FOUND')
  })

  it('reports a package that is not installed', SLOW, async () => {
    expect(await codesOf('ghost/using-the-domain-blueprint')).toContain(
      'CALL_PACKAGE_NOT_INSTALLED',
    )
  })

  it('reports a slug the package does not declare', SLOW, async () => {
    expect(await codesOf('procedures/no-such-slug')).toContain('CALL_TARGET_NOT_FOUND')
  })
})
