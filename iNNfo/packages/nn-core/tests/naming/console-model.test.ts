import { describe, it, expect } from 'vitest'
import { isConsoleModel, isModelCandidate } from '../../src/naming/contract.js'

const fm = (parent: string) => ({ level: 3, parent_spec: { name: parent } })

describe('isConsoleModel (console model notion)', () => {
  it('accepts knowledge models', () => {
    expect(
      isConsoleModel({ path: 'kNNowledge/Client_business_NN.md', frontmatter: fm('business') }),
    ).toBe(true)
    // Same as the old role-based console filter: a Level-3 `_NN.md` with no parent_spec is knowledge.
    expect(isConsoleModel({ path: 'models/A_NN.md', frontmatter: { level: 3 } })).toBe(true)
  })

  it('accepts a procedures model in the workspace so the Procedure view has a feeder', () => {
    const proceduresModel = {
      path: 'kNNowledge/Ghostbusters_procedures_NN.md',
      frontmatter: fm('procedures_V_0-3-2'),
    }
    expect(isConsoleModel(proceduresModel)).toBe(true)
    // The knowledge-model predicate still rejects it — that is the whole point of the second notion.
    expect(isModelCandidate(proceduresModel)).toBe(false)
  })

  it('surfaces every procedure document wherever it lives, procedures/ included', () => {
    // Each procedure document holds its own Procedure header, so it is its own catalog entry.
    expect(
      isConsoleModel({
        path: 'procedures/import_and_transcribe_audio_procedures_NN.md',
        frontmatter: fm('procedures_V_0-8-0'),
      }),
    ).toBe(true)
    expect(
      isConsoleModel({ path: 'kNNowledge/Custom_procedures_NN.md', frontmatter: fm('procedures') }),
    ).toBe(true)
  })

  it('rejects non-model roles (changesets, excluded paths) and accepts a retired word', () => {
    // `workspace` is retired and has no blueprint behind it, so a document naming it as its
    // parent is an ordinary knowledge model and surfaces; only a declared collection is
    // structure, and only a non-knowledge role stays out.
    expect(isConsoleModel({ path: 'kNNowledge/WS_NN.md', frontmatter: fm('workspace') })).toBe(true)
    expect(isConsoleModel({ path: 'changes/c1_changes_NN.md', frontmatter: fm('changes') })).toBe(
      false,
    )
    expect(isConsoleModel({ path: 'archive/a_NN.md', frontmatter: fm('business') })).toBe(false)
  })

  it('rejects the models of an import under the root sources/ folder, in any casing', () => {
    expect(
      isConsoleModel({ path: 'sources/import/old/foo_NN.md', frontmatter: fm('business') }),
    ).toBe(false)
    expect(
      isConsoleModel({ path: 'Sources/import/old/foo_NN.md', frontmatter: fm('business') }),
    ).toBe(false)
    expect(
      isConsoleModel({
        path: 'sources/import/old/foo_procedures_NN.md',
        frontmatter: fm('procedures_V_0-3-2'),
      }),
    ).toBe(false)
    // Only the root folder: a folder merely named like it deeper down still holds models.
    expect(
      isConsoleModel({ path: 'programs/sources/foo_NN.md', frontmatter: fm('business') }),
    ).toBe(true)
  })

  it('accepts documents whose blueprint declares a nature (declared collections)', () => {
    expect(
      isConsoleModel({ path: 'sources/report_sources_NN.md', frontmatter: fm('sources') }),
    ).toBe(true)
    expect(
      isConsoleModel({ path: 'artifacts/out_artifacts_NN.md', frontmatter: fm('artifacts') }),
    ).toBe(true)
    // Surfacing is by declaration: a retired word declares no collection, so a document
    // naming it is content and surfaces; only a declared collection is structure.
    expect(isConsoleModel({ path: 'kNNowledge/WS_NN.md', frontmatter: fm('workspace') })).toBe(true)
  })
})
