import { describe, expect, it } from 'vitest'
import { chooseNext, foldRun, procedureGraph } from './index.js'
import type { RunModel } from './index.js'
import { parse } from './fixtures.js'

const model = (body: string) =>
  parse(`---
level: 3
knowledge_version: "V_0-1-0"
title: "g"
---

# NN Step

${body}`)

const graphOf = (body: string) => procedureGraph(model(body))
const codes = (g: ReturnType<typeof graphOf>) => g.diagnostics.map((d) => d.code)

/** Two outcomes that lead to the same step, plus one that leads elsewhere. */
const SHARED = `## NN Step: Resolve
slug:: resolve
step_type:: decision
next:: [credit → @check, correction → @check, reject → @close]

## NN Step: Check
slug:: check

## NN Step: Close
slug:: close
`

const atResolve: RunModel = {
  state: 'open',
  seq: 1,
  procedure: 'p',
  defRev: 'V_1-0-0',
  params: {},
  steps: { resolve: { status: 'active', attempt: 1, inputs: {} } },
  artifacts: {},
  inputs: {},
  attempts: {},
}

describe('several labelled edges to one target', () => {
  const g = graphOf(SHARED)
  const state = foldRun(g, atResolve, {})

  it('offers every edge with its own guard, even when two share a target', () => {
    expect(g.diagnostics).toEqual([])
    expect(state.allowedNext).toEqual([
      { to: 'check', guard: { kind: 'outcome', token: 'credit' } },
      { to: 'check', guard: { kind: 'outcome', token: 'correction' } },
      { to: 'close', guard: { kind: 'outcome', token: 'reject' } },
    ])
  })

  it.each(['credit', 'correction'])('the "%s" outcome selects the shared target', (outcome) => {
    expect(chooseNext(state.allowedNext, outcome)).toEqual({ ok: true, next: 'check' })
  })

  it('an outcome of the other edge still selects its own target', () => {
    expect(chooseNext(state.allowedNext, 'reject')).toEqual({ ok: true, next: 'close' })
  })

  it('an unknown outcome picks nothing', () => {
    const c = chooseNext(state.allowedNext, 'refund')
    expect(c.ok).toBe(false)
  })

  it('a named next holds when ANY edge to it matches the outcome', () => {
    expect(chooseNext(state.allowedNext, 'correction', 'check')).toEqual({
      ok: true,
      next: 'check',
    })
    expect(chooseNext(state.allowedNext, 'reject', 'check').ok).toBe(false)
  })

  it('every successor of a plain-target decision still resolves by token', () => {
    const plain = graphOf(`## NN Step: Pick
slug:: pick
step_type:: decision
next:: [bind → @a, export → @b]

## NN Step: A
slug:: a

## NN Step: B
slug:: b
`)
    const s = foldRun(plain, { ...atResolve, steps: { pick: atResolve.steps.resolve } }, {})
    expect(chooseNext(s.allowedNext, 'export')).toEqual({ ok: true, next: 'b' })
  })
})

describe('edges to one target that no outcome can tell apart', () => {
  it('warns about an edge written twice with the same label', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nstep_type:: decision\nnext:: [ok → @b, ok → @b, no → @c]\n\n## NN Step: B\nslug:: b\n\n## NN Step: C\nslug:: c\n',
    )
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'DUPLICATE_EDGE', severity: 'warning', step: 'a' }),
    )
    expect(codes(g)).not.toContain('AMBIGUOUS_BRANCH')
  })

  it('keeps warning when one outcome leads to two different targets', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nstep_type:: decision\nnext:: [ok → @b, ok → @c]\n\n## NN Step: B\nslug:: b\n\n## NN Step: C\nslug:: c\n',
    )
    expect(codes(g)).toContain('AMBIGUOUS_BRANCH')
    expect(codes(g)).not.toContain('DUPLICATE_EDGE')
  })

  it('stays quiet for distinct labels to one target', () => {
    expect(codes(graphOf(SHARED))).toEqual([])
  })
})
