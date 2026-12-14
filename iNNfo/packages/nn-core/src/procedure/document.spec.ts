import { describe, expect, it } from 'vitest'
import { procedureDocumentDiagnostics } from './index.js'
import { parse } from './fixtures.js'

const doc = (body: string) =>
  parse(`---
level: 3
knowledge_version: "V_0-1-0"
title: "d"
---

${body}`)

describe('procedureDocumentDiagnostics', () => {
  it('accepts one Procedure header with every Step nested under it', () => {
    const d = procedureDocumentDiagnostics(
      doc(`# NN Procedure

## NN Procedure: Review a Draft
slug:: review-a-draft
summary:: Reviews one draft.

### NN Step: Draft
slug:: draft
next:: [[review]]

### NN Step: Review
slug:: review
`),
    )
    expect(d).toEqual([])
  })

  it('accepts a declared procedure: a header with no steps', () => {
    expect(
      procedureDocumentDiagnostics(doc(`# NN Procedure\n\n## NN Procedure: RFP\nslug:: rfp\n`)),
    ).toEqual([])
  })

  it('rejects a document with no Procedure header', () => {
    const d = procedureDocumentDiagnostics(doc(`# NN Step\n\n## NN Step: A\nslug:: a\n`))
    expect(d).toContainEqual(expect.objectContaining({ code: 'PROCEDURE_HEADER_COUNT' }))
  })

  it('rejects a document with two Procedure headers', () => {
    const d = procedureDocumentDiagnostics(
      doc(`# NN Procedure\n\n## NN Procedure: A\nslug:: a\n\n## NN Procedure: B\nslug:: b\n`),
    )
    expect(d).toContainEqual(
      expect.objectContaining({ code: 'PROCEDURE_HEADER_COUNT', severity: 'error' }),
    )
  })

  it('rejects a Step that is not nested under the Procedure header', () => {
    const d = procedureDocumentDiagnostics(
      doc(`# NN Procedure

## NN Procedure: P
slug:: p

# NN Step

## NN Step: Loose
slug:: loose
`),
    )
    expect(d).toContainEqual(
      expect.objectContaining({ code: 'STEP_NOT_UNDER_PROCEDURE', step: 'loose' }),
    )
  })

  it('flags a legacy Work procedure with an actionable LEGACY_WORK_STEP diagnostic', () => {
    const d = procedureDocumentDiagnostics(
      doc(`# NN Procedure

## NN Procedure: P
slug:: p

### NN Work: Legacy Step
slug:: legacy-step
`),
    )
    expect(d).toContainEqual(
      expect.objectContaining({
        code: 'LEGACY_WORK_STEP',
        severity: 'error',
        detail: expect.stringContaining('--procedure-steps'),
      }),
    )
  })
})
