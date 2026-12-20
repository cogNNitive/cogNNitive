import { describe, expect, it } from 'vitest'
import { foldRun, procedureGraph } from './index.js'
import type { RunModel, StepRow } from './index.js'
import { parse } from './fixtures.js'

const header = `---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Caption fixture"
---
`

const stepsAndArtifacts = `
# NN Step

## NN Step: Draft
slug:: draft
step_type:: task
executor:: agent
next:: [[review]]
output:: [[Draft Doc]]

## NN Step: Review
slug:: review
step_type:: decision
executor:: human
decision:: Approve the draft?
input:: [[draft-doc]]
next:: [approve → @publish, decline → @rework]

## NN Step: Publish
slug:: publish
step_type:: task
executor:: agent
input:: [[draft-doc]]
output:: [[published]]

## NN Step: Rework
slug:: rework
step_type:: task
executor:: agent

# NN Artifact

## NN Artifact: Draft Doc
slug:: draft-doc
verify:: file:draft.md
__ARTIFACT_CAPTION__

## NN Artifact: Published
slug:: published
verify:: file:out/draft.html
`

const CAPTION_MD = `${header}
# NN Procedure

## NN Procedure: Review a Draft
slug:: review-a-draft
short_name:: Review a draft
caption:: Review draft for {{person}} — {{run}} (from {{caller_step}})
${stepsAndArtifacts.replace('__ARTIFACT_CAPTION__', 'caption:: Draft for {{person}}: {{value}}')}`

const PLAIN_MD = `${header}
# NN Procedure

## NN Procedure: Review a Draft
slug:: review-a-draft
short_name:: Review a draft
${stepsAndArtifacts.replace('__ARTIFACT_CAPTION__', '')}`

const BROKEN_MD = `${header}
# NN Procedure

## NN Procedure: Review a Draft
slug:: review-a-draft
short_name:: Review a draft
caption:: {{#person}}unclosed
${stepsAndArtifacts.replace('__ARTIFACT_CAPTION__', '')}`

const step = (over: Partial<StepRow> = {}): StepRow => ({
  status: 'pending',
  attempt: 0,
  inputs: {},
  ...over,
})

function run(over: Partial<RunModel> = {}): RunModel {
  return {
    state: 'open',
    seq: 1,
    procedure: 'review',
    defRev: 'V_1-0-0',
    params: { person: 'lucas' },
    caller: 'e2e-bootstrap@register-curator',
    steps: {
      draft: step({ status: 'done', attempt: 1 }),
      review: step({ status: 'waiting', attempt: 1, inputs: { 'draft-doc': 'd1' } }),
    },
    artifacts: {
      'draft-doc': {
        kind: 'file',
        status: 'validated',
        rev: 'd1',
        value: 'draft.md',
        step: 'draft',
      },
    },
    inputs: {},
    attempts: {},
    ...over,
  }
}

describe('derived run caption', () => {
  it('renders the procedure caption template over the run context', () => {
    const graph = procedureGraph(parse(CAPTION_MD))
    const s = foldRun(graph, run(), { defRev: 'V_1-0-0', runId: 'e2e-curator' })
    expect(s.caption).toBe('Review draft for lucas — e2e-curator (from register-curator)')
  })

  it('renders an artifact caption template over the run and artifact context', () => {
    const graph = procedureGraph(parse(CAPTION_MD))
    const s = foldRun(graph, run(), { defRev: 'V_1-0-0', runId: 'e2e-curator' })
    expect(s.artifacts['draft-doc'].caption).toBe('Draft for lucas: draft.md')
    expect(s.artifacts['published'].caption).toBe('Published')
  })

  it('falls back to short_name and the artifact name without a caption template', () => {
    const graph = procedureGraph(parse(PLAIN_MD))
    const s = foldRun(graph, run(), { defRev: 'V_1-0-0', runId: 'e2e-curator' })
    expect(s.caption).toBe('Review a draft')
    expect(s.artifacts['draft-doc'].caption).toBe('Draft Doc')
  })

  it('falls back to short_name when the caption template is malformed', () => {
    const graph = procedureGraph(parse(BROKEN_MD))
    const s = foldRun(graph, run(), { defRev: 'V_1-0-0', runId: 'e2e-curator' })
    expect(s.caption).toBe('Review a draft')
  })

  it('leaves the stored run and graph unchanged', () => {
    const graph = procedureGraph(parse(CAPTION_MD))
    const model = run()
    const runBefore = JSON.stringify(model)
    const graphBefore = JSON.stringify(graph)
    foldRun(graph, model, { defRev: 'V_1-0-0', runId: 'e2e-curator' })
    expect(JSON.stringify(model)).toBe(runBefore)
    expect(JSON.stringify(graph)).toBe(graphBefore)
    expect(model).not.toHaveProperty('caption')
  })
})
