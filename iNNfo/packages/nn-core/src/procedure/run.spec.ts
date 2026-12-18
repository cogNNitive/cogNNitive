import { describe, expect, it } from 'vitest'
import { parse } from './fixtures.js'
import { findRetiredModelFields, findRetiredRunFields, runModelOf } from './run.js'

describe('runModelOf and legacy field cutover (#1531c-1)', () => {
  it('reads Procedure Run.status and Step Request.status cleanly', () => {
    const doc = parse(`---
level: 3
parent_spec:
  name: "runs"
title: "r1"
---

# NN Procedure Run

## NN Procedure Run: r1
slug:: r1
procedure:: procedures/review_procedures_NN.md
seq:: 4
status:: paused

# NN Step Request

## NN Step Request: q-001
slug:: q-001
action:: complete
step:: review
base_seq:: 4
status:: pending
`)
    const model = runModelOf(doc)
    expect(model).not.toBeNull()
    expect(model?.state).toBe('paused')
    expect(model?.requests['q-001']).toMatchObject({ action: 'complete', status: 'pending' })
    expect(findRetiredRunFields(doc)).toBeNull()
  })

  it('refuses Procedure Run with retired state:: instead of falling back to open', () => {
    const doc = parse(`# NN Procedure Run
## NN Procedure Run: r1
slug:: r1
procedure:: procedures/review_procedures_NN.md
seq:: 2
state:: paused
`)
    expect(runModelOf(doc)).toBeNull()
    expect(findRetiredRunFields(doc)).toMatchObject({
      code: 'LEGACY_RUN_STATE',
      field: 'state',
    })
  })

  it('refuses Step Request with retired request_status:: instead of falling back to pending', () => {
    const doc = parse(`# NN Procedure Run
## NN Procedure Run: r1
slug:: r1
procedure:: procedures/review_procedures_NN.md
seq:: 2
status:: open

# NN Step Request
## NN Step Request: q-001
slug:: q-001
action:: complete
step:: review
base_seq:: 2
request_status:: done
`)
    expect(runModelOf(doc)).toBeNull()
    expect(findRetiredRunFields(doc)).toMatchObject({
      code: 'LEGACY_STEP_REQUEST_STATUS',
      field: 'request_status',
    })
  })

  it('findRetiredModelFields reports retired fields on Synchronization, Source, and Artifact', () => {
    const doc = parse(`# NN Synchronization
## NN Synchronization: Org
alias:: org
origin_uri:: ../org
kind:: folder
state:: paused

# NN Source
## NN Source: S1
source_model:: sources/import/s1.md

# NN Artifact
## NN Artifact: A1
artifact_model:: artifacts/models/a1_NN.md
`)
    const findings = findRetiredModelFields(doc)
    expect(findings.map((f) => f.code)).toEqual([
      'LEGACY_SYNCHRONIZATION_STATE',
      'LEGACY_SOURCE_MODEL',
      'LEGACY_ARTIFACT_MODEL',
    ])
    for (const f of findings) {
      expect(f.detail).toContain('migrate-domain.js')
      expect(f.detail).toContain('--import-as-source')
    }
  })
})

describe('runModelOf caller', () => {
  const header = (extra: string) => `# NN Procedure Run

## NN Procedure Run: r1
slug:: r1
procedure:: procedures/review_procedures_NN.md
${extra}seq:: 1
status:: open
`

  it('reads the caller address of the header', () => {
    const model = runModelOf(parse(header('caller:: parent-1@start-child\n')))
    expect(model?.caller).toBe('parent-1@start-child')
  })

  it('leaves the caller key absent when the header holds none', () => {
    const model = runModelOf(parse(header('')))
    expect(model).not.toBeNull()
    expect(Object.hasOwn(model!, 'caller')).toBe(false)
  })
})
