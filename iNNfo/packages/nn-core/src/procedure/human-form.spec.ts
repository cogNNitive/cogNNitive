import { describe, expect, it } from 'vitest'
import { procedureGraph } from './index.js'
import { parse } from './fixtures.js'

const graphOf = (steps: string, artifacts = '') =>
  procedureGraph(
    parse(`---
level: 3
knowledge_version: "V_0-1-0"
title: "g"
---

# NN Step

${steps}
${artifacts}`),
  )

const lint = (g: ReturnType<typeof graphOf>) =>
  g.diagnostics.filter((d) => d.code === 'HUMAN_STEP_WITHOUT_FORM')

const ELEMENT = `
# NN Artifact

## NN Artifact: Facts
slug:: facts
kind:: element
at:: invoice@facts
`

describe('HUMAN_STEP_WITHOUT_FORM: a person is asked for data the step cannot collect', () => {
  it('warns when a person step asks to enter data and declares no output or fills', () => {
    const g = graphOf(
      '## NN Step: Intake\nslug:: intake\nexecutor:: human\nEnter the invoice number and the gross amount.\n',
    )
    expect(lint(g)).toEqual([expect.objectContaining({ severity: 'warning', step: 'intake' })])
  })

  it.each([
    ['fill in the form', 'Fill in the supplier decision.'],
    ['choose', 'Choose the supplier you prefer.'],
    ['upload', 'Upload the travel receipts.'],
  ])('reads the %s wording', (_label, prose) => {
    const g = graphOf(`## NN Step: A\nslug:: a\nexecutor:: human\n${prose}\n`)
    expect(lint(g)).toHaveLength(1)
  })

  it('is quiet when the step declares an output', () => {
    const g = graphOf(
      '## NN Step: Intake\nslug:: intake\nexecutor:: human\noutput:: @facts\nEnter the invoice number.\n',
      ELEMENT,
    )
    expect(lint(g)).toEqual([])
  })

  it('is quiet when the step fills element fields', () => {
    const g = graphOf(
      '## NN Step: Intake\nslug:: intake\nexecutor:: human\noutput:: @facts\nfills:: @facts.number\nEnter the invoice number.\n',
      ELEMENT,
    )
    expect(lint(g)).toEqual([])
  })

  it('is quiet for a person step that only confirms or reviews', () => {
    const g = graphOf(
      '## NN Step: Confirm\nslug:: confirm\nexecutor:: human\nConfirm the extraction and return it to the caller.\n',
    )
    expect(lint(g)).toEqual([])
  })

  it('is quiet for a decision whose choice is an outcome label', () => {
    const g = graphOf(
      '## NN Step: Pick\nslug:: pick\nstep_type:: decision\nexecutor:: human\nnext:: [yes → @a, no → @b]\nChoose one of the two.\n\n## NN Step: A\nslug:: a\n\n## NN Step: B\nslug:: b\n',
    )
    expect(lint(g)).toEqual([])
  })

  it('is quiet when the person step calls a procedure that collects the data', () => {
    const g = graphOf(
      '## NN Step: Intake\nslug:: intake\nexecutor:: human\ncall:: other\nEnter the invoice number in the called procedure.\n',
    )
    expect(lint(g)).toEqual([])
  })

  it('is quiet for an agent step with the same prose', () => {
    const g = graphOf(
      '## NN Step: Intake\nslug:: intake\nexecutor:: agent\nEnter the invoice number and the gross amount.\n',
    )
    expect(lint(g)).toEqual([])
  })

  it('does not match a verb inside another word', () => {
    const g = graphOf(
      '## NN Step: Check\nslug:: check\nexecutor:: human\nReview the picked and edited rows.\n',
    )
    expect(lint(g)).toEqual([])
  })
})

describe('HUMAN_STEP_WITHOUT_FORM: a choice worded in the prose but not modelled as edges', () => {
  it.each([
    ['record', 'Record ready, reject, or return for correction.'],
    ['confirm or request', 'Confirm arithmetic or request correction; return outcome to caller.'],
    ['approve', 'Approve, reject, or return the eligible amount for correction.'],
    ['decide', 'Decide ready, reject, or return for correction.'],
  ])('warns on the %s wording when no edge carries the outcome', (_label, prose) => {
    const g = graphOf(`## NN Step: A\nslug:: a\nexecutor:: human\n${prose}\n`)
    expect(lint(g)).toEqual([expect.objectContaining({ severity: 'warning', step: 'a' })])
  })

  it('warns on a choice even when the step calls a procedure: the call returns no outcome', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nexecutor:: human\ncall:: other\nApprove, reject, or return the claim.\n',
    )
    expect(lint(g)).toHaveLength(1)
  })

  it('names the labelled-edge fix in the message', () => {
    const g = graphOf('## NN Step: A\nslug:: a\nexecutor:: human\nApprove or reject the claim.\n')
    expect(lint(g)[0]?.detail).toContain('next:: [')
  })

  it('is quiet once the choice is labelled edges', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nstep_type:: decision\nexecutor:: human\nnext:: [ready → @b, reject → @b, return → @b]\nRecord ready, reject, or return for correction.\n\n## NN Step: B\nslug:: b\n',
    )
    expect(lint(g)).toEqual([])
  })

  it.each([
    ['record the approval', 'Record approval and finish the run, or record action: fail.'],
    ['return to the caller', 'Confirm or correct the totals and return to the caller.'],
    ['record a draft', 'Change a field value or leave a comment to record a draft.'],
  ])('is quiet for %s: that is work, not a choice', (_label, prose) => {
    const g = graphOf(`## NN Step: A\nslug:: a\nexecutor:: human\n${prose}\n`)
    expect(lint(g)).toEqual([])
  })

  it('is quiet for a verb with no alternative: nothing is chosen', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nexecutor:: human\nConfirm the extraction and return it to the caller.\n',
    )
    expect(lint(g)).toEqual([])
  })

  it('is quiet for an agent step with the same wording', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nexecutor:: agent\nRecord ready, reject, or return for correction.\n',
    )
    expect(lint(g)).toEqual([])
  })

  it('is quiet when the step declares an output', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nexecutor:: human\noutput:: @facts\nApprove or reject the claim.\n',
      ELEMENT,
    )
    expect(lint(g)).toEqual([])
  })
})
