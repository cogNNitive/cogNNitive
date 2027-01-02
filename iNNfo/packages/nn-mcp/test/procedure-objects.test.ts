import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cpSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { loadChangeLog } from '@cognnitive/nn-core'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { writeProposedChangeset } from '@cognnitive/nn-core/engine/propose-changeset'
import { procedurePending } from '../src/tools/procedure-pending.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { procedureState } from '../src/tools/procedure-state.js'
import { recordArtifact } from '../src/tools/record-artifact.js'
import { validateProcedure } from '../src/tools/validate-procedure.js'
import { carryMetaSpecs } from './helpers/core-blueprints'

/** Procedures over objects (phase 2 of the object-procedure model), on its own contract example. */

const SLOW = { timeout: 120_000 }
const SPECS = join(import.meta.dirname, '../../../specs')

const BLUEPRINT = `---
spec_version: "V_0-12-0"
level: 2
blueprint_version: "V_0-1-0"
blueprint_name: "contracts"
title: "Contracts"
parent_spec:
  name: "iNNfo_V_0-12-0"
  url: "specs/iNNfo_V_0-12-0_NN.md"
---

# NN index
* [[Client]]
* [[Contract]]
* [[Template]]

# NN Concept Definition
## NN Concept Definition: Client
type:: list
## NN Concept Definition: Contract
type:: list
## NN Concept Definition: Template
type:: list

# NN Field Definition
## NN Field Definition: amount
concept:: Contract
type:: number
## NN Field Definition: status
concept:: Contract
type:: select
options:: [draft, revised, sent, cancelled]
transitions:: {"": ["draft"], "draft": ["revised", "cancelled"], "revised": ["draft", "sent"], "sent": [], "cancelled": []}
conditions:: {"sent": ["amount < 50000"]}
## NN Field Definition: document
concept:: Contract
type:: file
template:: deals@letter
## NN Field Definition: file
concept:: Template
type:: string
## NN Field Definition: target_concept
concept:: Template
type:: string
## NN Field Definition: template_version
concept:: Template
type:: string
`

const MODEL = `---
spec_version: "V_0-12-0"
level: 3
parent_spec:
  name: "contracts_V_0-1-0"
  url: "specs/contracts_V_0-1-0_NN.md"
knowledge_version: "V_0-1-0"
title: "Deals"
---

# NN index
* [[Client]]
* [[Contract]]
* [[Template]]

# NN Client
## NN Client: Rossi
slug:: rossi

# NN Contract
## NN Contract: Acme
slug:: acme
amount:: 12000
status:: draft

# NN Template
## NN Template: Letter
slug:: letter
file:: templates/letter.md
target_concept:: Contract
template_version:: V_1-0-0
`

const PROCEDURE = `---
spec_version: "V_0-5-0"
level: 3
parent_spec:
  name: "procedures"
  url: "specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Hire a client"
---

# NN index
* [[Procedure]]
  * [[Step]]

# NN Procedure
## NN Procedure: Hire a client
slug:: hire
short_name:: Hire a client
category:: custom
summary:: Writes, reviews and sends one contract.
receives:: [client: Client]
creates:: [contract: Contract]

### NN Step: Write the contract
slug:: write
input:: @client
output:: @contract draft
next:: @generate

### NN Step: Generate the document
slug:: generate
executor:: engine
input:: @contract draft
output:: @contract.document
next:: @review

### NN Step: Review
slug:: review
step_type:: decision
executor:: human
deadline:: 14d
decision:: Is the contract right?
input:: [@contract draft, @contract.document]
output:: [approve → @contract revised, change → @contract draft]
next:: [approve → @size, change → @write]

### NN Step: Large amount
slug:: size
step_type:: decision
executor:: engine
next:: [contract.amount > 10000 → @authorize, else → @send]

### NN Step: Authorize
slug:: authorize
step_type:: decision
executor:: agent
result:: authorization.md
next:: [yes → @send, no → @stop]

### NN Step: Send
slug:: send
input:: @contract revised
output:: @contract sent

### NN Step: Stop
slug:: stop
`

const NOTES = `---
spec_version: "V_0-5-0"
level: 3
parent_spec:
  name: "procedures"
  url: "specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Audit"
---

# NN Procedure
## NN Procedure: Audit
slug:: audit
short_name:: Audit
category:: audit
summary:: Finds and plans.

### NN Step: Look
slug:: look
executor:: engine
command:: node write.mjs {result}
result:: findings.md
next:: @plan

### NN Step: Plan
slug:: plan
executor:: engine
command:: node copy.mjs {look.result} {result}
input:: @look.result
result:: reports/plan.md
`

let root: string
const at = (path: string): string => join(root, ...path.split('/'))
const read = (path: string): string => readFileSync(at(path), 'utf-8')
async function put(path: string, text: string): Promise<void> {
  await mkdir(dirname(at(path)), { recursive: true })
  await writeFile(at(path), text, 'utf-8')
}

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-run-objects-')))
  process.env.INNFO_CACHE_DIR = at('.cache')
  process.env.INNFO_GLOBAL_DIR = at('.global')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  for (const name of ['runs', 'procedures']) {
    const spec = `specs/bluepriNNts/${name}/spec_NN.md`
    await mkdir(dirname(at(spec)), { recursive: true })
    cpSync(join(SPECS, 'bluepriNNts', name, 'spec_NN.md'), at(spec))
    carryMetaSpecs(root, at(spec))
  }
  await put('specs/contracts_V_0-1-0_NN.md', BLUEPRINT)
  carryMetaSpecs(root, at('specs/contracts_V_0-1-0_NN.md'))
  cpSync(join(import.meta.dirname, 'fixtures/procedure-runner/domaiNN_NN.md'), at('domaiNN_NN.md'))
  await put('kNNowledge/deals_NN.md', MODEL)
  await put('procedures/hire_procedures_NN.md', PROCEDURE)
  await put('procedures/audit_procedures_NN.md', NOTES)
  await put('templates/letter.md', 'Pays {{amount}}\n')
  await put(
    'write.mjs',
    "import { writeFileSync } from 'node:fs'\nwriteFileSync(process.argv[2], 'found')\n",
  )
  await put(
    'copy.mjs',
    "import { readFileSync, writeFileSync } from 'node:fs'\nwriteFileSync(process.argv[3], 'plan for ' + readFileSync(process.argv[2], 'utf-8'))\n",
  )
})

afterEach(() => {
  delete process.env.INNFO_CACHE_DIR
  delete process.env.INNFO_GLOBAL_DIR
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

/** The document of a run, whatever its placement calls it. */
const runFile = (run: string): string =>
  `runs/${run}/${readdirSync(at(`runs/${run}`)).find((f) => f.endsWith('_NN.md'))!}`

type Result = { ok: boolean; code?: string; [key: string]: unknown }
function ok<T extends Result>(r: T): T {
  if (!r.ok) throw new Error(JSON.stringify(r, null, 1))
  return r
}
const start = (run: string, objects: Record<string, string> = { client: 'deals@rossi' }) =>
  procedureStart(root, { procedure: 'procedures/hire_procedures_NN.md', run, objects })
const record = (run: string, args: Record<string, unknown>) =>
  procedureRecord(root, { run, ...args }) as Promise<Result>
const contract = { objects: { contract: 'deals@acme' } }
const field = (name: string): string | undefined =>
  new RegExp(`slug:: acme\\n[\\s\\S]*?^${name}:: (.*)$`, 'm').exec(
    read('kNNowledge/deals_NN.md'),
  )?.[1]
const current = (r: Result): string | null =>
  (r['state'] as { currentStep: string | null }).currentStep
async function update(target: string, to: string, run?: string): Promise<void> {
  const { path } = await writeProposedChangeset(root, {
    changes: [{ id: 'c-01', op: 'update_field', target, to, evidence: 'decision' }],
    ...(run ? { run } : {}),
  })
  expect((await applyChange(root, path)).errors ?? []).toEqual([])
}
/** A run that reached the review of the contract. */
async function toReview(run: string): Promise<void> {
  ok(await start(run))
  ok(await record(run, { action: 'complete', ...contract }))
  ok(await record(run, { action: 'run' }))
}

describe('a run over objects', SLOW, () => {
  it('is a valid procedure document', async () => {
    const result = await validateProcedure(root, { path: 'procedures/hire_procedures_NN.md' })
    expect(result).toMatchObject({ ok: true })
  })

  it('walks the contract from draft to sent', async () => {
    await toReview('h1')
    expect(field('document')).toBe('artifacts/deals/acme/document_V_1-0-0.md')
    expect(read('artifacts/deals/acme/document_V_1-0-0.md')).toBe('Pays 12000\n')

    ok(await record('h1', { action: 'start' }))
    const before = (await readdir(at('changes'))).length
    const approved = ok(
      await record('h1', { action: 'complete', outcome: 'approve', reason: 'All agreed' }),
    )
    expect(field('status')).toBe('revised')
    expect((await readdir(at('changes'))).length).toBe(before + 1)
    expect(current(approved)).toBe('size')
    expect(approved['objects']).toMatchObject({
      client: { address: 'deals@rossi' },
      contract: { address: 'deals@acme', state: 'revised', seen: 'revised' },
    })

    const ruled = ok(await record('h1', { action: 'run' }))
    expect(current(ruled)).toBe('authorize')
    expect(read(runFile('h1'))).toContain('contract.amount = 12000')

    const path = (ruled['step'] as { result: string }).result
    expect(path).toBe('runs/h1/outputs/authorize/1/authorization.md')
    expect(
      await record('h1', { action: 'complete', outcome: 'yes', reason: 'Within budget' }),
    ).toMatchObject({ ok: false, code: 'MISSING_RESULT', path })
    await put(path, 'Authorized')
    expect(await record('h1', { action: 'complete', outcome: 'yes' })).toMatchObject({
      ok: false,
      code: 'REASON_REQUIRED',
    })
    ok(await record('h1', { action: 'complete', outcome: 'yes', reason: 'Within budget' }))

    const done = ok(await record('h1', { action: 'complete', finish: true }))
    expect(field('status')).toBe('sent')
    expect((done['state'] as { status: string }).status).toBe('completed')
    const moved = loadChangeLog(root).origin('deals@acme&status')
    expect(moved?.run).toBe('h1@send')
  })

  it('goes back with the same object, and renders again only what changed', async () => {
    await toReview('h1')
    const back = ok(await record('h1', { action: 'complete', outcome: 'change' }))
    expect(current(back)).toBe('write')
    expect(
      await record('h1', { action: 'complete', objects: { contract: 'deals@other' } }),
    ).toMatchObject({ ok: false })
    ok(await record('h1', { action: 'complete' }))
    ok(await record('h1', { action: 'run' }))
    expect(field('document')).toBe('artifacts/deals/acme/document_V_1-0-0.md')

    ok(await record('h1', { action: 'complete', outcome: 'change' }))
    await update('deals@acme&amount', '900')
    ok(await record('h1', { action: 'complete' }))
    const rendered = ok(await record('h1', { action: 'run' }))
    expect(field('document')).toBe('artifacts/deals/acme/document_V_1-1-0.md')
    expect(current(rendered)).toBe('review')
  })

  it('refuses a start without its objects, or with one of another concept', async () => {
    expect(await start('h1', {})).toMatchObject({ code: 'OBJECT_REQUIRED', missing: ['client'] })
    expect(await start('h1', { client: 'deals@acme' })).toMatchObject({
      code: 'OBJECT_CONCEPT_MISMATCH',
    })
    expect(await start('h1', { client: 'deals@nobody' })).toMatchObject({
      code: 'OBJECT_NOT_FOUND',
    })
    expect(await readdir(at('runs')).catch(() => [])).toEqual([])
  })

  it('asks for the object a step creates', async () => {
    ok(await start('h1'))
    expect(await record('h1', { action: 'complete' })).toMatchObject({ code: 'OBJECT_NOT_BOUND' })
  })

  it('stops when another run moved the object', async () => {
    await toReview('h1')
    ok(await record('h1', { action: 'start' }))
    await update('deals@acme&status', 'revised', 'other@step')
    expect(await procedureState(root, { run: 'h1' })).toMatchObject({
      state: { status: 'blocked', blockedBy: expect.stringContaining('run other moved it') },
    })
    expect(await record('h1', { action: 'complete', outcome: 'approve' })).toMatchObject({
      ok: false,
      code: 'OBJECT_STATE_CHANGED',
    })
  })

  it('accepts the change a person made towards the same state', async () => {
    await toReview('h1')
    ok(await record('h1', { action: 'start' }))
    await update('deals@acme&status', 'revised')
    ok(await record('h1', { action: 'complete', outcome: 'approve' }))
  })

  it('does not start a step whose object is in another state', async () => {
    await toReview('h1')
    await update('deals@acme&status', 'cancelled')
    expect(await record('h1', { action: 'start' })).toMatchObject({
      code: 'OBJECT_STATE_MISMATCH',
      expected: ['draft'],
      found: 'cancelled',
    })
  })

  it('leaves nothing behind when a condition refuses the state', async () => {
    await update('deals@acme&amount', '90000')
    await toReview('h1')
    ok(await record('h1', { action: 'complete', outcome: 'approve' }))
    ok(await record('h1', { action: 'run' }))
    await put('runs/h1/outputs/authorize/1/authorization.md', 'x')
    ok(await record('h1', { action: 'complete', outcome: 'yes', reason: 'Fine' }))
    const before = await readdir(at('changes'))
    const refused = await record('h1', { action: 'complete' })
    expect(refused).toMatchObject({ ok: false, code: 'OBJECT_STATE_REFUSED' })
    expect(refused['detail']).toContain('amount < 50000')
    expect(field('status')).toBe('revised')
    expect(await readdir(at('changes'))).toEqual(before)
  })

  it('refuses an outcome for a decision the data takes', async () => {
    await toReview('h1')
    ok(await record('h1', { action: 'complete', outcome: 'approve' }))
    expect(await record('h1', { action: 'complete', outcome: 'else' })).toMatchObject({
      code: 'RULE_DECISION',
    })
  })

  it('does not complete with a document made from older data', async () => {
    await put(
      'procedures/hire_procedures_NN.md',
      PROCEDURE.replace('slug:: generate\nexecutor:: engine', 'slug:: generate'),
    )
    ok(await start('h1'))
    ok(await record('h1', { action: 'complete', ...contract }))
    expect(await record('h1', { action: 'complete' })).toMatchObject({ code: 'OUTPUT_EMPTY' })
    ok(
      (await recordArtifact(root, {
        target: 'deals@acme&document',
        origin: 'template',
      })) as unknown as Result,
    )
    await update('deals@acme&amount', '5')
    expect(await record('h1', { action: 'complete' })).toMatchObject({
      code: 'OUTPUT_OUTDATED',
      changed: ['deals@acme&amount'],
    })
  })

  it('leaves a run without objects as it was', async () => {
    ok(await procedureStart(root, { procedure: 'procedures/audit_procedures_NN.md', run: 'a1' }))
    expect(await procedureState(root, { run: 'a1' })).not.toHaveProperty('objects')
    expect(
      await procedureStart(root, {
        procedure: 'procedures/audit_procedures_NN.md',
        run: 'a2',
        objects: { client: 'deals@rossi' },
      }),
    ).toMatchObject({ code: 'UNKNOWN_OBJECT' })
  })

  it('waits for a person when the document is theirs', async () => {
    ok(await start('h1'))
    ok(await record('h1', { action: 'complete', ...contract }))
    await put('signed.pdf', 'signed')
    ok(
      (await recordArtifact(root, {
        target: 'deals@acme&document',
        origin: 'received',
        file: 'signed.pdf',
      })) as unknown as Result,
    )
    const waiting = ok(await record('h1', { action: 'run' }))
    expect(current(waiting)).toBe('generate')
    expect((waiting['state'] as { status: string }).status).toBe('waiting')
    expect(field('document')).toBe('artifacts/deals/acme/document_V_1-0-0.pdf')
    expect(await procedurePending(root, {})).toMatchObject({
      waiting: [{ run: 'h1', step: 'generate', waitingOn: expect.stringContaining('console') }],
    })
  })

  it('reports a deadline that passed and lets the run go on', async () => {
    await toReview('h1')
    ok(await record('h1', { action: 'start' }))
    const model = read(runFile('h1'))
    const [, since] = /slug:: review\n[\s\S]*?claimed_at:: (\S+)/.exec(model)!
    await put(runFile('h1'), model.replace(since!, '2026-01-01T00:00:00.000Z'))
    expect(await procedurePending(root, { run: 'h1' })).toMatchObject({
      waiting: [{ step: 'review', due: '2026-01-15T00:00:00.000Z', overdue: true }],
    })
    ok(await record('h1', { action: 'complete', outcome: 'approve' }))
  })
})

describe('step results', SLOW, () => {
  it('keeps a private one with the run and reads it in the next step', async () => {
    ok(await procedureStart(root, { procedure: 'procedures/audit_procedures_NN.md', run: 'a1' }))
    ok(await record('a1', { action: 'run' }))
    expect(read('runs/a1/outputs/look/1/findings.md')).toBe('found')
    const done = ok(await record('a1', { action: 'run' }))
    expect(read('reports/plan.md')).toBe('plan for found')
    expect((done['state'] as { canComplete: boolean }).canComplete).toBe(true)
    expect(read(runFile('a1'))).toMatch(/result:: reports\/plan\.md\nresult_rev:: [0-9a-f]{64}/)
  })

  it('does not start a step whose input result is gone', async () => {
    ok(await procedureStart(root, { procedure: 'procedures/audit_procedures_NN.md', run: 'a1' }))
    ok(await record('a1', { action: 'run' }))
    rmSync(at('runs/a1/outputs/look/1/findings.md'))
    expect(await record('a1', { action: 'run' })).toMatchObject({ code: 'RESULT_NOT_READY' })
  })
})
