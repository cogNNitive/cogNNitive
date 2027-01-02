import { describe, expect, it } from 'vitest'
import { parseKnowledge } from '../parser/index.js'
import { procedureGraph } from './graph.js'
import { chooseRule, durationMs, listItems } from './objects.js'
import type { ExpressionReader } from '../objects/conditions.js'

const HIRE = `---
level: 3
knowledge_version: "V_0-1-0"
title: "Hire a client"
---

# NN Procedure

## NN Procedure: Hire a client
slug:: hire-a-client
short_name:: Hire a client
receives:: [client: Client]
creates:: [contract: Contract]

### NN Step: Write the contract
slug:: write
input:: @client
output:: @contract draft
next:: @generate

### NN Step: Generate the document
slug:: generate
executor:: engine
input:: @contract draft
output:: @contract.document
next:: @review

### NN Step: Review
slug:: review
step_type:: decision
executor:: human
deadline:: 14d
input:: [@contract draft, @contract.document]
output:: [approve → @contract revised, change → @contract draft]
next:: [approve → @large-amount, change → @write]

### NN Step: Large amount?
slug:: large-amount
step_type:: decision
executor:: engine
next:: [contract.amount > 10000 → @authorize, else → @send]

### NN Step: Authorize
slug:: authorize
result:: authorization.md
next:: @send

### NN Step: Send
slug:: send
input:: @contract revised
`

const graphOf = (text: string) => procedureGraph(parseKnowledge(text))
const codes = (text: string) =>
  graphOf(text)
    .diagnostics.filter((d) => d.severity === 'error')
    .map((d) => d.code)

describe('a procedure over objects', () => {
  it('reads the contract example without a diagnostic', () => {
    const graph = graphOf(HIRE)
    expect(graph.diagnostics).toEqual([])
    expect(graph.objects).toEqual({
      client: { name: 'client', concept: 'Client', mode: 'receives' },
      contract: { name: 'contract', concept: 'Contract', mode: 'creates' },
    })
    expect(graph.slots).toEqual([])
    expect(graph.inputs.artifacts).toEqual([])
  })

  it('reads states, fields and labelled outputs', () => {
    const { steps } = graphOf(HIRE)
    expect(steps['generate']!.reads).toEqual([{ object: 'contract', state: 'draft' }])
    expect(steps['generate']!.writes).toEqual([{ object: 'contract', field: 'document' }])
    expect(steps['review']!.writes).toEqual([
      { object: 'contract', state: 'revised', outcome: 'approve' },
      { object: 'contract', state: 'draft', outcome: 'change' },
    ])
    expect(steps['review']!.deadlineMs).toBe(14 * 86_400_000)
    expect(steps['authorize']!.result).toBe('authorization.md')
  })

  it('tries the rules in order and ends in else', () => {
    const rules = graphOf(HIRE).steps['large-amount']!.rules!
    const reader = (amount: string): ExpressionReader => ({
      field: () => amount,
      artifact: () => undefined,
      parts: () => [],
    })
    expect(chooseRule(rules, () => reader('12000'))!.to).toBe('authorize')
    expect(chooseRule(rules, () => reader('90'))!.to).toBe('send')
    expect(rules[1]!.label).toBe('else')
  })

  it('leaves a procedure without them as it was', () => {
    const graph = graphOf(`# NN Procedure

## NN Procedure: Old
slug:: old
short_name:: Old

### NN Step: One
slug:: one
input:: sources/brief.md
output:: @note

# NN Artifact

## NN Artifact: Note
slug:: note
kind:: file
at:: notes/note.md
`)
    expect(graph).not.toHaveProperty('objects')
    for (const key of ['reads', 'writes', 'resultsRead', 'result', 'rules', 'deadlineMs'])
      expect(graph.steps['one']).not.toHaveProperty(key)
    expect(graph.steps['one']!.inputs).toEqual(['sources/brief.md'])
  })

  it.each([
    ['a malformed declaration', 'creates:: [contract: Contract]', 'creates:: [contract]'],
    ['a name used twice', 'creates:: [contract: Contract]', 'creates:: [client: Contract]'],
    ['a name a step has', 'receives:: [client: Client]', 'receives:: [send: Client]'],
  ])('refuses %s', (_name, from, to) => {
    expect(codes(HIRE.replace(from, to))).toContain('INVALID_OBJECT_DECL')
  })

  it.each([
    [
      'an object nobody declared',
      'input:: @client\n',
      'input:: @supplier active\n',
      'UNKNOWN_OBJECT',
    ],
    ['a rule without else', 'else → @send', 'contract.amount <= 10000 → @send', 'INVALID_RULE'],
    ['a rule over no object', 'contract.amount >', 'amount >', 'INVALID_RULE'],
    [
      'a result no step declares',
      'input:: @contract revised',
      'input:: @write.result',
      'UNKNOWN_RESULT',
    ],
    ['a deadline that is not a duration', 'deadline:: 14d', 'deadline:: soon', 'INVALID_DEADLINE'],
    [
      'an output for an outcome with no edge',
      '[approve → @contract revised',
      '[accept → @contract revised',
      'INVALID_OUTPUT_LABEL',
    ],
    [
      'a created object no step writes',
      'creates:: [contract: Contract]',
      'creates:: [contract: Contract, memo: Memo]',
      'OBJECT_NOT_CREATED',
    ],
    [
      'a result that is not on every path',
      'input:: @contract revised',
      'input:: @authorize.result',
      'INPUT_NOT_ALWAYS_PRODUCED',
    ],
  ])('refuses %s', (_name, from, to, code) => {
    expect(HIRE).toContain(from)
    expect(codes(HIRE.replace(from, to))).toContain(code)
  })
})

describe('the small readers', () => {
  it('keeps a comma inside quotes', () => {
    expect(listItems('[a.city = "Vigo, ES" → @x, else → @y]')).toEqual([
      'a.city = "Vigo, ES" → @x',
      'else → @y',
    ])
  })

  it('reads hours, days and weeks', () => {
    expect([durationMs('36h'), durationMs('2w'), durationMs('0d'), durationMs('1y')]).toEqual([
      129_600_000,
      1_209_600_000,
      undefined,
      undefined,
    ])
  })
})
