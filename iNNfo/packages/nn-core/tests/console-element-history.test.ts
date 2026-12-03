import { describe, it, expect, afterEach } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  buildConsolePayload,
  attachChangesetHistory,
  loadChangesetRecords,
  parseChangesetTarget,
  CONSOLE_HISTORY_LIMIT,
} from '../src/index.js'

const MODEL = `---
title: "TestLab Coverage Model"
knowledge_version: "V_0-1-0"
parent_spec:
  name: "TestLab_V_0-1-0"
  url: "specs/TestLab_NN.md"
---

# NN Concept 1
## NN Concept 1: Element 1A
slug:: element-1a
summary:: Intake baseline.

# NN Concept 2
## NN Concept 2: Element 2A
slug:: element-2a
summary:: Other.
`

const CHANGESET = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/changes/spec_NN.md"
blueprint_version: "0.1.0"
status: applied
title: "TestLab Domain"
author: "lucas"
applied_at: "2026-10-10T17:20:19.500Z"
---

# NN index

* [[Change]]

# NN Change

## NN Change: fb-001
op:: comment
target:: TestLab Domain@concept-1-element-1a&__description
notes:: "Es para probar"

## NN Change: fb-002
op:: update_field
target:: TestLab Domain@Element 2A&summary
from:: "Other."
to:: "Changed."
`

describe('console element history (changeset lineage)', () => {
  const temps: string[] = []
  afterEach(async () => {
    for (const d of temps) await rm(d, { recursive: true, force: true })
    temps.length = 0
  })

  it('parseChangesetTarget splits the model, element and field parts', () => {
    expect(parseChangesetTarget('M@element-1a&field')).toEqual({
      modelPart: 'M',
      elementPart: 'element-1a',
    })
    expect(parseChangesetTarget('M@element-1a')).toEqual({
      modelPart: 'M',
      elementPart: 'element-1a',
    })
    expect(parseChangesetTarget('no-at-sign')).toEqual({ modelPart: '', elementPart: '' })
  })

  it('attachChangesetHistory matches by element id and name, strips quotes, ignores non-matches', () => {
    const elements: any[] = [
      { id: 'concept-1-element-1a', name: 'Element 1A' },
      { id: 'concept-2-element-2a', name: 'Element 2A' },
      { id: 'concept-9-element-9a', name: 'Element 9A' },
    ]
    const changesets = [
      {
        path: 'changes/dom_lucas_1_changes_NN.md',
        status: 'applied',
        author: 'lucas',
        appliedAt: '2026-10-10T17:20:19.500Z',
        changes: [
          {
            id: 'c-01',
            op: 'comment',
            target: 'Domain@concept-1-element-1a&__description',
            notes: '"A comment"',
          },
          {
            id: 'c-02',
            op: 'update_field',
            target: 'Domain@Element 2A&summary',
            notes: 'no quotes',
          },
          { id: 'c-03', op: 'update_field', target: 'Domain@ghost&summary' },
        ],
      },
    ]
    attachChangesetHistory(elements, changesets as any)
    expect(elements[0].history).toEqual([
      {
        id: 'c-01',
        op: 'comment',
        target: 'Domain@concept-1-element-1a&__description',
        author: 'lucas',
        timestamp: '2026-10-10T17:20:19.500Z',
        notes: 'A comment',
        status: 'applied',
      },
    ])
    expect(elements[1].history?.[0]).toMatchObject({ id: 'c-02', notes: 'no quotes' })
    expect(elements[2].history).toBeUndefined()
  })

  it('buildConsolePayload embeds history from changesets without touching the schema slot', () => {
    const payload = buildConsolePayload({
      content: MODEL,
      path: 'kNNowledge/TestLab_NN.md',
      changesets: [
        {
          path: 'changes/dom_lucas_1_changes_NN.md',
          status: 'applied',
          author: 'lucas',
          appliedAt: 'T',
          changes: [
            {
              id: 'fb-001',
              op: 'comment',
              target: 'Domain@element-1a&__description',
              notes: 'nota',
            },
          ],
        },
      ],
    })
    const el = payload.model.elements.find((e) => e.name === 'Element 1A')!
    expect(el.history).toEqual([
      {
        id: 'fb-001',
        op: 'comment',
        target: 'Domain@element-1a&__description',
        author: 'lucas',
        timestamp: 'T',
        notes: 'nota',
        status: 'applied',
      },
    ])
    expect(JSON.stringify(payload.schema)).not.toContain('fb-001')
  })

  it('loadChangesetRecords reads changes/*_changes_NN.md and ignores other files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nn-hist-'))
    temps.push(dir)
    await mkdir(join(dir, 'changes'), { recursive: true })
    await writeFile(join(dir, 'changes', 'dom_lucas_1_changes_NN.md'), CHANGESET, 'utf-8')
    await writeFile(join(dir, 'changes', 'notes.md'), 'ignored', 'utf-8')
    const records = await loadChangesetRecords(dir)
    expect(records.length).toBe(1)
    expect(records[0].author).toBe('lucas')
    expect(records[0].appliedAt).toBe('2026-10-10T17:20:19.500Z')
    expect(records[0].changes.length).toBe(2)
    expect(records[0].changes[0]).toMatchObject({
      id: 'fb-001',
      op: 'comment',
      target: 'TestLab Domain@concept-1-element-1a&__description',
    })
  })

  it('loadChangesetRecords copies from, to, name, concept, fields and resolution for the Changes tab', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nn-hist-'))
    temps.push(dir)
    await mkdir(join(dir, 'changes'), { recursive: true })
    const cs = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://example.test/changes/spec_NN.md"
blueprint_version: "0.1.0"
status: partially_applied
title: "Mixed"
author: "lucas"
applied_at: "2026-10-10T17:20:19.500Z"
resolution: "One change could not be applied"
---

# NN Change

## NN Change: c-01
op:: update_field
target:: M@e&owner
from:: "Ana"
to:: "Bea"

## NN Change: c-02
op:: update_field
target:: M@e&owner
from:: "Bea"
to:: "Carla"
status:: conflict
resolution:: PRECONDITION_FAILED: from mismatch

## NN Change: c-03
op:: add_element
target:: M@Work
concept:: Work
name:: Mission
fields:: {"owner":"ana"}
`
    await writeFile(join(dir, 'changes', 'dom_lucas_1_changes_NN.md'), cs, 'utf-8')
    const records = await loadChangesetRecords(dir)
    expect(records[0].resolution).toBe('One change could not be applied')
    expect(records[0].changes[0]).toMatchObject({ id: 'c-01', from: 'Ana', to: 'Bea' })
    expect(records[0].changes[1].resolution).toContain('PRECONDITION_FAILED')
    expect(records[0].changes[2]).toMatchObject({
      id: 'c-03',
      name: 'Mission',
      concept: 'Work',
      fields: { owner: 'ana' },
    })
  })

  it('loadChangesetRecords returns [] when changes/ is absent', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nn-hist-'))
    temps.push(dir)
    expect(await loadChangesetRecords(dir)).toEqual([])
  })

  it('lists every status in the element history and attaches no per-field provenance map', () => {
    const payload = buildConsolePayload({
      content: MODEL,
      path: 'kNNowledge/TestLab_NN.md',
      changesets: [
        {
          path: 'changes/dom_lucas_20261010T120000Z_changes_NN.md',
          status: 'partially_applied',
          author: 'lucas',
          appliedAt: 'T',
          changes: [
            {
              id: 'c-01',
              op: 'update_field',
              target: 'TestLab@element-1a&summary',
              to: 'One',
              evidence: 'sources/a.md',
              status: 'applied',
            },
            {
              id: 'c-02',
              op: 'update_field',
              target: 'TestLab@element-1a&summary',
              to: 'Two',
              status: 'conflict',
            },
            {
              id: 'c-03',
              op: 'update_field',
              target: 'TestLab@element-1a&summary',
              to: 'Three',
              evidence: 'sources/c.md',
              status: 'applied',
            },
          ],
        } as any,
      ],
    })
    const el = payload.model.elements.find((e) => e.name === 'Element 1A')!
    expect(el.history?.map((h) => h.id)).toEqual(['c-01', 'c-02', 'c-03'])
    expect(el.history?.map((h) => h.status)).toEqual(['applied', 'conflict', 'applied'])
    // The applied-only per-field map (`element.provenance`) had no reader in the
    // console: it is gone from the payload instead of paying deriveValueHistory
    // on every export (console-unread-provenance-payload).
    expect(Object.prototype.hasOwnProperty.call(el, 'provenance')).toBe(false)
    expect(JSON.stringify(payload.model)).not.toContain('"provenance"')
  })

  it('caps each element at the last 12 hops and records the total it dropped', () => {
    const elements: any[] = [{ id: 'el-1', name: 'Element 1A', slug: 'el-1a' }]
    const changes = Array.from({ length: 30 }, (_, i) => {
      const n = i + 1
      return {
        id: `c-${String(n).padStart(2, '0')}`,
        op: 'update_field',
        target: 'M@el-1a&owner',
        applied_at: `2026-10-${String(n).padStart(2, '0')}T10:00:00Z`,
      }
    })
    attachChangesetHistory(elements, [
      { path: 'changes/dom_lucas_1_changes_NN.md', status: 'applied', changes } as any,
    ])
    const el = elements[0]
    // The cap is the newest hops, not the first ones: a lineage that kept the oldest twelve
    // would hide the changes a reader is actually asking about.
    expect(el.history).toHaveLength(CONSOLE_HISTORY_LIMIT)
    expect(CONSOLE_HISTORY_LIMIT).toBe(12)
    expect(el.history.map((h: any) => h.id)).toEqual(
      Array.from({ length: 12 }, (_, i) => `c-${String(19 + i).padStart(2, '0')}`),
    )
    // `historyTotal` is what lets the modal say "Showing the last 12 of 30" instead of
    // presenting twelve as though it were all of them.
    expect(el.historyTotal).toBe(30)
  })

  it('leaves an element under the cap exactly as it was, with no total', () => {
    const elements: any[] = [{ id: 'el-1', name: 'Element 1A', slug: 'el-1a' }]
    const changes = Array.from({ length: 12 }, (_, i) => ({
      id: `c-${String(i + 1).padStart(2, '0')}`,
      op: 'update_field',
      target: 'M@el-1a&owner',
      applied_at: `2026-10-${String(i + 1).padStart(2, '0')}T10:00:00Z`,
    }))
    attachChangesetHistory(elements, [
      { path: 'changes/dom_lucas_1_changes_NN.md', status: 'applied', changes } as any,
    ])
    const el = elements[0]
    expect(el.history).toHaveLength(12)
    // Exactly at the cap is not a truncation, so the notice must not fire.
    expect(el.historyTotal).toBeUndefined()
  })

  it('matches the element part exactly, so a-b and ab never collide', () => {
    const elements: any[] = [
      { id: 'a-b', name: 'A B' },
      { id: 'ab', name: 'AB' },
    ]
    attachChangesetHistory(elements, [
      {
        path: 'changes/dom_lucas_1_changes_NN.md',
        status: 'applied',
        changes: [
          { id: 'c-01', op: 'update_field', target: 'M@a-b&owner', to: 'Ana' },
          { id: 'c-02', op: 'update_field', target: 'M@ab&owner', to: 'Bea' },
        ],
      } as any,
    ])
    expect(elements[0].history).toHaveLength(1)
    expect(elements[0].history?.[0].id).toBe('c-01')
    expect(elements[1].history).toHaveLength(1)
    expect(elements[1].history?.[0].id).toBe('c-02')
  })

  it('does not bleed element history across different models with same element slug', () => {
    const docAcme = `---
title: "Entregable Acme"
knowledge_version: "V_1-0-0"
---

# NN Deliverable
## NN Deliverable: Plantilla
slug:: plantilla
`
    const docGlobex = `---
title: "Entregable Globex"
knowledge_version: "V_1-0-0"
---

# NN Deliverable
## NN Deliverable: Plantilla
slug:: plantilla
`
    const changesets = [
      {
        path: 'changes/dom_run1_changes_NN.md',
        status: 'applied',
        author: 'runner',
        changes: [
          {
            id: 'c-acme-01',
            op: 'comment',
            target: 'entregable-acme@plantilla&status',
            notes: 'Acme note',
          },
        ],
      },
      {
        path: 'changes/dom_run2_changes_NN.md',
        status: 'applied',
        author: 'runner',
        changes: [
          {
            id: 'c-globex-01',
            op: 'comment',
            target: 'entregable-globex@plantilla&status',
            notes: 'Globex note',
          },
        ],
      },
    ] as any

    const payloadAcme = buildConsolePayload({
      content: docAcme,
      modelId: 'entregable-acme',
      path: 'executions/run-1/outputs/entregable-acme_NN.md',
      changesets,
    })

    const payloadGlobex = buildConsolePayload({
      content: docGlobex,
      modelId: 'entregable-globex',
      path: 'executions/run-2/outputs/entregable-globex_NN.md',
      changesets,
    })

    const elAcme = payloadAcme.model.elements.find((e) => e.slug === 'plantilla')!
    const elGlobex = payloadGlobex.model.elements.find((e) => e.slug === 'plantilla')!

    expect(elAcme.history?.map((h) => h.id)).toEqual(['c-acme-01'])
    expect(elGlobex.history?.map((h) => h.id)).toEqual(['c-globex-01'])
  })

  it('loadChangesetRecords orders applied changesets and verdicts by applied_at rather than filename (U2-2)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nn-history-order-'))
    const csDir = join(dir, 'changes')
    mkdirSync(csDir, { recursive: true })
    // Filename a_... sorts before z_..., but z_... was applied earlier than a_...
    writeFileSync(
      join(csDir, 'dom_reviewer_20261202T190000Z_changes_NN.md'),
      `---
spec_version: "V_0-5-0"
level: 3
parent_spec:
  name: changes
  url: "https://example.invalid/changes/spec_NN.md"
blueprint_version: "V_0-17-0"
status: applied
applied_at: "2026-12-02T20:00:00.000Z"
author_kind: human
origin: console
reviewer: "Lucas"
---

# NN Change

## NN Change: c-01
op:: review_gate
target:: ep-01
gate:: script
verdict:: approved
reviewed_hash:: ${'a'.repeat(64)}
`,
    )
    writeFileSync(
      join(csDir, 'dom_reviewer_20261202T193000Z_changes_NN.md'),
      `---
spec_version: "V_0-5-0"
level: 3
parent_spec:
  name: changes
  url: "https://example.invalid/changes/spec_NN.md"
blueprint_version: "V_0-17-0"
status: applied
applied_at: "2026-12-02T19:40:00.000Z"
author_kind: human
origin: console
reviewer: "Lucas"
---

# NN Change

## NN Change: c-01
op:: review_gate
target:: ep-01
gate:: script
verdict:: needs-change
reviewed_hash:: ${'b'.repeat(64)}
`,
    )
    const records = await loadChangesetRecords(dir)
    rmSync(dir, { recursive: true, force: true })
    expect(records.map((r) => r.changes[0].verdict ?? r.path)).toEqual([
      'changes/dom_reviewer_20261202T193000Z_changes_NN.md',
      'changes/dom_reviewer_20261202T190000Z_changes_NN.md',
    ])
    expect(records.map((r) => r.appliedAt)).toEqual([
      '2026-12-02T19:40:00.000Z',
      '2026-12-02T20:00:00.000Z',
    ])
  })
})
