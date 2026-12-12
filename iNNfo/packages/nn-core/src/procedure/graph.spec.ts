import { describe, expect, it } from 'vitest'
import { procedureGraph } from './index.js'
import { LOOP_MD, REVIEW_MD, parse } from './fixtures.js'

const model = (body: string) =>
  parse(`---
level: 3
knowledge_version: "V_0-1-0"
title: "g"
---

# NN Work

${body}`)

describe('procedureGraph', () => {
  it('reads steps, next targets, conditions, artifacts and producers from a parsed model', () => {
    const g = procedureGraph(parse(REVIEW_MD))
    expect(g.diagnostics).toEqual([])
    expect(g.defRev).toBe('V_1-0-0')
    expect(g.start).toBe('draft')
    expect(g.terminals.sort()).toEqual(['publish', 'rework'])
    expect(g.steps.review).toMatchObject({
      next: ['publish', 'rework'],
      executor: 'human',
      decision: 'Approve the draft?',
      inputs: ['draft-doc'],
    })
    expect(g.steps.draft.outputs).toEqual(['draft-doc']) // resolved by element name
    expect(g.steps.publish).toMatchObject({
      condition: 'outcome == approve',
      executor: 'engine',
      command: 'publish {draft}',
    })
    expect(g.artifacts['draft-doc']).toMatchObject({
      verify: 'file:draft.md',
      required: true,
      producers: ['draft'],
    })
  })

  it('accepts several targets written as one comma-separated string', () => {
    const g = procedureGraph(
      model(
        `## NN Work: A\nslug:: a\nnext:: [[b]], [[C step]]\n\n## NN Work: B\nslug:: b\n\n## NN Work: C step\nslug:: c\n`,
      ),
    )
    expect(g.steps.a.next).toEqual(['b', 'c'])
    expect(g.diagnostics).toEqual([])
  })

  it('reports an unknown next target', () => {
    const g = procedureGraph(model(`## NN Work: A\nslug:: a\nnext:: [[ghost]]\n`))
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'UNKNOWN_NEXT', step: 'a' }),
    )
    expect(g.steps.a.next).toEqual([])
  })

  it('reports a cycle and no start, without looping', () => {
    const g = procedureGraph(
      model(`## NN Work: A\nslug:: a\nnext:: [[b]]\n\n## NN Work: B\nslug:: b\nnext:: [[a]]\n`),
    )
    const codes = g.diagnostics.map((d) => d.code)
    expect(codes).toContain('CYCLE')
    expect(codes).toContain('NO_START')
    expect(g.start).toBeNull()
  })

  it('accepts a loop guarded by a decision branch, and reads its declared max_attempts', () => {
    const g = procedureGraph(parse(LOOP_MD))
    expect(g.diagnostics).toEqual([])
    expect(g.start).toBe('draft')
    expect(g.steps.redraft.next).toEqual(['review'])
    expect(g.steps.review.maxAttempts).toBe(2)
    expect(g.steps.draft.maxAttempts).toBeUndefined()
  })

  it('accepts a guarded loop back to the start step without losing the start', () => {
    const g = procedureGraph(
      model(
        `## NN Work: A
slug:: a
condition:: outcome == again
next:: [[b]]

` +
          `## NN Work: B
slug:: b
next:: [[a]], [[c]]

` +
          `## NN Work: C
slug:: c
condition:: outcome == done
`,
      ),
    )
    expect(g.diagnostics).toEqual([])
    expect(g.start).toBe('a')
  })

  it('reads a guarded loop of steps nested under the procedure header from its start', () => {
    const g = procedureGraph(
      parse(`---
level: 3
knowledge_version: "V_0-1-0"
title: "g"
---

# NN Procedure

## NN Procedure: Proc
slug:: proc

### NN Work: A
slug:: a
next:: [[b]]

### NN Work: B
slug:: b
next:: [[c]], [[d]]

### NN Work: C
slug:: c
condition:: outcome == ok

### NN Work: D
slug:: d
condition:: outcome == redo
next:: [[b]]
`),
    )
    expect(g.diagnostics).toEqual([])
    expect(g.start).toBe('a')
    expect(Object.keys(g.steps)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('still reports an unguarded cycle: a loop with no decision branch into it', () => {
    const g = procedureGraph(
      model(
        `## NN Work: A
slug:: a
next:: [[b]]

## NN Work: B
slug:: b
next:: [[c]]

` +
          `## NN Work: C
slug:: c
next:: [[b]]
`,
      ),
    )
    expect(g.diagnostics).toContainEqual(expect.objectContaining({ code: 'CYCLE' }))
  })

  it('reports several starts and a missing slug', () => {
    const g = procedureGraph(model(`## NN Work: A\nslug:: a\n\n## NN Work: Loose Step\n`))
    expect(g.diagnostics).toContainEqual(expect.objectContaining({ code: 'MULTIPLE_STARTS' }))
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'MISSING_SLUG', step: 'loose-step' }),
    )
    expect(g.start).toBeNull()
  })

  it('treats every Work as a step: a Work with children is no longer a container', () => {
    const g = procedureGraph(
      model(`## NN Work: Proc
slug:: proc
next:: [[a]]

## NN Work: A
slug:: a
parent:: [[proc]]
`),
    )
    expect(Object.keys(g.steps)).toEqual(['proc', 'a'])
    expect(g.start).toBe('proc')
  })

  it('reads the procedure a step calls, as a Procedure slug or as a procedure slot', () => {
    const g = procedureGraph(
      model(
        `## NN Work: Set up
slug:: set-up
call:: set-up-the-domain
next:: [[review]]

## NN Work: Review
slug:: review
call:: {post_step}
`,
      ),
    )
    expect(g.diagnostics).toEqual([])
    expect(g.steps['set-up'].call).toBe('set-up-the-domain')
    expect(g.steps.review.call).toBe('{post_step}')
    expect(g.slots).toEqual([])
  })

  // Issue #1502: a call names the called Procedure by its slug, never by its file.
  it('reports a call that names a file instead of a Procedure slug', () => {
    const g = procedureGraph(
      model(`## NN Work: Set up
slug:: set-up
call:: set_up_the_domain_procedures_NN.md
`),
    )
    expect(g.diagnostics.map((d) => d.code)).toEqual(['CALL_NOT_A_PROCEDURE_SLUG'])
    expect(g.diagnostics[0].step).toBe('set-up')
  })

  it('exposes the slug and name of the document Procedure element', () => {
    const g = procedureGraph(
      parse(`---
level: 3
knowledge_version: "V_0-1-0"
title: "p"
---

# NN Procedure
## NN Procedure: Review a draft
slug:: review-a-draft

### NN Work: Read
slug:: read
`),
    )
    expect(g.procedure).toEqual({ slug: 'review-a-draft', name: 'Review a draft' })
    expect(procedureGraph(model('## NN Work: A\nslug:: a\n')).procedure).toBeNull()
  })

  it('performs a step with no executor by an agent, whatever its tool says', () => {
    const g = procedureGraph(
      model(`## NN Work: A
slug:: a
tool:: console
next:: [[b]]

## NN Work: B
slug:: b
executor:: human
`),
    )
    expect(g.steps.a.executor).toBe('agent')
    expect(g.steps.b.executor).toBe('human')
  })

  it('defaults verify from kind and at when verify is omitted', () => {
    const g = procedureGraph(
      parse(`---
level: 3
knowledge_version: "V_0-1-0"
title: "defaults"
---

# NN Work
## NN Work: S1
slug:: s1
output:: @f1, @e1, @c1

# NN Artifact
## NN Artifact: File Art
slug:: f1
kind:: file
at:: staging/{slug}.md

## NN Artifact: Element Art
slug:: e1
kind:: element
at:: @model:element

## NN Artifact: Changeset Art
slug:: c1
kind:: changeset
`),
    )
    expect(g.artifacts['f1']).toMatchObject({
      kind: 'file',
      at: 'staging/{slug}.md',
      verify: 'file:staging/{slug}.md',
    })
    expect(g.artifacts['e1']).toMatchObject({
      kind: 'element',
      at: '@model:element',
      verify: 'element:@model:element',
    })
    expect(g.artifacts['c1']).toMatchObject({
      kind: 'changeset',
      verify: 'applied',
    })
  })
})

describe('milestone and discretionary rules', () => {
  const step = (body: string) => procedureGraph(model(body))

  it('refuses an event that carries an output', () => {
    const g = step(
      '## NN Work: A\nslug:: a\nstep_type:: event\ncondition:: [[x]] validated\noutput:: @x',
    )
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'EVENT_IS_TASK', step: 'a' }),
    )
  })

  it('refuses an event with an explicit default executor, which the hole let through', () => {
    const g = step(
      '## NN Work: A\nslug:: a\nstep_type:: event\ncondition:: [[x]] validated\nexecutor:: agent\ntool:: console',
    )
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'EVENT_IS_TASK', step: 'a' }),
    )
  })

  it('refuses an event whose condition is prose', () => {
    const g = step(
      '## NN Work: A\nslug:: a\nstep_type:: event\ncondition:: RACI matrix complete and reviewed',
    )
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'EVENT_NEEDS_JUDGE', step: 'a' }),
    )
  })

  it('accepts a milestone over a validated artifact', () => {
    const g = step(
      '## NN Work: A\nslug:: a\nstep_type:: event\ncondition:: [[x]] validated\n\n# NN Artifact\n## NN Artifact: X\nslug:: x',
    )
    expect(g.diagnostics.map((d) => d.code)).not.toContain('EVENT_IS_TASK')
    expect(g.diagnostics.map((d) => d.code)).not.toContain('EVENT_NEEDS_JUDGE')
  })

  it('warns on a prose condition but does not error', () => {
    const g = step('## NN Work: A\nslug:: a\ncondition:: RACI matrix complete and reviewed')
    const d = g.diagnostics.find((x) => x.step === 'a')
    expect(d).toMatchObject({ code: 'PROSE_CONDITION', severity: 'warning' })
  })

  it('warns when a decision has no evaluable target', () => {
    const g = step(
      '## NN Work: A\nslug:: a\nstep_type:: decision\nnext:: [[b]], [[c]]\n\n## NN Work: B\nslug:: b\ncondition:: looks good\n\n## NN Work: C\nslug:: c\ncondition:: looks bad',
    )
    expect(g.diagnostics.map((d) => d.code)).toContain('PROSE_DEPENDENTS')
  })

  it('warns when two targets accept the same outcome', () => {
    const g = step(
      '## NN Work: A\nslug:: a\nstep_type:: decision\nnext:: [[b]], [[c]]\n\n## NN Work: B\nslug:: b\ncondition:: outcome == approve\n\n## NN Work: C\nslug:: c\ncondition:: outcome == approve',
    )
    expect(g.diagnostics.map((d) => d.code)).toContain('AMBIGUOUS_BRANCH')
  })
})
