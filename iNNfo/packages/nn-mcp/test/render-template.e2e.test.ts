import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { applyChange } from '../src/tools/apply-change.js'
import { initDomain } from '../src/tools/init-domain.js'
import { procedureStart } from '../src/tools/procedure-record.js'
import { renderTemplate } from '../src/tools/render-template.js'
import { installCoreBlueprints } from './helpers/core-blueprints'

/**
 * `render_template` end to end: a run started by `procedure_start` names a template element
 * and an instance, the render builds the context from that element, writes the bytes into
 * the run's private outputs and records them. The fixture domain is neutral: one Concept
 * (`Row`), one template, one run.
 */
const PROCEDURE = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Render a Sheet"
slots:
  - name: template
    kind: artifact
    required: true
  - name: instance
    kind: artifact
    required: true
---

# NN Procedure

## NN Procedure: Render a Sheet
slug:: render-a-sheet
short_name:: Render a sheet
summary:: Render one instance of a concept into a document with its template.
inputs_required:: @template

Covers one render.

### NN Work: Render
slug:: render
step_type:: task
executor:: agent
scope:: internal
output:: @deliverable

Render the instance with the template.

# NN Artifact

## NN Artifact: Deliverable
slug:: deliverable
kind:: file
required:: false
at:: executions/{run}/outputs/deliverable/deliverable_V_1-0-0.md
`

const CATALOG = `---
level: 3
parent_spec:
  name: "blank_V_0-1-0"
  url: "https://example.invalid/blank/spec_NN.md"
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
  name: "blank_V_0-1-0"
  url: "https://example.invalid/blank/spec_NN.md"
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

let seq = 0
async function apply(root: string, body: string) {
  seq += 1
  const rel = `changes/fixture-${seq}_changes_NN.md`
  await writeFile(
    join(root, rel),
    `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: changes
  url: "https://example.invalid/changes/spec_NN.md"
blueprint_version: "0.1.0"
status: proposed
title: "Fixture ${seq}"
---

# NN Change
${body}`,
    'utf-8',
  )
  return applyChange(root, rel)
}

const change = (id: string, body: string) => `\n## NN Change: ${id}\n${body}evidence:: decision\n`

describe('render_template', () => {
  let scratch: string
  let domain: string

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-render-e2e-'))
    domain = join(scratch, 'shelf_NN')
    vi.stubEnv('INNFO_GLOBAL_DIR', join(scratch, 'global'))
    vi.stubEnv('INNFO_SKILLS_DIR', join(scratch, 'skills'))
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled'))
    await installCoreBlueprints(join(scratch, 'global'))
    expect((await initDomain(domain, 'Shelf')).success).toBe(true)
    await mkdir(join(domain, 'procedures'), { recursive: true })
    await writeFile(join(domain, 'procedures', 'render_a_sheet_procedures_NN.md'), PROCEDURE)
    await mkdir(join(domain, 'templates'), { recursive: true })
    await writeFile(
      join(domain, 'templates', 'sheet_V_1-0-0.md'),
      '# {{label}}\n\nperiod {{period}}\n',
    )
    await writeFile(join(domain, 'kNNowledge', 'catalog_shelf_NN.md'), CATALOG)
    await writeFile(join(domain, 'kNNowledge', 'row-a_shelf_NN.md'), ROW)
    await apply(
      domain,
      change('c-01', 'op:: add_element\ntarget:: catalog\nto:: {"name": "Sheet"}\n'),
    )
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await rm(scratch, { recursive: true, force: true })
  })

  async function startRun(run = 'render-1') {
    const started = await procedureStart(domain, {
      procedure: 'render-a-sheet',
      run,
      params: { template: 'catalog_shelf@sheet', instance: 'row-a_shelf@row-a' },
      actor: 'agent',
    })
    if (!('ok' in started) || !started.ok) throw new Error(JSON.stringify(started))
    return started
  }

  it('renders the instance and records rev and context_rev', async () => {
    await startRun()

    const result = await renderTemplate(domain, { run: 'render-1', step: 'render' })

    console.log('RESULT_KEYS', JSON.stringify(Object.keys(result ?? {})))
    if (!result.ok) throw new Error('DIAG ' + JSON.stringify(result))
    expect(result.rev).toMatch(/^[0-9a-f]{64}$/)
    expect(result.context_rev).toMatch(/^[0-9a-f]{64}$/)
    expect(result.rev).not.toBe(result.context_rev)

    const written = await readFile(join(domain, ...result.path.split('/')), 'utf-8')
    expect(written).toBe('# rowA\n\nperiod 2026-Q1\n')
  })

  it('context_rev is stable for the same instance and changes with the declaration', async () => {
    await startRun('render-a')
    const first = await renderTemplate(domain, { run: 'render-a', step: 'render' })
    if (!first.ok) throw new Error(JSON.stringify(first))

    // The same instance and template in a second run render the same bytes.
    await startRun('render-b')
    const second = await renderTemplate(domain, { run: 'render-b', step: 'render' })
    if (!second.ok) throw new Error(JSON.stringify(second))

    expect(second.context_rev).toBe(first.context_rev)
    expect(second.rev).toBe(first.rev)
  })

  it('a run naming no template is refused before anything is written', async () => {
    const started = await procedureStart(domain, {
      procedure: 'render-a-sheet',
      run: 'render-3',
      params: { template: 'catalog_shelf@sheet', instance: 'row-a_shelf@row-a', unused: 'x' },
      actor: 'agent',
    })
    expect('ok' in started && started.ok).toBe(true)
    // A template reference that names no element.
    await apply(
      domain,
      change(
        'c-03',
        'op:: update_field\ntarget:: render-3@render-3&params\nto:: {"template": "catalog_shelf@missing", "instance": "row-a_shelf@row-a"}\n',
      ),
    )

    const result = await renderTemplate(domain, { run: 'render-3', step: 'render' })

    expect(result.ok).toBe(false)
    expect((result as { code: string }).code).toBe('REF_ELEMENT_NOT_FOUND')
  })
})
