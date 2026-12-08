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

  it('rejects non-model roles (workspace catalogs, changesets, sidecars) and excluded paths', () => {
    expect(isConsoleModel({ path: 'kNNowledge/WS_NN.md', frontmatter: fm('workspace') })).toBe(
      false,
    )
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
    // An undeclared catalog role (workspace) stays out — surfacing is by declaration.
    expect(isConsoleModel({ path: 'kNNowledge/WS_NN.md', frontmatter: fm('workspace') })).toBe(
      false,
    )
  })

  // Issue #52: a package ships no samples. The retired Ghostbusters models were complete
  // Level-3 documents, so they read as models wherever they sat. A `samples/` segment now
  // settles it for both notions, whatever role the document would otherwise have.
  it('rejects a sample under a bluepriNNt package, for every role', () => {
    // The retired shape the console used to ingest: a procedure sample beside its package,
    // under `specs/`, which the procedures exemption from the ignored-root rule let through.
    const sample = 'specs/bluepriNNts/procedures/samples/Ghostbusters_V_0-9-0_procedures_NN.md'
    expect(isConsoleModel({ path: sample, frontmatter: fm('procedures_V_0-9-0') })).toBe(false)
    expect(isModelCandidate({ path: sample, frontmatter: fm('procedures_V_0-9-0') })).toBe(false)
    // A knowledge sample, in the package folder or copied anywhere else.
    expect(
      isConsoleModel({
        path: 'specs/bluepriNNts/business/samples/Ghostbusters_business_NN.md',
        frontmatter: fm('business'),
      }),
    ).toBe(false)
    expect(
      isConsoleModel({
        path: 'kNNowledge/bluepriNNts/business/samples/Ghostbusters_business_NN.md',
        frontmatter: fm('business'),
      }),
    ).toBe(false)
    // Casing is not a hiding place.
    expect(
      isConsoleModel({ path: 'x/Samples/a_business_NN.md', frontmatter: fm('business') }),
    ).toBe(false)
    // `assets/` is NOT a samples segment: a placement may put an instance there.
    expect(
      isConsoleModel({
        path: 'series/villa/assets/intro/intro_TestLab_NN.md',
        frontmatter: fm('TestLab'),
      }),
    ).toBe(true)
  })
})
