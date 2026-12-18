/**
 * test/console-reviewer-in-menu.test.mjs
 *
 * The reviewer identifier lives in the shared changes dialog, beside the handoff actions.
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
  doc.querySelector('[data-nn="export-menu"]').click()
  return { doc, state }
}

const menuField = (doc) => doc.querySelector('#nn-feedback-modal [data-nn="identifier"]')
const saveItem = (doc) =>
  doc.querySelector('#nn-feedback-modal [data-nn-export-option="save-to-changes"]')

test('the changes dialog carries a reviewer field that writes the stored identifier', () => {
  try {
    const { doc } = mountMenu()
    localStorage.removeItem('nn_reviewer_name')
    const input = menuField(doc)
    assert.ok(input, 'the dialog exposes the reviewer field')
    assert.equal(input.tagName, 'INPUT')

    input.value = 'Ana'
    input.dispatchEvent(new doc.defaultView.Event('change'))
    assert.equal(nnConsole.getReviewerName(), 'Ana', 'the dialog writes the shared identifier')
  } finally {
    localStorage.removeItem('nn_reviewer_name')
  }
})

test('Save Changes remains available as an alternative in the copy dialog', () => {
  try {
    const { doc } = mountMenu(true)
    localStorage.removeItem('nn_reviewer_name')
    const item = saveItem(doc)
    assert.ok(item, 'the save option exists in the dialog')
    assert.equal(item.textContent, 'Save Changes')
  } finally {
    localStorage.removeItem('nn_reviewer_name')
  }
})

test('the copy dialog keeps the reviewer value when no changes are pending', () => {
  try {
    const { doc } = mountMenu()
    localStorage.removeItem('nn_reviewer_name')
    const input = menuField(doc)
    input.value = 'Ana'
    input.dispatchEvent(new doc.defaultView.Event('change'))
    assert.equal(nnConsole.getReviewerName(), 'Ana')
    assert.equal(saveItem(doc).disabled, false)
    assert.doesNotMatch(doc.querySelector('[data-nn="changeset-preview"]').value, /## NN Change:/)
  } finally {
    localStorage.removeItem('nn_reviewer_name')
  }
})
