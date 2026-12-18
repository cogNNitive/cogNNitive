import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { modelOf } from './helpers/console-slots.mjs'

const lab = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'testlab')
const read = (path) => readFileSync(join(lab, path), 'utf8')

describe('TestLab administrative handover procedures', () => {
  it('ships three nested workflows with fictitious case files and resolvable calls', () => {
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
    const children = [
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
    const procedureFiles = [
      ...parents.map(([file]) => file),
      ...children.map(([, slug]) => `TestLab_sub_${slug}_procedures_NN.md`),
    ]

    for (const [file, slug, firstCall, caseId] of parents) {
      const source = read(`kNNowledge/${file}`)
      assert.match(source, new RegExp(`slug:: ${slug}`))
      assert.match(source, new RegExp(`call:: ${firstCall}`))
      assert.ok(source.includes(caseId), `missing fictitious case ${caseId}`)
    }
    for (const [slug, fileSlug] of children) {
      const source = read(`kNNowledge/TestLab_sub_${fileSlug}_procedures_NN.md`)
      assert.match(source, new RegExp(`slug:: ${slug}`))
    }

    const manifest = read('domaiNN_NN.md')
    for (const file of procedureFiles) {
      const path = `path:: kNNowledge/${file}`
      assert.equal(manifest.split(path).length - 1, 1, `${file} is declared once`)
    }

    const graphs = modelOf(read('domaiNN_console.html')).procedureGraphs ?? []
    const slugs = new Set(graphs.map((entry) => entry.graph?.procedure?.slug).filter(Boolean))
    for (const slug of [...parents.map(([, slug]) => slug), ...children.map(([slug]) => slug)]) {
      assert.ok(slugs.has(slug), `${slug} resolves in the exported console`)
    }
    for (const file of procedureFiles) {
      const source = read(`kNNowledge/${file}`)
      for (const [, call] of source.matchAll(/^call:: (.+)$/gm)) {
        assert.ok(slugs.has(call), `${file} call target ${call} resolves`)
      }
    }
  })
})
