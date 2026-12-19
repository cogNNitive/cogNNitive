import { describe, expect, it } from 'vitest'
import { procedureGraph, transitionsOf } from './index.js'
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

describe('labelled next: branches are declared on the decision step', () => {
  const BRANCH = `## NN Step: Pick
slug:: pick
step_type:: decision
decision:: bind or export?
next:: [bind → @bind-it, export -> @export-it]

## NN Step: Bind it
slug:: bind-it

## NN Step: Export it
slug:: export-it
`

  it('reads an outcome label before the arrow, with either arrow spelling', () => {
    const g = graphOf(BRANCH)
    expect(g.diagnostics).toEqual([])
    expect(g.steps.pick.next).toEqual(['bind-it', 'export-it'])
    expect(g.steps.pick.edges).toEqual([
      { to: 'bind-it', guard: { kind: 'outcome', token: 'bind' } },
      { to: 'export-it', guard: { kind: 'outcome', token: 'export' } },
    ])
  })

  it('keeps a single unlabelled successor as a plain next', () => {
    const g = graphOf('## NN Step: A\nslug:: a\nnext:: @b\n\n## NN Step: B\nslug:: b\n')
    expect(g.diagnostics).toEqual([])
    expect(g.steps.a.edges).toEqual([{ to: 'b', guard: { kind: 'none' } }])
  })

  it('reads an artifact guard as an edge label', () => {
    const g = graphOf(
      '## NN Step: Build\nslug:: build\noutput:: @x\nnext:: [@x validated → @done]\n\n## NN Step: Done\nslug:: done\n\n# NN Artifact\n## NN Artifact: X\nslug:: x\n',
    )
    expect(g.diagnostics).toEqual([])
    expect(g.steps.build.edges).toEqual([
      { to: 'done', guard: { kind: 'artifact', artifact: 'x' } },
    ])
  })

  it('offers each branch with its own guard from the source step', () => {
    const g = graphOf(BRANCH)
    expect(transitionsOf(g, 'pick', {})).toEqual([
      { to: 'bind-it', guard: { kind: 'outcome', token: 'bind' } },
      { to: 'export-it', guard: { kind: 'outcome', token: 'export' } },
    ])
  })

  it('treats a loop as guarded when its back-edge carries a label', () => {
    const g = graphOf(
      `## NN Step: A
slug:: a
next:: @b

## NN Step: B
slug:: b
step_type:: decision
next:: [again → @a, done → @c]

## NN Step: C
slug:: c
`,
    )
    expect(g.diagnostics).toEqual([])
    expect(g.backEdges).toEqual(['b>a'])
    expect(g.start).toBe('a')
  })

  it('rejects a label that is neither an outcome token nor an artifact guard', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nnext:: [the draft is good → @b, bad → @c]\n\n## NN Step: B\nslug:: b\n\n## NN Step: C\nslug:: c\n',
    )
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'INVALID_EDGE_LABEL', severity: 'error', step: 'a' }),
    )
  })
})

describe('condition:: is gone: a clear error with the fix', () => {
  it('names the source step to edit for an outcome condition', () => {
    const g = graphOf(
      `## NN Step: Pick
slug:: pick
next:: [[a]], [[b]]

## NN Step: A
slug:: a
condition:: outcome == bind

## NN Step: B
slug:: b
condition:: outcome == export
`,
    )
    const d = g.diagnostics.find((x) => x.code === 'CONDITION_REMOVED' && x.step === 'a')
    expect(d).toMatchObject({ severity: 'error' })
    expect(d!.detail).toContain('next:: [bind → @a')
    expect(d!.detail).toContain('"pick"')
  })

  it('points a validated-artifact condition at input::', () => {
    const g = graphOf('## NN Step: A\nslug:: a\nstep_type:: event\ncondition:: [[x]] validated\n')
    const d = g.diagnostics.find((x) => x.code === 'CONDITION_REMOVED')
    expect(d!.detail).toContain('input:: @x')
  })

  it('points a prose condition at the step body', () => {
    const g = graphOf('## NN Step: A\nslug:: a\ncondition:: RACI matrix complete\n')
    const d = g.diagnostics.find((x) => x.code === 'CONDITION_REMOVED')
    expect(d!.detail).toContain('body')
  })

  it('no longer reports the prose-condition rules', () => {
    const g = graphOf('## NN Step: A\nslug:: a\ncondition:: RACI matrix complete\n')
    for (const retired of ['PROSE_CONDITION', 'PROSE_DEPENDENTS', 'EVENT_NEEDS_JUDGE'])
      expect(codes(g)).not.toContain(retired)
  })
})

describe('design lints', () => {
  it('refuses a decision with several successors and no labels', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nstep_type:: decision\nnext:: [@b, @c]\n\n## NN Step: B\nslug:: b\n\n## NN Step: C\nslug:: c\n',
    )
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'UNLABELLED_BRANCH', severity: 'error', step: 'a' }),
    )
  })

  it('refuses a partly labelled branch', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nnext:: [ok → @b, @c]\n\n## NN Step: B\nslug:: b\n\n## NN Step: C\nslug:: c\n',
    )
    expect(codes(g)).toContain('UNLABELLED_BRANCH')
  })

  describe('HUMAN_ARTIFACT_BRANCH', () => {
    const tail =
      '\n\n## NN Step: B\nslug:: b\n\n## NN Step: C\nslug:: c\n\n# NN Artifact\n## NN Artifact: X\nslug:: x\n\n## NN Artifact: Y\nslug:: y\n'
    const step = (head: string, next: string) =>
      `## NN Step: A\nslug:: a\n${head}output:: [@x, @y]\nnext:: ${next}${tail}`

    it('refuses a human step that branches on artifact guards', () => {
      const g = graphOf(step('executor:: human\n', '[@x validated → @b, @y validated → @c]'))
      const d = g.diagnostics.find((x) => x.code === 'HUMAN_ARTIFACT_BRANCH')
      expect(d).toMatchObject({ severity: 'error', step: 'a' })
      expect(d!.detail).toContain('next:: [@<artifact> validated → @<step>')
    })

    it('allows an agent step with the same artifact guards', () => {
      const g = graphOf(step('executor:: agent\n', '[@x validated → @b, @y validated → @c]'))
      expect(codes(g)).not.toContain('HUMAN_ARTIFACT_BRANCH')
    })

    it('allows a human step whose branches are outcomes', () => {
      const g = graphOf(step('executor:: human\n', '[yes → @b, no → @c]'))
      expect(codes(g)).not.toContain('HUMAN_ARTIFACT_BRANCH')
    })
  })

  it('warns when two edges of one step accept the same outcome', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nstep_type:: decision\nnext:: [ok → @b, ok → @c]\n\n## NN Step: B\nslug:: b\n\n## NN Step: C\nslug:: c\n',
    )
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'AMBIGUOUS_BRANCH', severity: 'warning' }),
    )
  })

  it('warns when an engine step maps exit codes but none produces a label', () => {
    const g = graphOf(
      `## NN Step: Run
slug:: run
executor:: engine
command:: do-it
exit_codes:: {"3": "retry"}
next:: [retry → @run-again, ok → @fin]

## NN Step: Run again
slug:: run-again

## NN Step: Fin
slug:: fin
`,
    )
    const bad = g.diagnostics.filter((d) => d.code === 'UNPRODUCIBLE_LABEL')
    expect(bad).toHaveLength(1)
    expect(bad[0]).toMatchObject({ severity: 'warning', step: 'run' })
    expect(bad[0]!.detail).toContain('"ok"')
  })

  it('accepts an engine label an explicit outcome can take when no exit code is mapped', () => {
    const g = graphOf(
      '## NN Step: Run\nslug:: run\nexecutor:: engine\ncommand:: do-it\nnext:: [ok → @a, bad → @b]\n\n## NN Step: A\nslug:: a\n\n## NN Step: B\nslug:: b\n',
    )
    expect(codes(g)).not.toContain('UNPRODUCIBLE_LABEL')
  })

  it('refuses an engine label that names a stop, not an outcome', () => {
    const g = graphOf(
      '## NN Step: Run\nslug:: run\nexecutor:: engine\ncommand:: do-it\nexit_codes:: {"4": "waiting"}\nnext:: [waiting → @a, ok → @b]\n\n## NN Step: A\nslug:: a\n\n## NN Step: B\nslug:: b\n',
    )
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'UNPRODUCIBLE_LABEL', severity: 'error', step: 'run' }),
    )
  })

  it('refuses an artifact label whose artifact no step produces', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nnext:: [@ghost validated → @b]\n\n## NN Step: B\nslug:: b\n',
    )
    expect(codes(g)).toContain('UNPRODUCIBLE_LABEL')
  })

  it('flags an input not produced on every path that reaches the step', () => {
    const g = graphOf(
      `## NN Step: Pick
slug:: pick
step_type:: decision
next:: [bind → @bind-it, export → @export-it]

## NN Step: Bind it
slug:: bind-it
output:: @profile
next:: @use

## NN Step: Export it
slug:: export-it
next:: @use

## NN Step: Use
slug:: use
input:: @profile

# NN Artifact
## NN Artifact: Profile
slug:: profile
`,
    )
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'INPUT_NOT_ALWAYS_PRODUCED', step: 'use' }),
    )
  })

  it('accepts an input every path produces', () => {
    const g = graphOf(
      `## NN Step: Pick
slug:: pick
step_type:: decision
next:: [bind → @bind-it, export → @export-it]

## NN Step: Bind it
slug:: bind-it
output:: @profile
next:: @use

## NN Step: Export it
slug:: export-it
output:: @profile
next:: @use

## NN Step: Use
slug:: use
input:: @profile

# NN Artifact
## NN Artifact: Profile
slug:: profile
kind:: element
at:: m@profile
`,
    )
    expect(codes(g)).not.toContain('INPUT_NOT_ALWAYS_PRODUCED')
  })

  it('flags an input that only a later step produces', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\ninput:: @x\nnext:: @b\n\n## NN Step: B\nslug:: b\noutput:: @x\n\n# NN Artifact\n## NN Artifact: X\nslug:: x\n',
    )
    expect(codes(g)).toContain('INPUT_NOT_ALWAYS_PRODUCED')
  })

  it('warns on a duplicated field line in one step', () => {
    const g = graphOf(
      '## NN Step: A\nslug:: a\nstep_type:: decision\ndecision:: first?\ndecision:: second?\n',
    )
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'DUPLICATE_FIELD', severity: 'warning', step: 'a' }),
    )
    expect(g.diagnostics.find((d) => d.code === 'DUPLICATE_FIELD')!.detail).toContain('decision')
  })

  it('warns when a file artifact is the output of three steps, and hints at an element', () => {
    const g = graphOf(
      `## NN Step: A
slug:: a
output:: @profile
next:: @b

## NN Step: B
slug:: b
output:: @profile
next:: @c

## NN Step: C
slug:: c
output:: @profile

# NN Artifact
## NN Artifact: Profile
slug:: profile
kind:: file
at:: profile.json
`,
    )
    const d = g.diagnostics.find((x) => x.code === 'FILE_ARTIFACT_MANY_WRITERS')
    expect(d).toMatchObject({ severity: 'warning' })
    expect(d!.detail).toContain('fills::')
  })

  it('does not warn for an element written by three steps', () => {
    const g = graphOf(
      `## NN Step: A
slug:: a
output:: @profile
next:: @b

## NN Step: B
slug:: b
output:: @profile
next:: @c

## NN Step: C
slug:: c
output:: @profile

# NN Artifact
## NN Artifact: Profile
slug:: profile
kind:: element
at:: m@profile
`,
    )
    expect(codes(g)).not.toContain('FILE_ARTIFACT_MANY_WRITERS')
  })
})

describe('fills: the fields of an element artifact a step completes', () => {
  const FILLS = (kind: string, outputLine = 'output:: @profile') => `## NN Step: Ask
slug:: ask
${outputLine}
fills:: @profile.account, @profile.query

# NN Artifact
## NN Artifact: Profile
slug:: profile
kind:: ${kind}
at:: m@profile
`

  it('reads the artifact and field of every fill', () => {
    const g = graphOf(FILLS('element'))
    expect(g.diagnostics).toEqual([])
    expect(g.steps.ask.fills).toEqual([
      { artifact: 'profile', field: 'account' },
      { artifact: 'profile', field: 'query' },
    ])
  })

  it('refuses a fill that points at a non-element artifact', () => {
    const g = graphOf(FILLS('file'))
    expect(g.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'INVALID_FILLS', severity: 'error', step: 'ask' }),
    )
  })

  it('refuses a fill that points at an artifact the step does not output', () => {
    const g = graphOf(FILLS('element', 'output:: @other'))
    const d = g.diagnostics.filter((x) => x.code === 'INVALID_FILLS')
    expect(d.length).toBeGreaterThan(0)
    expect(d[0]!.detail).toContain('output')
  })

  it('refuses a malformed fill', () => {
    const g = graphOf(
      '## NN Step: Ask\nslug:: ask\noutput:: @profile\nfills:: @profile\n\n# NN Artifact\n## NN Artifact: Profile\nslug:: profile\nkind:: element\nat:: m@profile\n',
    )
    expect(codes(g)).toContain('INVALID_FILLS')
  })
})

describe('input availability: a step that revises its own artifact', () => {
  it('does not flag a step that reads and writes the same artifact', () => {
    const g = graphOf(
      '## NN Step: Declare\nslug:: declare\ninput:: @root\noutput:: @root\n\n# NN Artifact\n## NN Artifact: Root\nslug:: root\n',
    )
    expect(codes(g)).not.toContain('INPUT_NOT_ALWAYS_PRODUCED')
  })
})
