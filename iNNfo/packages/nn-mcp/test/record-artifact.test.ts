import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { loadChangeLog, versionRecordOf } from '@cognnitive/nn-core'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { writeProposedChangeset } from '@cognnitive/nn-core/engine/propose-changeset'
import { recordArtifact, type RecordArtifactResult } from '../src/tools/record-artifact.js'
import { checkWorkspace } from '../src/tools/check-workspace.js'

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
* [[Clause]]
* [[Template]]
  * [[Collection]]

# NN Concept Definition
## NN Concept Definition: Client
type:: list
## NN Concept Definition: Contract
type:: list
## NN Concept Definition: Clause
type:: list
## NN Concept Definition: Template
type:: list
## NN Concept Definition: Collection
type:: list

# NN Field Definition
## NN Field Definition: address
concept:: Client
type:: string
## NN Field Definition: phone
concept:: Client
type:: string
## NN Field Definition: client
concept:: Contract
type:: reference
target_concepts:: [Client]
## NN Field Definition: amount
concept:: Contract
type:: number
## NN Field Definition: secret
concept:: Contract
type:: string
## NN Field Definition: code
concept:: Contract
type:: string
## NN Field Definition: document
concept:: Contract
type:: file
## NN Field Definition: contract
concept:: Clause
type:: string
## NN Field Definition: text
concept:: Clause
type:: string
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
* [[Clause]]
* [[Template]]

# NN Client
## NN Client: Rossi
slug:: rossi
address:: Via Roma 1
phone:: 555

# NN Contract
## NN Contract: Acme
slug:: acme
client:: deals@rossi
amount:: 1000
code:: C1
secret:: not in the document

# NN Clause
## NN Clause: Term
slug:: term
contract:: C1
text:: Two years

# NN Template
## NN Template: Sheet
slug:: sheet
file:: templates/contract.md
target_concept:: Contract
template_version:: V_1-0-0

### NN Collection: clauses
slug:: clauses
concept:: Clause
match:: ["contract = code"]
`

let root: string
const at = (path: string): string => join(root, ...path.split('/'))
async function put(path: string, text: string): Promise<void> {
  await mkdir(dirname(at(path)), { recursive: true })
  await writeFile(at(path), text, 'utf-8')
}
const read = (path: string): Promise<string> => readFile(at(path), 'utf-8')

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'nn-record-'))
  process.env.INNFO_CACHE_DIR = at('.cache')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  for (const name of ['iNNfo_V_0-12-0_NN.md', 'defiNNition_V_0-1-0_NN.md'])
    await put(`specs/${name}`, await readFile(join(SPECS, name), 'utf-8'))
  await put('specs/contracts_V_0-1-0_NN.md', BLUEPRINT)
  await put('kNNowledge/deals_NN.md', MODEL)
  await put(
    'templates/contract.md',
    '{{client.address}} pays {{amount}}{{#clauses}} - {{text}}{{/clauses}}\n',
  )
})

afterEach(async () => {
  delete process.env.INNFO_CACHE_DIR
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

const TARGET = 'deals@acme&document'

async function record(args: Record<string, unknown>): Promise<RecordArtifactResult> {
  const result = await recordArtifact(root, { target: TARGET, ...args })
  if (!result.ok) throw new Error(JSON.stringify(result))
  return result
}

async function update(target: string, to: string): Promise<void> {
  const { path } = await writeProposedChangeset(root, {
    changes: [{ id: 'c-01', op: 'update_field', target, to, evidence: 'decision' }],
  })
  const applied = await applyChange(root, path)
  expect(applied.errors ?? []).toEqual([])
}

async function notices(): Promise<Array<{ code: string; message: string }>> {
  const report = await checkWorkspace(root, { offline: true })
  return report.provenance.diagnostics.filter((d) => /^(ARTIFACT|OBJECT)_/.test(d.code))
}

describe('record_artifact', () => {
  it('renders the first version, moves the field and lists only what it read', async () => {
    const first = await record({ template: 'deals@sheet' })
    expect(first).toMatchObject({
      origin: 'template',
      version: 'V_1-0-0',
      path: 'artifacts/deals/acme/document_V_1-0-0.md',
      current: true,
    })
    expect(await read(first.path)).toBe('Via Roma 1 pays 1000 - Two years\n')
    expect(await read('kNNowledge/deals_NN.md')).toContain(first.path)
    const units = Object.keys(first.basis!)
    expect(units).toEqual(
      expect.arrayContaining([
        'templates/contract.md',
        'deals@acme&client',
        'deals@rossi&address',
        'deals@acme&amount',
        'deals@term&text',
        'Clause?contract=C1',
      ]),
    )
    expect(units.join()).not.toMatch(/secret|phone/)
    expect(versionRecordOf(loadChangeLog(root), first.path)?.basis).toEqual(first.basis)
    expect(await notices()).toEqual([])
  })

  it('check_domain reports it outdated only when a value it used changes', async () => {
    const first = await record({ template: 'deals@sheet' })
    await update('deals@rossi&phone', '999')
    expect(await notices()).toEqual([])
    await update('deals@rossi&address', 'Via Nuova 2')
    const found = await notices()
    expect(found.map((d) => d.code)).toEqual(['ARTIFACT_OUTDATED'])
    expect(found[0]!.message).toContain('deals@rossi&address')
    expect(await read(first.path)).toContain('Via Roma 1')

    const second = await record({ template: 'deals@sheet' })
    expect(second.version).toBe('V_1-1-0')
    expect(await read(first.path)).toContain('Via Roma 1')
    expect(await notices()).toEqual([])
  })

  it('a changed template outdates the document', async () => {
    await record({ template: 'deals@sheet' })
    await put('templates/contract.md', 'new {{amount}}\n')
    expect((await notices()).map((d) => d.code)).toEqual(['ARTIFACT_OUTDATED'])
  })

  it('an edit in place keeps the basis, and still goes out of date', async () => {
    const first = await record({ template: 'deals@sheet' })
    await put(first.path, 'edited by hand\n')
    expect((await notices()).map((d) => d.code)).toEqual(['ARTIFACT_CHANGED_ON_DISK'])
    const edited = await record({ origin: 'edited' })
    expect(edited.basis).toEqual(first.basis)
    expect(await notices()).toEqual([])
    await update('deals@acme&amount', '2000')
    expect((await notices()).map((d) => d.code)).toEqual(['ARTIFACT_OUTDATED'])
  })

  it('leaves a received version current until a person moves the field', async () => {
    await put('inbox/signed.pdf', '%PDF signed')
    const signed = await record({ origin: 'received', file: 'inbox/signed.pdf' })
    expect(signed).toMatchObject({ path: 'artifacts/deals/acme/document_V_1-0-0.pdf' })
    expect(signed.basis).toBeUndefined()
    const again = await record({ template: 'deals@sheet' })
    expect(again).toMatchObject({ current: false, version: 'V_1-1-0' })
    expect(again.next).toContain('person')
    expect(await read('kNNowledge/deals_NN.md')).toContain(signed.path)
    expect((await record({ template: 'deals@sheet' })).version).toBe('V_1-2-0')
  })

  it('an authored version names what it was written from', async () => {
    await put('drafts/letter.md', 'hello')
    const args = { target: TARGET, origin: 'authored', file: 'drafts/letter.md' }
    expect(await recordArtifact(root, args)).toMatchObject({ ok: false, code: 'BASIS_REQUIRED' })
    expect(await recordArtifact(root, { ...args, basis: ['deals@nobody&x'] })).toMatchObject({
      ok: false,
      code: 'BASIS_NOT_FOUND',
    })
    await record({ ...args, basis: ['deals@acme&amount'] })
    await update('deals@acme&amount', '3')
    expect((await notices()).map((d) => d.code)).toEqual(['ARTIFACT_OUTDATED'])
  })

  it('renders the template the field declares, and says when it declares none', async () => {
    expect(await recordArtifact(root, { target: TARGET, origin: 'template' })).toMatchObject({
      ok: false,
      code: 'TEMPLATE_REQUIRED',
    })
    await put(
      'specs/contracts_V_0-1-0_NN.md',
      BLUEPRINT.replace('type:: file\n', 'type:: file\ntemplate:: deals@sheet\n'),
    )
    const first = await record({ origin: 'template', run: 'hire-1@generate' })
    expect(await read(first.path)).toContain('Via Roma 1 pays 1000')
    expect(versionRecordOf(loadChangeLog(root), first.path)?.run).toBe('hire-1@generate')
  })

  it('refuses a file outside the domaiNN and a field that holds no file', async () => {
    expect(
      await recordArtifact(root, { target: TARGET, origin: 'received', file: '../x.pdf' }),
    ).toMatchObject({ ok: false, code: 'FILE_OUTSIDE_DOMAIN' })
    expect(
      await recordArtifact(root, { target: 'deals@acme&amount', template: 'deals@sheet' }),
    ).toMatchObject({ ok: false, code: 'NOT_A_FILE_FIELD' })
  })

  it('leaves no file and no changeset when the change does not apply', async () => {
    const closed = (await read('kNNowledge/deals_NN.md')).replace(
      'knowledge_version: "V_0-1-0"',
      'knowledge_version: "V_0-1-0"\nclosed: true',
    )
    await put('kNNowledge/deals_NN.md', closed)
    const result = await recordArtifact(root, { target: TARGET, template: 'deals@sheet' })
    expect(result).toMatchObject({ ok: false, code: 'APPLY_FAILED' })
    expect(await readdir(at('artifacts/deals/acme')).catch(() => [])).toEqual([])
    expect((await readdir(at('changes')).catch(() => [])).filter((f) => f.endsWith('.md'))).toEqual(
      [],
    )
  })
})
