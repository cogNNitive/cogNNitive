import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'
import { bootConsole } from './helpers/console-boot.mjs'
import { usersModel } from './console-user-picker.test.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const specs = join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts')
const consoleDir = join(specs, 'console')
const require = createRequire(import.meta.url)
const runtime = require(join(consoleDir, 'nn-runtime.js'))
const stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
const ui = require(join(consoleDir, 'ui-kit.js'))

const RUN_SHEETS = {
  'step-run': join(specs, 'runs', 'assets', 'console-sheet-step-run.js'),
  'procedure-run': join(specs, 'runs', 'assets', 'console-sheet-procedure-run.js'),
}

function evaluate(file) {
  return new Function('registerSheet', readFileSync(file, 'utf8'))
}

describe('run sheets show the run actor (#1637)', () => {
  let dom
  let doc
  let container
  let sheets

  beforeEach(() => {
    bootConsole({ model: usersModel(), schema: { concepts: [{ name: 'User' }] } })
    dom = new JSDOM('<!doctype html><html><body><div id="c"></div></body></html>')
    doc = dom.window.document
    container = doc.getElementById('c')
    sheets = runtime.createSheetRegistry()
    for (const id of Object.keys(RUN_SHEETS)) {
      evaluate(RUN_SHEETS[id])(sheets.registrar(id, `test:${id}`))
    }
    for (const scope of [dom.window, global]) {
      scope.nnConsole = runtime
      scope.nnUI = ui
      scope.nnProcedureStepper = stepper
    }
    global.document = doc
  })

  afterEach(() => {
    delete global.document
    delete global.nnConsole
    delete global.nnUI
    delete global.nnProcedureStepper
  })

  function mountSheet(concept, unitData) {
    const [def] = sheets.forUnit('element', concept)
    assert.ok(def, `a sheet is registered for ${concept}`)
    def.mount({ doc, ui, container, unitData, payload: {}, viewData: {} })
    return container
  }

  it('shows the run actor as a user with avatar', () => {
    for (const concept of ['Step Run', 'Procedure Run']) {
      const host = doc.createElement('div')
      const ctx = {
        doc,
        ui,
        container: host,
        unitData: {
          id: 'r1@x',
          slug: 'x',
          concept,
          fields: { status: 'done' },
          history: [
            { id: 'c-00', op: 'add_element', author: 'agent', status: 'applied' },
            { id: 'c-01', op: 'set_fields', author: 'chat:lucas', status: 'applied' },
          ],
        },
        payload: {},
        viewData: {},
      }
      const [def] = sheets.forUnit('element', concept)
      def.mount(ctx)
      const actor = host.querySelector('[data-nn-run-actor]')
      assert.ok(actor, `${concept} renders an actor row`)
      assert.match(actor.textContent, /Recorded by/)
      assert.doesNotMatch(actor.textContent, /Actor/)
      assert.equal(actor.querySelector('.nn-avatar')?.textContent, 'LC')
      assert.match(actor.textContent, /Lucas Cervera/)
    }
  })

  it('shows plain text when the actor is not a user', () => {
    for (const concept of ['Step Run', 'Procedure Run']) {
      const host = doc.createElement('div')
      const ctx = {
        doc,
        ui,
        container: host,
        unitData: {
          id: 'r1@x',
          slug: 'x',
          concept,
          fields: { status: 'done', actor: 'OpenCode' },
          history: [],
        },
        payload: {},
        viewData: {},
      }
      const [def] = sheets.forUnit('element', concept)
      def.mount(ctx)
      const actor = host.querySelector('[data-nn-run-actor]')
      assert.ok(actor, `${concept} renders an actor row`)
      assert.equal(actor.querySelector('.nn-avatar'), null)
      assert.match(actor.textContent, /OpenCode/)
    }
  })
})
