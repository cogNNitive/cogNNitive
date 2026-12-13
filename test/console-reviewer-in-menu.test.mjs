/**
 * test/console-reviewer-in-menu.test.mjs
 *
 * The reviewer identifier is captured where the person already is: the actions menu.
 * Saving a changeset needs an identifier, and the menu offered no field, so the export
 * refused at the end with nowhere to type it. The menu now carries the field and Save
 * says why it is unavailable instead of failing after the click.
 */

import test from 'node:test'
import assert from 'node:assert/strict'

import { nnConsole, bootConsole } from './helpers/console-boot.mjs'

const MODEL = {
  meta: {
    title: 'Probe',
    modelId: 's/e',
    workspaceId: 'probe_nn',
    changesBlueprintVersion: 'V_0-8-1',
  },
  elements: [],
  matrices: [],
}

function mountMenu(withFsa = false) {
  const booted = bootConsole({ model: MODEL })
  const doc = booted.document
  const state = booted.res.state
  const host = doc.createElement('div')
  host.id = 'nn-navbar-actions'
  doc.body.appendChild(host)
  if (withFsa) {
    doc.defaultView.nnFsa = { placeholder: true }
    doc.defaultView.showDirectoryPicker = () => Promise.reject(new Error('not used'))
  }
  nnConsole.mountNavbarActions(doc, state)
  return { doc, state }
}

const menuField = (doc) => doc.querySelector('#nn-navbar-actions [data-nn="reviewer-menu-input"]')
const saveItem = (doc) => doc.querySelector('#nn-navbar-actions [data-nn-menu="save-to-changes"]')

test('the actions menu carries a reviewer field that writes the stored identifier', () => {
  try {
    const { doc } = mountMenu()
    localStorage.removeItem('nn_reviewer_name')
    const input = menuField(doc)
    assert.ok(input, 'the menu exposes the reviewer field')
    assert.equal(input.tagName, 'INPUT')

    input.value = 'Ana'
    input.dispatchEvent(new doc.defaultView.Event('change'))
    assert.equal(nnConsole.getReviewerName(), 'Ana', 'the menu writes the one identifier')
  } finally {
    localStorage.removeItem('nn_reviewer_name')
  }
})

test('Save Changes is disabled with the reason while the identifier is the placeholder', () => {
  try {
    const { doc } = mountMenu(true)
    localStorage.removeItem('nn_reviewer_name')
    const item = saveItem(doc)
    assert.ok(item, 'the save item exists')
    assert.equal(item.disabled, true, 'nothing is composed without an identifier')
    const help = item.querySelector('[data-nn-menu-help]')
    assert.match(help.textContent, /reviewer/i, 'the reason names the missing identifier')
  } finally {
    localStorage.removeItem('nn_reviewer_name')
  }
})

test('setting the identifier in the menu does not unlock Save by itself when no change is pending', () => {
  try {
    const { doc } = mountMenu()
    localStorage.removeItem('nn_reviewer_name')
    const input = menuField(doc)
    input.value = 'Ana'
    input.dispatchEvent(new doc.defaultView.Event('change'))
    nnConsole.mountNavbarActions(doc, { meta: MODEL.meta, store: { drafts: () => [] } })
    const item = saveItem(doc)
    assert.equal(item.disabled, true, 'an empty pending set keeps Save unavailable')
    assert.doesNotMatch(
      item.querySelector('[data-nn-menu-help]').textContent,
      /reviewer/i,
      'the reason moves on to the pending set once the identifier is set',
    )
  } finally {
    localStorage.removeItem('nn_reviewer_name')
  }
})
