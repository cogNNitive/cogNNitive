import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initDomain } from '../src/tools/init-domain.js'
import { applyChange } from '../src/tools/apply-change.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { procedureState } from '../src/tools/procedure-state.js'
import { renderTemplate } from '../src/tools/render-template.js'
import { publishRender } from '../src/tools/publish-render.js'
import { installCoreBlueprints, carryMetaSpecs } from './helpers/core-blueprints'

/**
 * The whole path the design fixes (D8, M14): the generic procedure instantiates an existing
 * element, renders it through `render_template`, a person reviews it, the run closes, and
 * `publish_render` publishes the reviewed file with its lineage.
 *
 * The procedure is the one the Procedures bluepriNNt ships, read from the repository, so this
 * test fails when the shipped document stops matching the tool.
 */
const SHIPPED = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'specs',
  'bluepriNNts',
  'procedures',
  'procedures',
  'generate_document_from_template_procedures_NN.md',
)

const GENERATED = (() => {
  const body = readFileSyncSafe(SHIPPED)
  return body
})()

function readFileSyncSafe(path: string): string {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return String(require('node:fs').readFileSync(path, 'utf-8'))
}

const PROCEDURE = readFileSyncSafe(SHIPPED)

const CATALOG = `---
level: 3
parent_spec:
  name: "fixtures_V_0-1-0"
  url: "specs/bluepriNNts/fixtures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Catalog"
---

# NN index

* [[Template]]

# NN Template

## NN Template: Sheet
slug:: sheet
file:: templates/sheet_V_1-0-0.md
target_concept:: Row
template_version:: V_1-0-0
`

const ROW = `---
level: 3
parent_spec:
  name: "fixtures_V_0-1-0"
  url: "specs/bluepriNNts/fixtures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Row A"
---

# NN index

* [[Row]]

# NN Row

## NN Row: A
slug:: row-a
label:: rowA
period:: 2026-Q1
`

/** The templates bluepriNNt, which declares the `Row` concept the fixture renders. */
const ROW_SCHEMA = `---
spec_version: "V_0-5-0"
level: 2
parent_spec:
  name: "iNNfo_V_0-9-0"
  url: "https://example.invalid/iNNfo_V_0-9-0_NN.md"
blueprint_version: "V_0-1-0"
title: "Fixtures"
nature:
  structure: members
  ownership: authored
  role: knowledge
---

# NN index

* [[Row]]
* [[Template]]

# NN Concept Definition

## NN Concept Definition: Row
type:: list

## NN Concept Definition: Template
type:: list

# NN Field Definition

## NN Field Definition: label
concept:: Row
type:: string

## NN Field Definition: period
concept:: Row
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

const SEED_CHANGES = [
  '---',
  'spec_version: "V_0-4-0"',
  'level: 3',
  'parent_spec:',
  '  name: changes',
  '  url: "https://example.invalid/changes/spec_NN.md"',
  'blueprint_version: "0.1.0"',
  'status: proposed',
  'title: "Seed the row"',
  '---',
  '',
  '# NN Change',
  '',
  '## NN Change: c-01',
  'op:: add_element',
  'target:: row-a_shelf',
  'concept:: Row',
  'name:: A',
  'slug:: row-a',
  'to:: {"label": "rowA", "period": "2026-Q1"}',
  'evidence:: decision',
  '',
].join('\n')

type Result = { ok: boolean; code?: string; [key: string]: unknown }

const ok = <T extends Result>(r: T): T => {
  if (!r.ok) throw new Error(JSON.stringify(r))
  return r
}

describe('the generic procedure, end to end', () => {
  let scratch: string
  let domain: string

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-generate-from-template-'))
    domain = join(scratch, 'shelf_NN')
    vi.stubEnv('INNFO_GLOBAL_DIR', join(scratch, 'global'))
    vi.stubEnv('INNFO_SKILLS_DIR', join(scratch, 'skills'))
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled'))
    await installCoreBlueprints(join(scratch, 'global'))
    expect((await initDomain(domain, 'Shelf')).success).toBe(true)
    await mkdir(join(domain, 'procedures'), { recursive: true })
    await writeFile(
      join(domain, 'procedures', 'generate_document_from_template_procedures_NN.md'),
      PROCEDURE,
    )
    await mkdir(join(domain, 'templates'), { recursive: true })
    await writeFile(
      join(domain, 'templates', 'sheet_V_1-0-0.md'),
      '# {{label}}\n\nperiod {{period}}\n',
    )
    await writeFile(join(domain, 'kNNowledge', 'catalog_shelf_NN.md'), CATALOG)
    await writeFile(join(domain, 'kNNowledge', 'row-a_shelf_NN.md'), ROW)
    await mkdir(join(domain, 'specs', 'bluepriNNts', 'fixtures'), { recursive: true })
    await writeFile(join(domain, 'specs', 'bluepriNNts', 'fixtures', 'spec_NN.md'), ROW_SCHEMA)
    carryMetaSpecs(domain, join(domain, 'specs', 'bluepriNNts', 'fixtures', 'spec_NN.md'))
  })

  /** The changeset that writes the row, so its origin change pins the instance artifact. */
  async function seedChangeset(root: string): Promise<string> {
    const relative = `changes/seed_${Date.now()}_changes_NN.md`
    const target = join(root, ...relative.split('/'))
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fsm = require('node:fs') as typeof import('node:fs')
    fsm.mkdirSync(join(root, 'changes'), { recursive: true })
    fsm.writeFileSync(target, SEED_CHANGES, 'utf-8')
    return relative
  }

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await rm(scratch, { recursive: true, force: true })
  })

  it('renders an existing element, closes on the review and publishes with lineage', async () => {
    const relative = await seedChangeset(domain)
    const seeded = await applyChange(domain, relative)
    if (!seeded.success || (seeded.errors?.length ?? 0) > 0)
      throw new Error('SEED ' + JSON.stringify(seeded.errors ?? []) + ' ' + relative)

    const started = ok(
      await procedureStart(domain, {
        procedure: 'generate-document-from-template',
        run: 'doc-1',
        params: { template: 'catalog_shelf@sheet', instance: 'row-a_shelf@row-a' },
        actor: 'agent',
      }),
    )
    expect(started.state.status).toBe('open')
    expect(Object.keys(started.state.artifacts).sort()).toEqual([
      'instance-element',
      'rendered-document',
    ])
    expect(started.state.inputs['template']).toMatchObject({ value: 'catalog_shelf@sheet' })

    ok(
      await procedureRecord(domain, {
        run: 'doc-1',
        action: 'complete',
        step: 'instantiate',
        actor: 'agent',
        artifacts: [{ fact: 'validated', field: 'instance-element', value: 'row-a_shelf@row-a' }],
      }),
    )
    ok(
      await procedureRecord(domain, {
        run: 'doc-1',
        action: 'complete',
        step: 'capture',
        actor: 'human',
        artifacts: [{ fact: 'validated', field: 'instance-element', value: 'row-a_shelf@row-a' }],
      }),
    )
    const rendered = ok(await renderTemplate(domain, { run: 'doc-1', step: 'render' }))
    expect(rendered.path.startsWith('executions/doc-1/outputs/')).toBe(true)

    ok(
      await procedureRecord(domain, {
        run: 'doc-1',
        action: 'complete',
        step: 'review',
        actor: 'human',
        value: 'approve',
        finish: true,
      }),
    )
    const state = await procedureState(domain, { run: 'doc-1' })
    expect((state as { state?: { status?: string } }).state?.status).toBe('completed')

    const published = ok(await publishRender(domain, { run: 'doc-1' }))
    const text = await readFile(join(domain, ...published.published.split('/')), 'utf-8')
    expect(text).toBe('# rowA\n\nperiod 2026-Q1\n')
  })

  it('reopens instantiate when a changeset updates the template element after it ran', async () => {
    const seedRow = await seedChangeset(domain)
    expect((await applyChange(domain, seedRow)).success).toBe(true)
    const { writeFileSync } = await import('node:fs')
    // Start from an empty catalog model so the seed changeset creates the Template element cleanly.
    await writeFile(
      join(domain, 'kNNowledge', 'catalog_shelf_NN.md'),
      `---
level: 3
parent_spec:
  name: "fixtures_V_0-1-0"
  url: "specs/bluepriNNts/fixtures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Catalog"
---

# NN index

* [[Template]]
`,
    )
    const tplSeed = 'changes/seed_tpl_changes_NN.md'
    writeFileSync(
      join(domain, tplSeed),
      [
        '---',
        'spec_version: "V_0-4-0"',
        'level: 3',
        'parent_spec:',
        '  name: changes',
        '  url: "https://example.invalid/changes/spec_NN.md"',
        'blueprint_version: "0.1.0"',
        'status: proposed',
        'title: "Seed template"',
        '---',
        '',
        '# NN Change',
        '',
        '## NN Change: c-01',
        'op:: add_element',
        'target:: catalog_shelf',
        'concept:: Template',
        'name:: Sheet',
        'slug:: sheet',
        'to:: {"file": "templates/sheet_V_1-0-0.md", "target_concept": "Row", "template_version": "V_1-0-0"}',
        'evidence:: decision',
        '',
      ].join('\n'),
      'utf-8',
    )
    expect((await applyChange(domain, tplSeed)).success).toBe(true)

    const started = ok(
      await procedureStart(domain, {
        procedure: 'generate-document-from-template',
        run: 'doc-2',
        params: { template: 'catalog_shelf@sheet', instance: 'row-a_shelf@row-a' },
        actor: 'agent',
      }),
    )
    expect(started.state.inputs['template']?.rev).toBeTruthy()

    ok(
      await procedureRecord(domain, {
        run: 'doc-2',
        action: 'complete',
        step: 'instantiate',
        actor: 'agent',
        artifacts: [{ fact: 'validated', field: 'instance-element', value: 'row-a_shelf@row-a' }],
      }),
    )

    const tplUpdate = 'changes/update_tpl_changes_NN.md'
    writeFileSync(
      join(domain, tplUpdate),
      [
        '---',
        'spec_version: "V_0-4-0"',
        'level: 3',
        'parent_spec:',
        '  name: changes',
        '  url: "https://example.invalid/changes/spec_NN.md"',
        'blueprint_version: "0.1.0"',
        'status: proposed',
        'title: "Update template"',
        '---',
        '',
        '# NN Change',
        '',
        '## NN Change: c-01',
        'op:: update_field',
        'target:: catalog_shelf@sheet&template_version',
        'from:: V_1-0-0',
        'to:: V_1-0-1',
        'evidence:: decision',
        '',
      ].join('\n'),
      'utf-8',
    )
    expect((await applyChange(domain, tplUpdate)).success).toBe(true)

    const reopened = ok(await procedureState(domain, { run: 'doc-2' })) as {
      state: {
        currentStep: string
        reopened: string[]
        staleInputs: string[]
        steps: Record<string, { status: string }>
      }
    }
    expect(reopened.state.staleInputs).toContain('template')
    expect(reopened.state.reopened).toContain('instantiate')
    expect(reopened.state.steps['instantiate']?.status).toBe('reopened')
    expect(reopened.state.currentStep).toBe('instantiate')
  })
})

export { GENERATED }
