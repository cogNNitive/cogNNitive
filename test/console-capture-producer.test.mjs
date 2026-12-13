/* The capture step of a template procedure asks for the template's fields (issue: capture).

   The shipped `captureFields` computes the filter, but nothing ever fed it: the export never
   emitted a `template` on the run, so the stepper showed a bare "Mark as done" with no field
   to type in. This test builds a domaiNN carrying a Template element and drives it through
   the REAL exporter, then through the REAL stepper helper, so the producer cannot vanish
   again without a red test. */
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectProcedureRuns } from '../scripts/export-console.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const consoleDir = join(repoRoot, 'iNNfo', 'specs', 'bluepriNNts', 'console')
const require = createRequire(import.meta.url)
const stepper = require(join(consoleDir, 'render-procedure-stepper.js'))
const helper = require(join(consoleDir, 'console-payload.generated.cjs'))

const CATALOG = `---
level: 3
parent_spec:
  name: "artifacts"
  url: "https://example.invalid/artifacts/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Templates"
---

# NN index

* [[Template]]

# NN Template

## NN Template: Greeting
slug:: greeting
file:: templates/greeting_template.md
target_concept:: Greeting
required:: [display_name]
template_version:: V_1-0-0
`

const INSTANCE = `---
level: 3
parent_spec:
  name: "demo"
  url: "https://example.invalid/demo/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Greeting"
---

# NN index

* [[Greeting]]

# NN Greeting

## NN Greeting: Greeting 1
slug:: greeting-1
display_name::
`

const SCHEMA = `---
level: 3
parent_spec:
  name: "demo"
  url: "https://example.invalid/demo/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Greeting"
---

# NN index

* [[Greeting]]
* [[Template]]

# NN Concept Definition

## NN Concept Definition: Greeting
type:: list

## NN Concept Definition: Template
type:: list

# NN Field Definition

## NN Field Definition: display_name
concept:: Greeting
type:: string

## NN Field Definition: file
concept:: Template
type:: string

## NN Field Definition: target_concept
concept:: Template
type:: string

## NN Field Definition: required
concept:: Template
type:: string

## NN Field Definition: template_version
concept:: Template
type:: string
`

const PROCEDURE = `---
level: 3
parent_spec:
  name: "procedures"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Greeting"
---

# NN Procedure

## NN Procedure: Fill the greeting

slug:: fill-greeting
short_name:: Fill the greeting

# NN Work

## NN Work: Capture

slug:: capture
executor:: human
`

const RUN = `---
level: 3
parent_spec:
  name: "executions"
  url: "https://example.invalid/executions/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "doc-1"
---

# NN index

* [[Procedure Execution]]

# NN Procedure Execution

## NN Procedure Execution: doc-1
slug:: doc-1
procedure:: procedures/greeting_procedures_NN.md
def_rev:: V_1-0-0
params:: {"template":"catalog_demo@greeting","instance":"instance_demo@greeting-1"}
seq:: 1
state:: open

# NN Step Run

## NN Step Run: Capture
slug:: capture
status:: pending
attempt:: 0
`

let root

function write(rel, text) {
  const abs = join(root, ...rel.split('/'))
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, text, 'utf-8')
}

function modelOf(rel) {
  const abs = join(root, ...rel.split('/'))
  const content = require('node:fs').readFileSync(abs, 'utf-8')
  // The exporter reads parent_spec from the parsed frontmatter to classify a model.
  const fm = helper.parseKnowledge(content).frontmatter || {}
  return { filePath: abs, content, fm }
}

function exportRuns(rels) {
  const models = rels.map(modelOf)
  return collectProcedureRuns({
    root,
    models,
    payloadModels: models,
    wholeDomain: true,
    helper,
    compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
  })
}

describe('the exporter feeds the capture step its template', () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'nn-capture-'))
    write('kNNowledge/catalog_demo_NN.md', CATALOG)
    write('kNNowledge/instance_demo_NN.md', INSTANCE)
    write('kNNowledge/schema_demo_NN.md', SCHEMA)
    write('templates/greeting_template.md', 'Hola, {{display_name}}\n')
    write('procedures/greeting_procedures_NN.md', PROCEDURE)
    write('executions/doc-1/doc-1_executions_NN.md', RUN)
  })

  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('puts the template and instance on the run the console renders', () => {
    const graphs = exportRuns([
      'procedures/greeting_procedures_NN.md',
      'executions/doc-1/doc-1_executions_NN.md',
      'kNNowledge/catalog_demo_NN.md',
      'kNNowledge/instance_demo_NN.md',
      'kNNowledge/schema_demo_NN.md',
      'templates/greeting_template.md',
    ])
    const entry = graphs.find((g) => String(g.file).endsWith('greeting_procedures_NN.md'))
    assert.ok(entry, 'the procedure entry exists')
    const run = entry.runs.find((r) => r.id === 'doc-1')
    assert.ok(run, 'the run is exported')

    assert.ok(run.template, 'the run carries the template the capture step reads')
    assert.equal(run.template.instance, 'instance_demo@greeting-1')
    assert.deepEqual(run.template.placeholders, ['display_name'])
    assert.deepEqual(run.template.required, ['display_name'])
    assert.ok(run.template.fields.includes('display_name'))

    // The contract that matters: the shipped stepper turns that into a field to type in.
    const plan = stepper.captureFields(run)
    assert.notEqual(plan, null, 'the capture step offers its form')
    assert.equal(plan.element, 'instance_demo@greeting-1')
    assert.deepEqual(plan.filter, ['display_name'])
  })

  it('leaves the run without a template when the procedure names none', () => {
    write(
      'executions/doc-2/doc-2_executions_NN.md',
      RUN.replace('doc-1', 'doc-2').replace(
        /params:: .*/,
        'params:: {"instance":"instance_demo@greeting-1"}',
      ),
    )
    const graphs = exportRuns([
      'procedures/greeting_procedures_NN.md',
      'executions/doc-2/doc-2_executions_NN.md',
      'kNNowledge/catalog_demo_NN.md',
      'kNNowledge/instance_demo_NN.md',
      'kNNowledge/schema_demo_NN.md',
      'templates/greeting_template.md',
    ])
    const entry = graphs.find((g) => String(g.file).endsWith('greeting_procedures_NN.md'))
    const run = entry.runs.find((r) => r.id === 'doc-2')
    assert.equal(run.template, undefined, 'no template on the run')
    assert.equal(stepper.captureFields(run), null, 'so no form is offered')
  })
})
