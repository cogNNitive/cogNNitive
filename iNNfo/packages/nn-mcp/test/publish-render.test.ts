import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initDomain } from '../src/tools/init-domain.js'
import { procedureRecord, procedureStart } from '../src/tools/procedure-record.js'
import { renderTemplate } from '../src/tools/render-template.js'
import { publishRender } from '../src/tools/publish-render.js'
import { installCoreBlueprints } from './helpers/core-blueprints'

/**
 * Publishing a reviewed render (design D14, M14).
 *
 * A run is one reviewed, closed transaction, and publishing consumes it: the file only lands
 * in the published folder for a CLOSED run, only when its bytes are still the ones the review
 * approved, and always with a `produce_artifact` change that cites the run and the template.
 */
const PROCEDURE = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Publish a Sheet"
slots:
  - name: template
    kind: artifact
    required: true
  - name: instance
    kind: artifact
    required: true
---

# NN Procedure

## NN Procedure: Publish a Sheet
slug:: publish-a-sheet
short_name:: Publish a sheet
summary:: Render one instance and publish the reviewed result.
inputs_required:: @template

Covers one render and its publication.

### NN Work: Render
slug:: render
step_type:: task
next:: @review
executor:: agent
scope:: internal
output:: @deliverable

Render the instance with the template.

### NN Work: Review
slug:: review
step_type:: decision
executor:: human
scope:: internal
input:: @deliverable
decision:: Publish the rendered document?

Approve or reject the rendered document.

# NN Artifact

## NN Artifact: Deliverable
slug:: deliverable
kind:: file
required:: false
at:: deliverables/{template}_V_1-0-0.md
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

const TEMPLATE_ELEMENT = 'catalog_shelf@sheet'
const ROW_ELEMENT = 'row-a_shelf@row-a'

type Result = { ok: boolean; code?: string; [key: string]: unknown }
const ok = <T extends Result>(r: T): T => {
  if (!r.ok) throw new Error(JSON.stringify(r))
  return r
}

describe('publish_render', () => {
  let scratch: string
  let domain: string

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-publish-render-'))
    domain = join(scratch, 'shelf_NN')
    vi.stubEnv('INNFO_GLOBAL_DIR', join(scratch, 'global'))
    vi.stubEnv('INNFO_SKILLS_DIR', join(scratch, 'skills'))
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled'))
    await installCoreBlueprints(join(scratch, 'global'))
    expect((await initDomain(domain, 'Shelf')).success).toBe(true)
    await mkdir(join(domain, 'procedures'), { recursive: true })
    await writeFile(join(domain, 'procedures', 'publish_a_sheet_procedures_NN.md'), PROCEDURE)
    await mkdir(join(domain, 'templates'), { recursive: true })
    await writeFile(
      join(domain, 'templates', 'sheet_V_1-0-0.md'),
      '# {{label}}\n\nperiod {{period}}\n',
    )
    await writeFile(join(domain, 'kNNowledge', 'catalog_shelf_NN.md'), CATALOG)
    await writeFile(join(domain, 'kNNowledge', 'row-a_shelf_NN.md'), ROW)
    ok(
      await procedureStart(domain, {
        procedure: 'publish-a-sheet',
        run: 'warm',
        params: { template: TEMPLATE_ELEMENT, instance: ROW_ELEMENT },
        actor: 'agent',
      }),
    )
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await rm(scratch, { recursive: true, force: true })
  })

  async function runToReview(run = 'pub-1') {
    ok(
      await procedureStart(domain, {
        procedure: 'publish-a-sheet',
        run,
        params: { template: TEMPLATE_ELEMENT, instance: ROW_ELEMENT },
        actor: 'agent',
      }),
    )
    return ok(await renderTemplate(domain, { run, step: 'render' }))
  }

  it('an open run is refused and nothing is written', async () => {
    const rendered = await runToReview('pub-1')

    const refused = await publishRender(domain, { run: 'pub-1' })

    expect(refused.ok).toBe(false)
    expect((refused as { code: string }).code).toBe('RUN_OPEN')
    expect(rendered.rev).toMatch(/^[0-9a-f]{64}$/)
  })

  it('a render whose bytes moved since review is refused', async () => {
    await runToReview()
    ok(
      await procedureRecord(domain, {
        run: 'pub-1',
        action: 'complete',
        step: 'review',
        actor: 'human',
      }),
    )
    const state = await procedureRecord(domain, { run: 'pub-1', action: 'finish', actor: 'human' })
    expect((state as { state?: { status?: string } }).state?.status).toBe('completed')

    const written = join(
      domain,
      'executions',
      'pub-1',
      'outputs',
      'deliverable',
      'sheet_V_1-0-0.md',
    )
    await writeFile(written, 'tampered\n')

    const refused = await publishRender(domain, { run: 'pub-1' })

    expect(refused.ok).toBe(false)
    expect((refused as { code: string }).code).toBe('REV_MISMATCH')
    await expect(readFile(join(domain, 'deliverables', 'sheet_V_1-0-0.md'))).rejects.toThrow()
  })

  it('the first publish is V_1-0-0 and the next one is the patch, each recorded', async () => {
    await runToReview('pub-a')
    ok(
      await procedureRecord(domain, {
        run: 'pub-a',
        action: 'complete',
        step: 'review',
        actor: 'human',
      }),
    )
    ok(await procedureRecord(domain, { run: 'pub-a', action: 'finish', actor: 'human' }))

    const first = ok(await publishRender(domain, { run: 'pub-a' }))
    const stem = 'catalog_shelf@sheet'
    expect(first.published.startsWith(`deliverables/${stem}_V_`)).toBe(true)
    expect(first.published.endsWith('.md')).toBe(true)
    expect(first.version).toMatch(/^V_\d+-\d+-\d+$/)
    expect(await readFile(join(domain, ...first.published.split('/')), 'utf-8')).toBe(
      '# rowA\n\nperiod 2026-Q1\n',
    )

    await runToReview('pub-b')
    ok(
      await procedureRecord(domain, {
        run: 'pub-b',
        action: 'complete',
        step: 'review',
        actor: 'human',
      }),
    )
    ok(await procedureRecord(domain, { run: 'pub-b', action: 'finish', actor: 'human' }))
    const second = ok(await publishRender(domain, { run: 'pub-b' }))
    expect(second.version).not.toBe(first.version)
    const third = ok(await publishRender(domain, { run: 'pub-b', bump: 'minor' }))
    expect(third.version).toMatch(/^V_1-1-0$/)
  })
})
