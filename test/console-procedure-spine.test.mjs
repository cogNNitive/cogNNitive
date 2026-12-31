import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

// The spine view of a procedure (`.ptv-rail` + `.ptv-list` + `.ptv-panel`): lanes for branches,
// navigable artifacts and branch targets, a deep link per step, and what "Dim untaken" dims.

const here = dirname(fileURLToPath(import.meta.url))
const specs = join(resolve(here, '..'), 'iNNfo', 'specs', 'bluepriNNts')
const consoleDir = join(specs, 'console')
const require = createRequire(import.meta.url)
const runtime = require(join(consoleDir, 'nn-runtime.js'))
const stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
const ui = require(join(consoleDir, 'ui-kit.js'))
const core = require(join(consoleDir, 'console-payload.generated.cjs'))

const SHEETS = {
  step: ['procedures', 'Step'],
  'procedure-card': ['procedures', 'Procedure'],
  'step-run': ['runs', 'Step Run'],
  'procedure-run': ['runs', 'Procedure Run'],
}
const sheetFile = (id) => join(specs, SHEETS[id][0], 'assets', `console-sheet-${id}.js`)

const FILE = 'kNNowledge/procedures/triage_procedures_NN.md'
const HEADER = `---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Triage"
---

# NN Procedure

## NN Procedure: Triage
slug:: triage-procedure
`

// A decision with two branches of different length that join again.
const TRIAGE = `${HEADER}
# NN Step

### NN Step: Triage
slug:: triage
step_type:: decision
executor:: human
decision:: Which way?
output:: @inbox-messages
next:: [@inbox-messages validated → @fast, slow → @slow]

### NN Step: Fast
slug:: fast
next:: @merge

### NN Step: Slow
slug:: slow
input:: @inbox-messages
next:: @check

### NN Step: Check
slug:: check
next:: @merge

### NN Step: Merge
slug:: merge

# NN Artifact

### NN Artifact: Inbox Messages
slug:: inbox-messages
`

// A decision whose labelled edges lead to the same step: one line per declared edge.
const SAME_TARGET = `${HEADER}
# NN Step

### NN Step: Resolve
slug:: resolve
step_type:: decision
executor:: human
next:: [Credit → @reconcile, correction → @reconcile, KeyCo → @reconcile]

### NN Step: Reconcile
slug:: reconcile
`

// Step "a" forks to "b" and straight to "f", which the chain b → c → d → e also reaches.
const SKIP = `${HEADER}
# NN Step

### NN Step: A
slug:: a
step_type:: decision
next:: [long → @b, short → @f]

### NN Step: B
slug:: b
next:: @c

### NN Step: C
slug:: c
next:: @d

### NN Step: D
slug:: d
next:: @e

### NN Step: E
slug:: e
next:: @f

### NN Step: F
slug:: f
`

function payloadOf(text, runs = []) {
  const parsed = core.parseKnowledge(text)
  const elements = []
  for (const [concept, nodes] of parsed.elements) {
    for (const n of nodes) {
      elements.push({
        id: `triage@${n.slug}`,
        slug: n.slug,
        concept,
        name: n.name,
        description: n.description || '',
        fields: Object.fromEntries(Object.entries(n.fields).map(([k, v]) => [k, String(v)])),
        modelFile: FILE,
      })
    }
  }
  const entry = { file: FILE, title: 'Triage', graph: core.procedureGraph(parsed), runs }
  return {
    entry,
    payload: {
      schema: { concepts: [] },
      model: { meta: { title: 'Domain' }, elements, matrices: [], procedureGraphs: [entry] },
    },
  }
}

const RUN = {
  id: 'r1',
  state: {
    status: 'open',
    currentStep: 'fast',
    path: ['triage', 'fast'],
    steps: {
      triage: { status: 'done' },
      fast: { status: 'active' },
      slow: { status: 'off_path' },
      check: { status: 'off_path' },
    },
  },
}

function evaluate(file, name, arg) {
  new Function(name, readFileSync(file, 'utf8'))(arg)
}

describe('procedure spine view', () => {
  let dom
  let doc
  let container
  let opened

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body><div id="c"></div></body></html>', {
      url: 'https://example.test/console.html#navigator&focus=triage&element=triage%40triage-procedure',
    })
    doc = dom.window.document
    container = doc.getElementById('c')
    opened = []
    const sheets = runtime.createSheetRegistry()
    for (const id of Object.keys(SHEETS)) {
      evaluate(sheetFile(id), 'registerSheet', sheets.registrar(id, `test:${id}`))
    }
    const page = {
      ...runtime,
      openInNavigator: (d, target) => {
        opened.push(target)
        return true
      },
      elementSheetMount: (d, element, incoming, options) =>
        runtime.elementSheetMount(d, element, incoming, { ...options, sheets }),
    }
    for (const scope of [dom.window, global]) {
      scope.nnConsole = page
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

  function mountDefinition(text) {
    const { entry, payload } = payloadOf(text)
    const unit = payload.model.elements.find((e) => e.concept === 'Procedure')
    stepper.mountProcedureSheet({
      doc,
      container,
      unitData: unit,
      payload,
      viewData: { entry },
    })
  }

  function mountRun(text = TRIAGE) {
    const { entry, payload } = payloadOf(text, [RUN])
    stepper.mountRunSheet({
      doc,
      container,
      unitData: { id: 'r1@r1', slug: 'r1', name: 'r1', concept: 'Procedure Run', fields: {} },
      payload,
      viewData: { entry, run: RUN },
    })
  }

  const rowOf = (slug) => container.querySelector(`.ptv-row[data-step="${slug}"]`)
  const nodeOf = (slug) => container.querySelector(`.ptv-rail svg g[data-step="${slug}"]`)
  const shapeX = (slug) => {
    const shape = nodeOf(slug).firstElementChild
    return shape.tagName === 'circle'
      ? Number(shape.getAttribute('cx'))
      : Number(shape.getAttribute('x')) + 8.5
  }
  const stepCard = () => container.querySelector('.ptv-panel .ptv-step-card')
  const hashParams = () =>
    new URLSearchParams(dom.window.location.hash.replace(/^#navigator&?/, ''))

  describe('C1: rail lanes', () => {
    it('opens a lane for the second branch of a fork and merges it back at the join', () => {
      mountDefinition(TRIAGE)
      const lane = (slug) => Number(nodeOf(slug).getAttribute('data-lane'))
      assert.equal(lane('triage'), 0)
      assert.equal(lane('fast'), 0, 'the first branch stays on the trunk')
      assert.equal(lane('slow'), 1, 'the second branch opens a lane')
      assert.equal(lane('check'), 1, 'the branch keeps its lane until it ends')
      assert.equal(lane('merge'), 0, 'the join returns to the trunk')
      assert.notEqual(shapeX('slow'), shapeX('fast'), 'the lanes sit at different x')
      assert.equal(shapeX('merge'), shapeX('fast'))
    })

    it('draws one connector per edge, including the ones that skip rows', () => {
      mountDefinition(TRIAGE)
      const edges = [...container.querySelectorAll('.ptv-rail svg path[data-edge]')].map((p) =>
        p.getAttribute('data-edge'),
      )
      assert.deepEqual(edges.sort(), [
        'check>merge',
        'fast>merge',
        'slow>check',
        'triage>fast',
        'triage>slow',
      ])
    })

    it('routes a skip edge around the nodes it would run through', () => {
      mountDefinition(SKIP)
      const skip = container.querySelector('.ptv-rail svg path[data-edge="a>f"]')
      assert.ok(skip, 'the a → f connector is drawn')
      const numbers = skip
        .getAttribute('d')
        .match(/-?\d+(\.\d+)?/g)
        .map(Number)
      const xs = numbers.filter((_, i) => i % 2 === 0)
      assert.ok(Math.max(...xs) > shapeX('c') + 12, 'it bulges clear of the chain on its own lane')
    })
  })

  describe('C2: artifact badges', () => {
    it('shows resolved run inputs and recorded artifact values on the selected step', () => {
      const { entry, payload } = payloadOf(TRIAGE)
      entry.graph.steps.fast.inputs = ['{model}', 'inbox-messages']
      entry.graph.steps.fast.outputs = ['inbox-messages']
      const run = {
        ...RUN,
        params: { model: 'sales' },
        state: {
          ...RUN.state,
          artifacts: { 'inbox-messages': { status: 'validated', value: 'notes.md', kind: 'file' } },
        },
      }
      entry.runs = [run]
      stepper.mountRunSheet({
        doc,
        container,
        unitData: { id: 'r1@r1', slug: 'r1', concept: 'Procedure Run', fields: {} },
        payload,
        viewData: { entry, run },
      })
      const input = stepCard().querySelector('[data-step-fact="inputs"]')
      assert.match(input.textContent, /model.*sales/i)
      assert.match(input.textContent, /validated.*notes\.md/i)
      assert.ok(input.querySelector('[data-nn-component="ku-unit"]'))
      assert.match(
        container.querySelector('.ptv-run-artifacts').textContent,
        /Inbox Messages.*validated.*notes\.md/i,
      )
      input.querySelector('[data-proc-artifact="inbox-messages"]').click()
      assert.equal(opened[0].run, 'r1')
    })
    it('opens the artifact element in the Navigator', () => {
      mountDefinition(TRIAGE)
      const chip = stepCard().querySelector('[data-proc-artifact="inbox-messages"]')
      assert.equal(chip.tagName, 'BUTTON')
      chip.click()
      assert.equal(opened.length, 1)
      assert.equal(opened[0].concept, 'Artifact')
      assert.equal(opened[0].element, 'triage@inbox-messages')
    })

    it('leaves an artifact that has no element in this export as a plain label', () => {
      mountDefinition(SKIP.replace('step_type:: decision', 'step_type:: decision\ninput:: @ghost'))
      const chip = stepCard().querySelector('[data-proc-artifact="ghost"]')
      assert.ok(chip)
      assert.notEqual(chip.tagName, 'BUTTON')
    })
  })

  describe('C3: branch and next targets', () => {
    it('selects the target step when a branch target is clicked', () => {
      mountDefinition(TRIAGE)
      const targets = [...stepCard().querySelectorAll('.ptv-outcome [data-step-target]')]
      assert.deepEqual(
        targets.map((t) => t.getAttribute('data-step-target')),
        ['fast', 'slow'],
      )
      targets[1].click()
      assert.equal(stepCard().getAttribute('data-step'), 'slow')
      assert.ok(rowOf('slow').classList.contains('sel'))
    })

    it('selects the next step when the Next target is clicked', () => {
      mountDefinition(TRIAGE)
      rowOf('slow').click()
      const next = stepCard().querySelector('[data-step-fact="next"] [data-step-target]')
      assert.equal(next.getAttribute('data-step-target'), 'check')
      next.click()
      assert.equal(stepCard().getAttribute('data-step'), 'check')
    })
  })

  describe('C4: step deep link', () => {
    it('writes the picked step into the hash without adding history', () => {
      mountDefinition(TRIAGE)
      const before = dom.window.history.length
      rowOf('slow').click()
      assert.equal(hashParams().get('step'), 'slow')
      assert.equal(hashParams().get('focus'), 'triage', 'the rest of the address survives')
      assert.equal(hashParams().get('element'), 'triage@triage-procedure')
      assert.equal(dom.window.history.length, before)
    })

    it('does the same for a Procedure Run', () => {
      mountRun()
      rowOf('merge').click()
      assert.equal(hashParams().get('step'), 'merge')
    })

    it('writes the step when a branch target is clicked too', () => {
      mountDefinition(TRIAGE)
      stepCard().querySelector('.ptv-outcome [data-step-target="slow"]').click()
      assert.equal(hashParams().get('step'), 'slow')
    })
  })

  describe('C5: Dim untaken', () => {
    it('dims only off-path steps, never a step that is still pending', () => {
      mountRun()
      assert.equal(rowOf('slow').getAttribute('data-status'), 'off_path')
      assert.equal(rowOf('merge').getAttribute('data-status'), 'pending')
      assert.ok(rowOf('slow').classList.contains('ptv-dim'))
      assert.ok(rowOf('check').classList.contains('ptv-dim'))
      assert.ok(!rowOf('merge').classList.contains('ptv-dim'), 'pending is not struck')
      assert.ok(!rowOf('fast').classList.contains('ptv-dim'))
      assert.ok(nodeOf('slow').getAttribute('opacity'), 'the off-path node is dimmed in the rail')
      assert.equal(nodeOf('merge').getAttribute('opacity'), null, 'a pending node is not')
    })

    it('always dims: the run sheet offers no toggle to turn it off', () => {
      mountRun()
      assert.ok(!container.textContent.includes('Dim untaken'))
      assert.ok(container.querySelectorAll('.ptv-row.ptv-dim').length > 0)
    })
  })

  describe('C6: step nature in the list', () => {
    const CALLED = 'kNNowledge/procedures/publish_procedures_NN.md'
    const CALLED_TEXT = [
      '---',
      'level: 3',
      'knowledge_version: "V_1-0-0"',
      'title: "Publish a Draft"',
      '---',
      '',
      '# NN Procedure',
      '',
      '## NN Procedure: Publish a Draft',
      'slug:: publish-a-draft',
      '',
      '### NN Step: Upload',
      'slug:: upload',
      '',
    ].join('\n')
    const CALL_TEXT = TRIAGE.replace('slug:: check\n', 'slug:: check\ncall:: publish-a-draft\n')

    function mountWithCall(unitId) {
      const parsed = core.parseKnowledge(CALLED_TEXT)
      const { entry, payload } = payloadOf(CALL_TEXT)
      for (const [concept, nodes] of parsed.elements) {
        for (const n of nodes) {
          payload.model.elements.push({
            id: (unitId ? unitId + '@' : 'publish@') + n.slug,
            slug: n.slug,
            concept,
            name: n.name,
            description: '',
            fields: {},
            modelFile: CALLED,
            ...(unitId ? { modelId: unitId } : {}),
          })
        }
      }
      payload.model.procedureGraphs.push({
        file: CALLED,
        title: 'Publish a Draft',
        graph: core.procedureGraph(parsed),
        runs: [],
      })
      const unit = payload.model.elements.find((e) => e.concept === 'Procedure')
      stepper.mountProcedureSheet({ doc, container, unitData: unit, payload, viewData: { entry } })
    }

    it('shows the nature glyph on the rail node and the actor glyph in the list row, each bare', () => {
      mountWithCall()
      const MARK = {
        question: 'M9.09 9',
        gear: 'M12.22 2',
        link: 'M10 13a5 5',
        user: 'M19 21v-2',
        bot: 'M12 8V4H8',
        cpu: 'M12 20v2',
      }
      const natureOf = (slug) => nodeOf(slug).getAttribute('data-nature')
      assert.equal(natureOf('triage'), 'question')
      assert.equal(natureOf('check'), 'link')
      assert.equal(natureOf('fast'), 'gear')
      assert.equal(nodeOf('triage').getAttribute('data-step'), 'triage')
      for (const slug of ['triage', 'check', 'fast']) {
        const node = nodeOf(slug)
        assert.ok(
          node.firstElementChild.tagName === 'circle' || node.firstElementChild.tagName === 'rect',
        )
        assert.equal(node.children.length, 2, 'one shape plus the glyph, no second shape')
        const glyph = node.children[1]
        assert.equal(glyph.getAttribute('class'), 'ptv-glyph')
        assert.ok(glyph.innerHTML.includes(MARK[natureOf(slug)]), 'rail draws the nature glyph')
      }
      const actorOf = (slug) => rowOf(slug).querySelector('.ptv-ico')
      assert.equal(actorOf('triage').className, 'ptv-ico human')
      assert.equal(actorOf('triage').getAttribute('data-actor'), 'human')
      assert.equal(actorOf('triage').getAttribute('data-nature'), null)
      assert.equal(actorOf('fast').getAttribute('data-actor'), 'agent')
      for (const slug of ['triage', 'fast', 'check']) {
        const ico = actorOf(slug)
        const actor = ico.getAttribute('data-actor')
        const key = actor === 'human' ? 'user' : actor === 'engine' ? 'cpu' : 'bot'
        assert.equal(ico.children.length, 1, 'only the glyph')
        const svg = ico.firstElementChild
        assert.equal(svg.tagName.toLowerCase(), 'svg')
        assert.ok(svg.innerHTML.includes(MARK[key]))
      }
    })

    it('wraps a call step name in the called Procedure badge, which navigates there', () => {
      mountWithCall('publish')
      const badge = rowOf('check').querySelector(
        '[data-proc-call-target="kNNowledge/procedures/publish_procedures_NN.md"]',
      )
      assert.ok(badge, 'the call row carries the called Procedure badge')
      assert.equal(
        badge.getAttribute('data-nn-component'),
        'ku-unit',
        'the name is the Knowledge Unit badge',
      )
      badge.click()
      assert.equal(opened.length, 1)
      assert.equal(opened[0].concept, 'Procedure')
      assert.equal(opened[0].element, 'publish@publish-a-draft')
    })
  })

  describe('edges that share a target (N1)', () => {
    it('lists one line per declared edge with its own label, case kept', () => {
      mountDefinition(SAME_TARGET)
      const labels = [...stepCard().querySelectorAll('.ptv-outcome')].map((b) => b.textContent)
      assert.deepEqual(labels, [
        'Credit → Reconcile',
        'Correction → Reconcile',
        'KeyCo → Reconcile',
      ])
    })
  })

  describe('guard labels', () => {
    it('reads an artifact guard as a sentence, never as raw [[...]] text', () => {
      mountDefinition(TRIAGE)
      const labels = [...stepCard().querySelectorAll('.ptv-outcome')].map((b) => b.textContent)
      assert.deepEqual(labels, ['when Inbox Messages is validated → Fast', 'Slow → Slow'])
      // The Step sheet is what a person reads: no raw guard text anywhere on it.
      const sheet = stepCard().querySelector('.nn-sheet-panel[data-sheet-id="step"]')
      assert.doesNotMatch(sheet.textContent, /\[\[/)
    })
  })
  describe('compact step panel (procedure UX)', () => {
    it('heads the panel with the step and the open-element link only, and marks the card compact', () => {
      mountDefinition(TRIAGE)
      const panel = container.querySelector('.ptv-panel')
      const head = panel.querySelector('.ptv-step-head')
      assert.ok(head, 'the panel has its own head')
      assert.match(head.textContent, /Triage/)
      assert.equal(head.querySelector('[data-actor]'), null, 'its row says who carries it out')
      assert.equal(rowOf('triage').querySelector('[data-actor]').getAttribute('title'), 'Human')
      assert.equal(panel.querySelectorAll('.ptv-open-element').length, 1)
      assert.ok(
        head.querySelector('.ptv-open-element'),
        'the link sits in the head, not under the card',
      )
      assert.ok(stepCard().classList.contains('ptv-step-card--compact'))
      assert.equal(head.querySelector('.ptv-open-element').textContent, '', 'only the icon shows')
      assert.ok(head.querySelector('.ptv-open-element').getAttribute('aria-label'))
      head.querySelector('.ptv-open-element').click()
      assert.equal(opened.at(-1).element, 'triage@triage')
    })
  })

  describe('run progress (procedure UX)', () => {
    it('follows the spine and marks the current step, with no summary line above it', () => {
      mountRun(TRIAGE)
      assert.equal(container.querySelector('.ptv-sheet-meta'), null)
      const rows = [...container.querySelectorAll('.ptv-row')]
      assert.deepEqual(
        rows.map((r) => r.getAttribute('data-step')),
        ['triage', 'fast', 'slow', 'check', 'merge'],
        'the step list follows the spine',
      )
      assert.equal(
        container.querySelector('.ptv-row[data-step="fast"]').getAttribute('data-status'),
        'current',
      )
    })
  })

  describe('legend (procedure UX)', () => {
    it('explains the actor icons and the decision diamond once, above the diagram', () => {
      mountDefinition(TRIAGE)
      const legend = container.querySelector('.ptv-card > .ptv-legend')
      assert.ok(legend)
      for (const key of ['agent', 'human', 'engine', 'decision'])
        assert.ok(legend.querySelector(`[data-legend="${key}"]`), key)
    })
  })

  describe('the Step element page (procedure UX)', () => {
    const mountStep = (slug, viewData = {}) => {
      const { payload } = payloadOf(TRIAGE)
      const element = payload.model.elements.find((e) => e.slug === slug)
      stepper.mountStepSheet({ doc, container, unitData: element, payload, viewData })
    }

    it('makes the transitions links to the target step elements', () => {
      mountStep('triage')
      const targets = [...container.querySelectorAll('.ptv-outcome [data-step-target]')]
      assert.deepEqual(
        targets.map((t) => t.getAttribute('data-step-target')),
        ['fast', 'slow'],
      )
      targets[0].click()
      assert.equal(opened.at(-1).element, 'triage@fast')
    })

    it('says where the step sits in its procedure, with a link to it', () => {
      mountStep('fast')
      const ctx = container.querySelector('.ptv-step-context')
      assert.ok(ctx)
      assert.match(ctx.textContent, /Step 2 of 5/)
      assert.match(ctx.textContent, /Triage/)
      ctx.querySelector('[data-step-context-procedure]').click()
      assert.equal(opened.at(-1).concept, 'Procedure')
    })

    it('draws no context inside a procedure view, which already shows it', () => {
      mountStep('fast', { onSelectStep: () => {} })
      assert.equal(container.querySelector('.ptv-step-context'), null)
    })
  })
})
