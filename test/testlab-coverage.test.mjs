import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { withDecodedModel, modelOf } from './helpers/console-slots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const lab = join(here, 'fixtures', 'testlab')
const read = (p) => readFileSync(join(lab, p), 'utf8')

describe('TestLab coverage domain fixtures', () => {
  it('ships the blueprint, model, sources, and artifacts', () => {
    for (const f of [
      'domaiNN_NN.md',
      'specs/TestLab_V_0-1-0_spec_NN.md',
      'kNNowledge/TestLab_coverage_TestLab_NN.md',
      'kNNowledge/TestLab_procedures_TestLab_procedures_NN.md',
      'changes/testlab_reviewer_20261010T120000Z_changes_NN.md',
      'kNNowledge/TestLab_intake_TestLab_NN.md',
      'changes/testlab_admin_intake_changes_NN.md',
      'changes/testlab_reviewer_intake_changes_NN.md',
      'domaiNN_console.html',
      'sources/import/field-notes.md',
      'sources/import/dataset.csv',
      'sources/import/dataset.json',
      'sources/import/manual.txt',
      'sources/import/report.pdf_sidecar_NN.md',
      'sources/import/photo.png_sidecar_NN.md',
      'sources/import/demo.mp4_sidecar_NN.md',
      'sources/import/interview.mp3_sidecar_NN.md',
      'artifacts/testlab-report.md',
      'artifacts/testlab-review.json',
      // The records the derived Artifacts view reads: a run that produced a render, and the
      // applied change that recorded the report. No artifacts catalog document exists.
      'runs/greeting-1/greeting-1_runs_NN.md',
      'runs/greeting-1/outputs/rendered-document/rendered-document.md',
      'changes/testlab_lucas_20261012T173500Z_changes_NN.md',
      'README.md',
    ]) {
      assert.equal(existsSync(join(lab, f)), true, `missing ${f}`)
    }
  })

  it('carries no artifacts catalog: the Artifacts view is derived', () => {
    for (const f of ['artifacts_NN.md', 'artifacts/artifacts_NN.md']) {
      assert.equal(existsSync(join(lab, f)), false, `${f} must be retired, not shipped`)
    }
  })

  it('model covers Concept 1 (1A/1B/1C), Concept 2 (2A/2B), and every named probe', () => {
    const model = read('kNNowledge/TestLab_coverage_TestLab_NN.md')
    for (const name of [
      'Concept 1: Element 1A',
      'Concept 1: Element 1B',
      'Concept 1: Element 1C',
      'Concept 2: Element 2A',
      'Concept 2: Element 2B',
      'Image traceability probe',
      'Multi-node traceability probe',
      'Review traceability probe',
      'Downloaded video probe',
      'Transcribed audio probe',
      'Transcribed PDF probe',
      'Very long description probe',
      'File field probe',
      'Artifact as source probe',
      'Broken reference probe',
      'Sourceless probe',
    ]) {
      assert.match(
        model,
        new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
        `missing ${name}`,
      )
    }
  })

  it('exercises every field type declared by the blueprint', () => {
    const spec = read('specs/TestLab_V_0-1-0_spec_NN.md')
    for (const t of [
      'string',
      'number',
      'boolean',
      'select',
      'reference',
      'image',
      'file',
      'video',
      'audio',
      'url',
      'markdown_inline',
      'markdown_file',
      'knowledge',
      'address',
      'citation',
    ]) {
      assert.match(spec, new RegExp(`type:: ${t}`), `blueprint missing type ${t}`)
    }
    const model = read('kNNowledge/TestLab_coverage_TestLab_NN.md')
    for (const field of [
      'long_description::',
      'manual::',
      'photo::',
      'attachment::',
      'sibling::',
      'owner::',
      'status::',
    ]) {
      assert.match(model, new RegExp(field.replace(/:+$/, ':+')), `model never uses field ${field}`)
    }
  })

  it('cites sidecars for binaries, never the binaries themselves', () => {
    const model = read('kNNowledge/TestLab_coverage_TestLab_NN.md')
    assert.match(model, /report\.pdf_sidecar_NN\.md@## Findings/)
    assert.match(model, /photo\.png_sidecar_NN\.md@## Caption/)
    assert.match(model, /demo\.mp4_sidecar_NN\.md@## Transcript/)
    assert.match(model, /interview\.mp3_sidecar_NN\.md@## Transcript/)
    const citations = model.match(/sources:: \[[^\]]+\]/g) ?? []
    for (const c of citations) {
      assert.doesNotMatch(c, /report\.pdf@/, `binary cited directly: ${c}`)
      assert.doesNotMatch(c, /photo\.png@/, `binary cited directly: ${c}`)
      assert.doesNotMatch(c, /demo\.mp4@/, `binary cited directly: ${c}`)
      assert.doesNotMatch(c, /interview\.mp3@/, `binary cited directly: ${c}`)
    }
  })

  it('covers CSV-row, JSON-pointer, and artifact second-hop citations', () => {
    const model = read('kNNowledge/TestLab_coverage_TestLab_NN.md')
    assert.match(model, /dataset\.csv@m-001/)
    assert.match(model, /dataset\.json@\/items\/0\/name/)
    assert.match(model, /artifacts\/testlab-report\.md@## Result/)
  })

  it('very-long-description probe exceeds 500 chars and file probe uses the file type', () => {
    const model = read('kNNowledge/TestLab_coverage_TestLab_NN.md')
    const longDesc =
      model.match(
        /Very long description probe[\s\S]*?long_description:: ([\s\S]*?)\nphoto::/,
      )?.[1] ?? ''
    assert.ok(longDesc.length > 500, `long description only ${longDesc.length} chars`)
    assert.match(model, /attachment:: test\/fixtures\/testlab\/sources\/import\/manual\.txt/)
  })

  it('review fixture targets Element 1B photo field as fb-001', () => {
    const review = JSON.parse(read('artifacts/testlab-review.json'))
    assert.equal(review.items[0].id, 'fb-001')
    assert.equal(review.items[0].target.field, 'photo')
    assert.match(review.items[0].target.element, /Element 1B/)
  })

  it('declares the Concept 1 x Concept 2 matrix with crossings', () => {
    const model = read('kNNowledge/TestLab_coverage_TestLab_NN.md')
    assert.match(model, /NN matrices: Concept 1-Concept 2 Matrix/)
    assert.match(model, /\| Element 1A \| relevant \|/)
  })

  it('ships a domain console with both models, the Procedure view, and Element 1B lineage', () => {
    // The model slot is compressed: read the page with it decoded.
    const console = withDecodedModel(read('domaiNN_console.html'))
    // Both models are aggregated, including the procedures model.
    assert.match(console, /TestLab_coverage_TestLab_NN\.md/)
    assert.match(console, /TestLab_procedures_TestLab_procedures_NN\.md/)
    // The procedures blueprint's Procedure view is inlined and fed the guided steps.
    assert.match(console, /data-nn-view="procedure"/)
    assert.match(console, /TestLab Guided Verification/)
    assert.match(
      console,
      /ptv-definition-browser/,
      'Definition exports its shared filterable procedure browser',
    )
    // The seeded changeset is embedded as Element 1B's changeset lineage.
    assert.match(console, /concept-1-element-1b/)
    assert.match(console, /fb-001/)
  })

  it('keeps the procedure fixture runnable: human steps and a run folded at the decision', () => {
    const model = modelOf(read('domaiNN_console.html'))
    // The guided procedure, not just whichever graph the export emits first: the fixture now
    // ships other procedures on purpose, and their agent steps are part of what they cover.
    const entry = (model.procedureGraphs ?? []).find((e) =>
      (e.runs ?? []).some((r) => r.id === 'verify-lineage-1'),
    )
    assert.ok(entry, 'the console carries the guided procedure and its run')
    // A step without `executor` is an agent step, so the console offers no answer on it:
    // only the instruction to copy for the agent. Every TestLab step is a person's step.
    for (const [slug, step] of Object.entries(entry.graph.steps)) {
      assert.equal(step.executor, 'human', `${slug} must declare executor:: human`)
    }
    // The run is stored in the current `runs` shape (state + seq + Step Run rows),
    // so the fold resumes it at the decision instead of showing a brand-new run.
    const [run] = entry.runs
    assert.ok(run, 'the console carries the run')
    assert.equal(run.id, 'verify-lineage-1')
    assert.equal(run.seq, 9)
    assert.equal(run.state.status, 'waiting')
    assert.equal(run.state.currentStep, 'read-the-changeset-lineage')
    const done = Object.entries(run.state.steps)
      .filter(([, s]) => s.status === 'done')
      .map(([slug]) => slug)
    assert.deepEqual(done, ['open-the-domain-console', 'enable-review-mode', 'open-element-1b'])
  })

  it('ships a procedure call family so Graph and Tree draw a real hierarchy', () => {
    const model = modelOf(read('domaiNN_console.html'))
    const caller = (model.procedureGraphs ?? []).find((e) =>
      String(e.file).includes('procedure_calls'),
    )
    assert.ok(caller, 'the call family procedure is exported')
    assert.equal(caller.graph.procedure.slug, 'testlab-procedure-calls')
    const calls = Object.values(caller.graph.steps)
      .filter((step) => step.call)
      .map((step) => step.call)
    assert.deepEqual(calls, [
      'testlab-guided-verification',
      'review-proposal-pipeline',
      'topology-cycle-retry',
    ])
    // Every call names a sibling procedure of the same folder, the rule the view resolves.
    const slugs = new Set(
      (model.procedureGraphs ?? [])
        .filter((e) => String(e.file).startsWith('kNNowledge/'))
        .map((e) => e.graph && e.graph.procedure && e.graph.procedure.slug)
        .filter(Boolean),
    )
    for (const call of calls)
      assert.ok(slugs.has(call), `${call} resolves to a kNNowledge procedure`)
  })

  it('ships three nested administrative handover simulations with fictitious case files', () => {
    const parents = [
      [
        'TestLab_admin_handover_procedures_NN.md',
        'admin-process-invoice',
        'admin-invoice-intake',
        'INV-2026-0417',
      ],
      [
        'TestLab_admin_travel_procedures_NN.md',
        'admin-prepare-travel',
        'admin-travel-policy',
        'TRV-2026-118',
      ],
      [
        'TestLab_admin_purchase_procedures_NN.md',
        'admin-fulfil-purchase',
        'admin-purchase-compare',
        'PR-2026-077',
      ],
    ]
    for (const [file, slug, call, caseId] of parents) {
      const source = read(`kNNowledge/${file}`)
      assert.match(source, new RegExp(`slug:: ${slug}`))
      assert.match(source, new RegExp(`call:: ${call}`))
      assert.ok(source.includes(caseId), `missing fictitious case ${caseId}`)
    }

    const entries = [
      ['admin-invoice-intake', 'intake_invoice'],
      ['admin-invoice-reconcile', 'reconcile_invoice'],
      ['admin-invoice-approval', 'approve_invoice'],
      ['admin-travel-policy', 'check_travel_policy'],
      ['admin-travel-evidence', 'collect_travel_evidence'],
      ['admin-travel-reconcile', 'reconcile_travel'],
      ['admin-travel-approval', 'approve_travel'],
      ['admin-purchase-compare', 'compare_purchase_quotes'],
      ['admin-purchase-draft', 'draft_purchase'],
      ['admin-purchase-approval', 'approve_purchase'],
    ]
    for (const [slug, fileSlug] of entries) {
      const source = read(`kNNowledge/TestLab_sub_${fileSlug}_procedures_NN.md`)
      assert.match(source, new RegExp(`slug:: ${slug}`))
    }

    const procedureFiles = [
      ...parents.map(([file]) => file),
      ...entries.map(([, fileSlug]) => `TestLab_sub_${fileSlug}_procedures_NN.md`),
    ]
    const manifest = read('domaiNN_NN.md')
    for (const file of procedureFiles) {
      const path = `path:: kNNowledge/${file}`
      assert.equal(manifest.split(path).length - 1, 1, `${file} is declared once`)
    }

    const exported = modelOf(read('domaiNN_console.html'))
    const graphs = exported.procedureGraphs ?? []
    const slugs = new Set(graphs.map((entry) => entry.graph?.procedure?.slug).filter(Boolean))
    for (const slug of [
      'admin-process-invoice',
      'admin-prepare-travel',
      'admin-fulfil-purchase',
      ...entries.map(([slug]) => slug),
    ])
      assert.ok(slugs.has(slug), `${slug} resolves in the exported console`)

    for (const file of procedureFiles) {
      const source = read(`kNNowledge/${file}`)
      for (const [, call] of source.matchAll(/^call:: (.+)$/gm)) {
        assert.ok(slugs.has(call), `${file} call target ${call} resolves`)
      }
    }

    const admin = graphs.find((entry) => entry.graph?.procedure?.slug === 'admin-process-invoice')
    assert.ok(admin)
    const steps = Object.values(admin.graph.steps)
    assert.ok(steps.some((step) => step.executor === 'agent'))
    assert.ok(steps.some((step) => step.executor === 'human'))
    assert.ok(steps.some((step) => step.call === 'admin-invoice-intake'))
  })
  it('narrates the admin -> reviewer intake chain with every modification case', () => {
    const model = read('kNNowledge/TestLab_intake_TestLab_NN.md')
    const FIELDS = [
      'string_field',
      'number_field',
      'boolean_field',
      'select_field',
      'reference_field',
      'image_field',
      'file_field',
      'video_field',
      'audio_field',
      'url_field',
      'markdown_inline_field',
      'markdown_file_field',
      'knowledge_field',
      'address_field',
      'citation_field',
    ]
    for (const f of FIELDS) assert.match(model, new RegExp(`${f}::`), `intake model missing ${f}`)
    // The reviewer renamed the element.
    assert.match(model, /Modification cases \(reviewed\)/)

    const admin = read('changes/testlab_admin_intake_changes_NN.md')
    const reviewer = read('changes/testlab_reviewer_intake_changes_NN.md')
    // The admin created the model from the PDF, CSV and JSON sources.
    assert.match(admin, /op:: add_model/)
    for (const src of [
      'report\\.pdf_sidecar_NN\\.md@## Findings',
      'dataset\\.csv@m-001',
      'dataset\\.json@/items/0/name',
    ]) {
      assert.match(admin, new RegExp(src), `admin chain missing evidence ${src}`)
    }
    // The reviewer covers rename, description, one field of each type, and a matrix cell.
    assert.match(reviewer, /op:: rename_element/)
    assert.match(reviewer, /op:: update_matrix_cell/)
    // A field edit is recorded either as its own `update_field` (`&field`) or as one
    // key of a `set_fields` payload; both shapes name the field exactly once per batch.
    for (const f of FIELDS) {
      const asUpdateField = new RegExp(`&${f}\\b`)
      const asSetFieldsKey = new RegExp(`"${f}"\\s*:`)
      assert.ok(
        asUpdateField.test(reviewer) || asSetFieldsKey.test(reviewer),
        `reviewer never edits ${f}`,
      )
    }

    // Every change in both chain sets attributes its mandatory evidence.
    for (const cs of [admin, reviewer]) {
      const changes = (cs.match(/## NN Change:/g) ?? []).length
      const evidence = (cs.match(/^evidence:: /gm) ?? []).length
      assert.equal(evidence, changes, 'each change carries evidence')
    }
  })
})
