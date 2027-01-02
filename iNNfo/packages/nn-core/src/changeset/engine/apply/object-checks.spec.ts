import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  basisHash,
  CONSOLE_SECRET_FILE,
  computeConsoleChangesetSeal,
  deriveConsoleNonce,
  findObjectElement,
  loadChangeLog,
  objectNotices,
  parseChangeset,
  parseKnowledge,
  resolveBlueprintSchema,
} from '../../../index.js'
import { applyChange } from '../apply-change.js'
import { buildNodeDomainIndex } from '../domain-index.js'
import { domainObjectSource } from '../object-source.js'

const SPECS = join(import.meta.dirname!, '../../../../../../specs')
const SECRET = 'a'.repeat(64)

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
* [[Contract]]
  * [[Clause]]

# NN Concept Definition
## NN Concept Definition: Contract
type:: list
## NN Concept Definition: Clause
type:: list

# NN Field Definition
## NN Field Definition: state
concept:: Contract
type:: select
options:: [draft, revised, sent, signed]
transitions:: {"": ["draft"], "draft": ["revised"], "revised": ["sent", "draft"], "sent": ["signed"], "signed": []}
conditions:: {"revised": ["all Clause.text not empty"], "sent": ["document not empty and document not outdated"], "signed": ["document.origin = received"]}
## NN Field Definition: amount
concept:: Contract
type:: number
## NN Field Definition: phone
concept:: Contract
type:: string
## NN Field Definition: document
concept:: Contract
type:: file
## NN Field Definition: text
concept:: Clause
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
* [[Contract]]
  * [[Clause]]

# NN Contract
## NN Contract: Acme
slug:: acme
state:: draft
amount:: 1000
phone:: 555

### NN Clause: Term
slug:: term
text:: Two years
`

let root: string
let seq: number

const at = (path: string): string => join(root, ...path.split('/'))
async function put(path: string, text: string): Promise<void> {
  await mkdir(dirname(at(path)), { recursive: true })
  await writeFile(at(path), text, 'utf-8')
}

beforeEach(async () => {
  seq = 0
  root = await mkdtemp(join(tmpdir(), 'nn-objects-'))
  process.env.INNFO_CACHE_DIR = at('.cache')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  for (const name of ['iNNfo_V_0-12-0_NN.md', 'defiNNition_V_0-1-0_NN.md'])
    await put(`specs/${name}`, await readFile(join(SPECS, name), 'utf-8'))
  await put('specs/contracts_V_0-1-0_NN.md', BLUEPRINT)
  await put('kNNowledge/deals_NN.md', MODEL)
  await put(CONSOLE_SECRET_FILE, SECRET)
})

afterEach(async () => {
  delete process.env.INNFO_CACHE_DIR
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

/** Applies one changeset written by hand; `person` seals it as a console export. */
async function apply(changes: string[], opts: { person?: boolean } = {}) {
  seq += 1
  const body = changes
    .map((text, i) => `## NN Change: c-0${i + 1}\n${text}\nevidence:: decision\n`)
    .join('\n')
  const doc = (extra: string): string =>
    `---\nspec_version: "V_0-4-0"\nlevel: 3\nparent_spec:\n  name: changes\n  url: "https://example.invalid/changes/spec_NN.md"\nblueprint_version: "0.1.0"\nstatus: proposed\ntitle: "T"\n${extra}---\n\n# NN index\n\n* [[Change]]\n\n# NN Change\n\n${body}`
  let extra = ''
  if (opts.person) {
    const nonce = deriveConsoleNonce({ fallbackSeed: `objects-${seq}` })
    const seal = computeConsoleChangesetSeal({
      secret: SECRET,
      nonce,
      authorKind: 'human',
      origin: 'console',
      reviewer: 'Ana',
      changes: parseChangeset(doc('')).changes as unknown as Array<Record<string, unknown>>,
    })
    extra = `author_kind: human\norigin: console\nreviewer: Ana\nconsole_nonce: "${nonce}"\nconsole_seal: "${seal}"\n`
  }
  const path = `changes/deals_ana_2026010${seq}T100000Z_changes_NN.md`
  await put(path, doc(extra))
  const result = await applyChange(root, path)
  // The log orders changesets by their apply time, which has one-second resolution.
  if (result.success) {
    const text = await readFile(at(path), 'utf-8')
    await writeFile(at(path), text.replace(/^(applied_at: ).*$/m, `$1"2026-01-0${seq}T10:00:00Z"`))
  }
  return { ...result, path }
}

const set = (field: string, to: string, notes = ''): string =>
  `op:: update_field\ntarget:: deals@acme&${field}\nto:: ${to}${notes ? `\nnotes:: ${notes}` : ''}`

async function source() {
  return domainObjectSource(root, await buildNodeDomainIndex(root))
}

async function version(
  n: number,
  origin: string,
  units: string[] = [],
  extra: string[] = [],
  opts: { person?: boolean } = {},
) {
  const path = `artifacts/deals/acme/document_V_${n}-0-0.md`
  await put(path, `version ${n}`)
  const src = await source()
  const basis = Object.fromEntries(units.map((unit) => [unit, basisHash(src, unit)]))
  const facts = units.length > 0 ? `\nbasis:: ${JSON.stringify(basis)}` : ''
  return apply(
    [
      `op:: produce_artifact\ntarget:: ${path}\nversion_origin:: ${origin}${facts}`,
      set('document', path),
      ...extra,
    ],
    opts,
  )
}

async function notices() {
  const document = parseKnowledge(await readFile(at('kNNowledge/deals_NN.md'), 'utf-8'))
  const concept = resolveBlueprintSchema(BLUEPRINT).schema.concepts.find(
    (c) => c.name === 'Contract',
  )!
  const { element } = findObjectElement(document, 'acme')!
  return objectNotices(
    { source: await source(), log: loadChangeLog(root) },
    { model: 'deals', document, concept, element },
  )
}

const codes = (result: { errors?: Array<{ code?: string }> }) => result.errors?.map((e) => e.code)
const AMOUNT = 'deals@acme&amount'

describe('conditions on a state', () => {
  it('applies when every condition holds', async () => {
    expect((await apply([set('state', 'revised')])).errors ?? []).toEqual([])
  })

  it('reads the state the changeset produces, parts included', async () => {
    const result = await apply([
      'op:: update_field\ntarget:: deals@term&text\nto:: ""',
      set('state', 'revised'),
    ])
    expect(codes(result)).toEqual(['CONDITION_UNMET'])
  })

  it('refuses an agent whatever reason it gives, and names the condition', async () => {
    await apply([set('state', 'revised')])
    const result = await apply([set('state', 'sent', 'it is urgent')])
    expect(codes(result)).toEqual(['CONDITION_UNMET'])
    expect(result.errors![0]!.message).toContain('document not empty')
    expect(await readFile(at(result.path), 'utf-8')).toContain('status: proposed')
  })

  it('refuses set_fields on the same terms', async () => {
    await apply([set('state', 'revised')])
    const result = await apply([
      'op:: set_fields\ntarget:: deals@acme\nto:: {"state": "sent", "phone": "1"}',
    ])
    expect(codes(result)).toEqual(['CONDITION_UNMET'])
  })

  it('needs a reason from a person, and records it with what was unmet', async () => {
    await apply([set('state', 'revised')])
    expect(codes(await apply([set('state', 'sent')], { person: true }))).toEqual([
      'CONDITION_UNMET',
    ])
    const passed = await apply([set('state', 'sent', 'Client asked for it')], { person: true })
    expect(passed.errors ?? []).toEqual([])
    const change = loadChangeLog(root).origin('deals@acme&state')!
    expect(change.notes).toBe('Client asked for it')
    const recorded = parseChangeset(await readFile(at(passed.path), 'utf-8')).changes[0]!
    expect(recorded.unmet).toEqual(['document not empty'])
  })

  it('never lets a reason take an undeclared transition', async () => {
    const result = await apply([set('state', 'signed', 'because')], { person: true })
    expect(result.success).toBe(false)
    expect(JSON.stringify(result)).toContain('TRANSITION_NOT_ALLOWED')
  })
})

describe('versions of a file', () => {
  it('reports a document whose amount changed, and blocks sending it', async () => {
    await version(1, 'template', [AMOUNT])
    await apply([set('state', 'revised')])
    await apply([set('amount', '2000')])
    expect((await notices()).map((n) => n.code)).toEqual([
      'ARTIFACT_OUTDATED',
      'OBJECT_CHANGED_SINCE_STATE',
    ])
    expect(codes(await apply([set('state', 'sent')]))).toEqual(['CONDITION_UNMET'])
  })

  it('says nothing when a value it did not use changes, or returns to what it was', async () => {
    await version(1, 'template', [AMOUNT])
    await apply([set('phone', '777')])
    await apply([set('amount', '2000')])
    await apply([set('amount', '1000')])
    expect(await notices()).toEqual([])
  })

  it('reports an edit on disk nobody recorded', async () => {
    await version(1, 'template', [AMOUNT])
    await put('artifacts/deals/acme/document_V_1-0-0.md', 'edited by hand')
    expect((await notices()).map((n) => n.code)).toEqual(['ARTIFACT_CHANGED_ON_DISK'])
  })

  it('records the signed file and the state in one changeset, then goes quiet', async () => {
    await version(1, 'template', [AMOUNT])
    await apply([set('state', 'revised')])
    await apply([set('state', 'sent')])
    const signed = await version(2, 'received', [], [set('state', 'signed')])
    expect(signed.errors ?? []).toEqual([])
    expect(await notices()).toEqual([])
  })

  it('does not report an outdated document in a final state', async () => {
    await version(1, 'template', [AMOUNT])
    await apply([set('state', 'revised')])
    await apply([set('state', 'sent')])
    await apply([set('state', 'signed', 'signed on paper')], { person: true })
    await apply([set('amount', '5')])
    expect((await notices()).map((n) => n.code)).toEqual(['OBJECT_CHANGED_SINCE_STATE'])
  })

  it('lets only a person replace a received version', async () => {
    await version(1, 'received')
    expect(codes(await version(2, 'template', [AMOUNT]))).toEqual(['VERSION_NEEDS_PERSON'])
    expect((await version(3, 'template', [AMOUNT], [], { person: true })).errors ?? []).toEqual([])
  })

  it('follows a renamed slug of the element the version was made from', async () => {
    await version(1, 'template', ['deals@term&text'])
    const renamed = await apply([
      'op:: rename_element\ntarget:: deals@term\nto:: Duration\nslug:: duration',
    ])
    expect(renamed.errors ?? []).toEqual([])
    expect(await notices()).toEqual([])
  })
})

describe('changed since the state', () => {
  it('says nothing about a draft', async () => {
    await apply([set('amount', '2')])
    await apply([set('amount', '3')])
    expect(await notices()).toEqual([])
    expect((await apply([set('state', 'revised')])).errors ?? []).toEqual([])
  })

  it('reports a changed part, and only a person moves on', async () => {
    await version(1, 'template', [AMOUNT])
    await apply([set('state', 'revised')])
    await apply(['op:: update_field\ntarget:: deals@term&text\nto:: Three years'])
    expect(await notices()).toMatchObject([
      { code: 'OBJECT_CHANGED_SINCE_STATE', changed: ['deals@term&text'] },
    ])
    expect(codes(await apply([set('state', 'sent')]))).toEqual(['STATE_CHANGE_PENDING_NOTICE'])
    const passed = await apply([set('state', 'sent', 'Reviewed again')], { person: true })
    expect(passed.errors ?? []).toEqual([])
    expect(await notices()).toEqual([])
  })

  it('reports a part added or removed since', async () => {
    await apply([set('state', 'revised')])
    await apply([
      'op:: add_element\ntarget:: deals@acme/Clause\nconcept:: Clause\nname:: Price\nslug:: price\nto:: {"text": "Fixed"}',
    ])
    expect((await notices()).map((n) => n.code)).toEqual(['OBJECT_CHANGED_SINCE_STATE'])
    await apply(['op:: remove_element\ntarget:: deals@price'])
    expect((await notices())[0]!.changed).toContain('deals@price')
  })
})

describe('collections', () => {
  it('a member added later outdates the version that listed the members', async () => {
    const src = await source()
    const unit = 'Clause?text=Two%20years'
    expect(basisHash(src, unit)).toBeDefined()
    await version(1, 'template', [unit])
    await apply([
      'op:: add_element\ntarget:: deals@acme/Clause\nconcept:: Clause\nname:: Again\nslug:: again\nto:: {"text": "Two years"}',
    ])
    expect((await notices()).map((n) => n.code)).toEqual(['ARTIFACT_OUTDATED'])
  })
})
