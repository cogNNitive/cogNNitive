// @jsdom — Domain > Alerts: one row per problem, each naming its unit or file.
/* global structuredClone */
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { bootConsole } from './helpers/console-boot.mjs'

const MODEL = {
  meta: {
    title: 'D',
    modelId: 'crm',
    domain: { title: 'Sales Domain' },
    models: [{ id: 'crm', title: 'CRM', blueprint: 'business' }],
    preflight: {
      items: [
        {
          status: 'unnormalized',
          name: 'sources/a.csv',
          detail: 'Source has no co-located sidecar.',
        },
      ],
    },
  },
  elements: [{ id: 'crm@acme', modelId: 'crm', concept: 'Client', name: 'Acme', fields: {} }],
  matrices: [],
  files: {
    inventory: [
      { path: 'sources/a.csv', sidecar: { exists: false } },
      { path: 'sources/b.csv', sidecar: { exists: true, valid: true, sha256Matches: false } },
    ],
  },
}

function rows(document) {
  document.querySelector('#nn-domain-subtabs [data-tab="alerts"]').click()
  return [...document.querySelectorAll('#nn-tab-alerts .nn-domain-alerts > ul > li')]
}

describe('Alerts', () => {
  it('lists a missing sidecar once, on the diagnostic, with a link to the file', () => {
    const { document } = bootConsole({ model: structuredClone(MODEL) })
    const about = rows(document).filter((li) => li.textContent.includes('sources/a.csv'))
    assert.equal(about.length, 1)
    assert.match(about[0].textContent, /co-located sidecar/)
    assert.equal(
      about[0].querySelector('a.nn-alert-file').getAttribute('href'),
      '#files&path=sources%2Fa.csv',
    )
  })

  it('reports file integrity problems no diagnostic covers, and counts them on the tab', () => {
    const { document } = bootConsole({ model: structuredClone(MODEL) })
    assert.ok(rows(document).some((li) => li.textContent.includes('Sidecar digest is stale')))
    assert.equal(
      document.querySelector('#nn-domain-subtabs [data-tab="alerts"] .nn-alert-badge').textContent,
      '2',
    )
  })
})
