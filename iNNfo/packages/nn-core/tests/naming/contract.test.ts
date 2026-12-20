import { describe, it, expect } from 'vitest'
import {
  ENTRYPOINT_FILENAME,
  SPEC_FILENAME,
  SIDECAR_BLUEPRINT,
  parseName,
  formatNNName,
  formatMemberName,
  sidecarPathOf,
  rawPathOfSidecar,
  displayStem,
  procedureIdOf,
  procedureIdInScope,
  isProcedureDocument,
  isExcludedPath,
  roleOf,
  isModelCandidate,
  isRegenerableView,
  isConsoleModel,
} from '../../src/naming/contract.js'

describe('naming contract constants', () => {
  it('exposes the structural filenames', () => {
    expect(ENTRYPOINT_FILENAME).toBe('domaiNN_NN.md')
    expect(SPEC_FILENAME).toBe('spec_NN.md')
    expect(SIDECAR_BLUEPRINT).toBe('sidecar')
  })
})

describe('parseName', () => {
  it('parses an _NN.md document into stem', () => {
    expect(parseName('Client_business_NN.md')).toEqual({
      kind: 'nn',
      basename: 'Client_business_NN.md',
      stem: 'Client_business',
    })
  })

  it('matches the _NN.md suffix case-insensitively', () => {
    expect(parseName('thing_nn.MD')).toMatchObject({ kind: 'nn', stem: 'thing' })
  })

  it('parses a sidecar and names its subject', () => {
    expect(parseName('report.pdf_sidecar_NN.md')).toEqual({
      kind: 'nn',
      basename: 'report.pdf_sidecar_NN.md',
      stem: 'report.pdf_sidecar',
      sidecarOf: 'report.pdf',
    })
    expect(parseName('prices.csv_sidecar_NN.md')).toMatchObject({ sidecarOf: 'prices.csv' })
  })

  it('does not treat an extensionless "_sidecar" stem as a sidecar', () => {
    expect(parseName('notes_sidecar_NN.md')).toEqual({
      kind: 'nn',
      basename: 'notes_sidecar_NN.md',
      stem: 'notes_sidecar',
    })
  })

  it('parses a plain file with no stamp', () => {
    expect(parseName('report.md')).toEqual({
      kind: 'file',
      basename: 'report.md',
      key: 'report',
      ext: 'md',
    })
  })

  it('keeps digits in the key and strips only a terminal UTC stamp', () => {
    expect(parseName('balance_2026.csv')).toMatchObject({ key: 'balance_2026', ext: 'csv' })
    expect(parseName('balance_2026_20261002T101500Z.csv')).toEqual({
      kind: 'file',
      basename: 'balance_2026_20261002T101500Z.csv',
      key: 'balance_2026',
      ext: 'csv',
      stamp: { stamp: '20261002T101500Z', seq: 1 },
    })
  })

  it('parses the tie-break number after the Z, including -10 after -2', () => {
    expect(parseName('r_20261002T101500Z-2.md')).toMatchObject({
      key: 'r',
      stamp: { stamp: '20261002T101500Z', seq: 2 },
    })
    expect(parseName('r_20261002T101500Z-10.md')).toMatchObject({
      key: 'r',
      stamp: { stamp: '20261002T101500Z', seq: 10 },
    })
  })

  it('treats an embedded (non-terminal) stamp as part of the key', () => {
    expect(parseName('a_20261002T101500Z_final.md')).toMatchObject({
      key: 'a_20261002T101500Z_final',
    })
  })

  it('uses the last dot as the extension and tolerates no extension and dotfiles', () => {
    expect(parseName('archive.tar.gz')).toMatchObject({ key: 'archive.tar', ext: 'gz' })
    expect(parseName('LICENSE')).toMatchObject({ key: 'LICENSE', ext: '' })
    expect(parseName('.gitattributes')).toMatchObject({ key: '.gitattributes', ext: '' })
  })

  it('treats a bare ".csv_sidecar" extension as a plain file extension', () => {
    expect(parseName('x.csv_sidecar')).toMatchObject({ kind: 'file', key: 'x', ext: 'csv_sidecar' })
  })
})

describe('formatMemberName round trip', () => {
  const names = [
    'report.md',
    'balance_2026.csv',
    'balance_2026_20261002T101500Z.csv',
    'r_20261002T101500Z-2.md',
    'r_20261002T101500Z-10.md',
    'archive.tar_20261002T101500Z.gz',
    'LICENSE',
    'x.csv_sidecar',
  ]
  for (const name of names) {
    it(`round-trips ${name}`, () => {
      const parsed = parseName(name)
      if (parsed.kind !== 'file') throw new Error('expected file kind')
      expect(formatMemberName(parsed.key, parsed.ext, parsed.stamp)).toBe(name)
    })
  }
})

describe('formatNNName', () => {
  it('collapses stem === blueprint to <bp>_NN.md', () => {
    expect(formatNNName('sources', 'sources')).toBe('sources_NN.md')
    expect(formatNNName('Sources', 'sources')).toBe('Sources_NN.md')
  })

  it('appends _<bp> when the stem does not carry it', () => {
    expect(formatNNName('Client', 'business')).toBe('Client_business_NN.md')
  })

  it('is idempotent when the stem already ends with _<bp>', () => {
    expect(formatNNName('Client_business', 'business')).toBe('Client_business_NN.md')
  })
})

describe('sidecar paths', () => {
  it('maps raw path to sidecar path, keeping the original extension', () => {
    expect(sidecarPathOf('sources/import/balance_2026.csv')).toBe(
      'sources/import/balance_2026.csv_sidecar_NN.md',
    )
  })

  it('maps sidecar path back to the raw path', () => {
    expect(rawPathOfSidecar('sources/import/report.pdf_sidecar_NN.md')).toBe(
      'sources/import/report.pdf',
    )
  })

  it('round-trips both directions', () => {
    const raw = 'a/b/Market_Analysis_20261002T101500Z.md'
    expect(rawPathOfSidecar(sidecarPathOf(raw))).toBe(raw)
  })

  it('returns null for a path that is not a sidecar', () => {
    expect(rawPathOfSidecar('kNNowledge/Client_business_NN.md')).toBeNull()
    expect(rawPathOfSidecar('sources/import/report.pdf')).toBeNull()
  })

  it('tolerates backslash separators', () => {
    expect(rawPathOfSidecar('sources\\import\\report.pdf_sidecar_NN.md')).toBe(
      'sources\\import\\report.pdf',
    )
  })
})

describe('displayStem', () => {
  it('strips _NN.md', () => {
    expect(displayStem('Client_business_NN.md')).toBe('Client_business')
    expect(displayStem('Client_business_nn.md')).toBe('Client_business')
  })

  it('strips a plain .md when there is no _NN', () => {
    expect(displayStem('README.md')).toBe('README')
  })

  it('leaves other names untouched', () => {
    expect(displayStem('data.csv')).toBe('data.csv')
  })
})

describe('procedureIdInScope', () => {
  it('names a package guide after its package so no guide shadows another', () => {
    expect(procedureIdInScope('usage_procedures_NN.md', 'bluepriNNt:artifacts')).toBe(
      'artifacts-usage',
    )
    expect(procedureIdInScope('usage_procedures_NN.md', 'bluepriNNt:domaiNN')).toBe('domaiNN-usage')
  })

  it('leaves a domaiNN or model guide and every other procedure on its stem id', () => {
    expect(procedureIdInScope('usage_procedures_NN.md', '')).toBe('usage')
    expect(procedureIdInScope('usage_procedures_NN.md', 'models/sales')).toBe('usage')
    expect(procedureIdInScope('review_a_draft_procedures_NN.md', 'bluepriNNt:artifacts')).toBe(
      'review-a-draft',
    )
  })
})

describe('procedureIdOf', () => {
  it('drops a trailing _procedures and hyphenates', () => {
    expect(procedureIdOf('generate_video_script_procedures_NN.md')).toBe('generate-video-script')
  })

  it('lower-cases the id, matching the existing list_procedures ids', () => {
    expect(procedureIdOf('Generate_Report_NN.md')).toBe('generate-report')
  })

  it('keeps the stem of a frozen procedure that has no _procedures', () => {
    expect(procedureIdOf('reconcile_feedback_NN.md')).toBe('reconcile-feedback')
  })

  it('preserves procedure ids across the workspace package renaming to *_procedures_NN.md', () => {
    const workspaceProcedures = [
      'import_and_analyze_visual_source',
      'import_and_process_multimodal_video',
      'import_and_structure_tabular_data',
      'import_and_transcribe_audio',
      'reconcile_artifact_feedback',
      'upgrade_and_migrate_legacy_workspace',
    ] as const

    for (const stem of workspaceProcedures) {
      const oldFilename = `${stem}_NN.md`
      const newFilename = `${stem}_procedures_NN.md`
      const expectedId = stem.replace(/_/g, '-')
      expect(procedureIdOf(newFilename)).toBe(expectedId)
      expect(procedureIdOf(oldFilename)).toBe(expectedId)
      expect(procedureIdOf(newFilename)).toBe(procedureIdOf(oldFilename))
    }
  })

  it('recognizes the renamed workspace package procedures under the suffix rule', () => {
    const workspaceProcedures = [
      'import_and_analyze_visual_source',
      'import_and_process_multimodal_video',
      'import_and_structure_tabular_data',
      'import_and_transcribe_audio',
      'reconcile_artifact_feedback',
      'upgrade_and_migrate_legacy_workspace',
    ] as const

    for (const stem of workspaceProcedures) {
      expect(isProcedureDocument(`${stem}_procedures_NN.md`)).toBe(true)
      expect(isProcedureDocument(`${stem}_NN.md`)).toBe(false)
    }
  })
})

describe('entry points', () => {
  it('re-exports the contract from index, browser, and the trannsform bundle entry', async () => {
    const [index, browser, primitives] = await Promise.all([
      import('../../src/index.js'),
      import('../../src/browser.js'),
      import('../../src/trannsformPrimitives.js'),
    ])
    for (const mod of [index, browser, primitives]) {
      expect(mod.parseName).toBe(parseName)
      expect(mod.sidecarPathOf).toBe(sidecarPathOf)
    }
  })
})

describe('deep archive exclusion & changeset role', () => {
  it('excludes archive directory at any depth', () => {
    expect(isExcludedPath('kNNowledge/archive/model_NN.md')).toBe(true)
    expect(isExcludedPath('sources/archive/data.csv')).toBe(true)
    expect(isExcludedPath('deeply/nested/archive/file_NN.md')).toBe(true)
    expect(isExcludedPath('kNNowledge/pricing_NN.md')).toBe(false)
  })

  it('classifies changes blueprint documents as changeset role', () => {
    expect(roleOf({ path: 'changes/c1_changes_NN.md', parentSpecName: 'changes' })).toBe(
      'changeset',
    )
    expect(
      roleOf({
        path: 'changes/workspace_agent_20261007T120000Z_changes_NN.md',
        parentSpecName: 'changes',
      }),
    ).toBe('changeset')
  })

  it('excludes changeset documents from model discovery', () => {
    expect(
      isModelCandidate({
        path: 'changes/c1_changes_NN.md',
        frontmatter: {
          level: 3,
          parent_spec: { name: 'changes' },
        },
      }),
    ).toBe(false)
    expect(
      isModelCandidate({
        path: 'changes/workspace_agent_20261007T120000Z_changes_NN.md',
        frontmatter: {
          level: 3,
          parent_spec: { name: 'changes' },
        },
      }),
    ).toBe(false)
  })

  it('excludes raw imports under sources/ from model discovery', () => {
    const frontmatter = { level: 3, parent_spec: { name: 'business_V_0-2-0' } }
    expect(isModelCandidate({ path: 'sources/import/foo_NN.md', frontmatter })).toBe(false)
    expect(
      isModelCandidate({ path: 'sources/import/old-domain/models/foo_NN.md', frontmatter }),
    ).toBe(false)
    // Only the root sources/ folder is excluded; a folder merely named like it deeper down is not.
    expect(isModelCandidate({ path: 'programs/sources/foo_NN.md', frontmatter })).toBe(true)
  })

  it('matches the root sources/ folder case-insensitively (Windows folders keep any casing)', () => {
    const frontmatter = { level: 3, parent_spec: { name: 'business_V_0-2-0' } }
    expect(isModelCandidate({ path: 'Sources/import/foo_NN.md', frontmatter })).toBe(false)
    expect(isModelCandidate({ path: 'SOURCES\\import\\foo_NN.md', frontmatter })).toBe(false)
  })
})

/**
 * A domain keeps its procedures under `specs/bluepriNNts/<bp>/procedures/`, and the console's
 * Procedures view draws their graph and folds their runs. `isExcludedPath` rejects `specs` as a
 * root so the engine never walks a published package, which used to take every procedure
 * document with it: the export carried runs whose `procedure` address resolved to nothing, so
 * each run's `state` folded to null and the view showed "not in this export" for all of them.
 * The console's model notion therefore exempts a document from the ignored-root rule when it is
 * a procedure, and only then: an archive or a staging folder still hides it.
 */
describe('isConsoleModel surfaces procedure documents under specs/', () => {
  const procedureFm = { level: 3, parent_spec: { name: 'procedures_V_0-9-0' } }
  const knowledgeFm = { level: 3, parent_spec: { name: 'business_V_0-2-0' } }

  it('accepts a procedure kept under specs/bluepriNNts/', () => {
    expect(
      isConsoleModel({
        path: 'specs/bluepriNNts/coNNtent/procedures/define_a_frame_procedures_NN.md',
        frontmatter: procedureFm,
      }),
    ).toBe(true)
  })

  it('accepts the same procedure wherever the domain keeps it', () => {
    expect(
      isConsoleModel({ path: 'procedures/review_procedures_NN.md', frontmatter: procedureFm }),
    ).toBe(true)
  })

  it('still refuses a non-procedure document under specs/', () => {
    expect(
      isConsoleModel({
        path: 'specs/bluepriNNts/coNNtent/knowledge/a_NN.md',
        frontmatter: knowledgeFm,
      }),
    ).toBe(false)
  })

  it('still refuses archived and staged procedures', () => {
    for (const path of [
      'archive/procedures/review_procedures_NN.md',
      'specs/bluepriNNts/x/procedures/archive/review_procedures_NN.md',
      'staging/review_procedures_NN.md',
    ]) {
      expect(isConsoleModel({ path, frontmatter: procedureFm })).toBe(false)
    }
  })

  it('keeps excluding a knowledge model under specs/ for the engine', () => {
    // The exemption is the console's, not the engine's: isExcludedPath is unchanged.
    expect(isExcludedPath('specs/bluepriNNts/coNNtent/procedures/x_procedures_NN.md')).toBe(true)
  })
})

describe('isRegenerableView', () => {
  it('accepts console exports and the impact audit family', () => {
    expect(isRegenerableView('artifacts/Domain_console/index.html')).toBe(true)
    expect(isRegenerableView('artifacts/Impact_Audit_report_20261002T101500Z.md')).toBe(true)
    expect(isRegenerableView('artifacts/Impact_Audit_report.md')).toBe(true)
  })

  it('rejects timestamped family artifacts, knowledge, sources and sidecars', () => {
    expect(isRegenerableView('artifacts/Report_20261002T101500Z.md')).toBe(false)
    expect(isRegenerableView('kNNowledge/A_NN.md')).toBe(false)
    expect(isRegenerableView('sources/import/a.md')).toBe(false)
    expect(isRegenerableView('sources/import/a.md_sidecar_NN.md')).toBe(false)
  })

  it('is case-insensitive on Windows-style paths and never throws', () => {
    expect(isRegenerableView('Artifacts\\Domain_Console\\index.html')).toBe(true)
    expect(isRegenerableView('')).toBe(false)
  })
})

describe('parentSpecNameOf reads only the canonical parent_spec object', () => {
  it('reads the name of a parent_spec object', async () => {
    const { parentSpecNameOf } = await import('../../src/naming/contract.js')
    expect(parentSpecNameOf({ parent_spec: { name: 'business_V_0-2-0', url: 'u' } })).toBe(
      'business_V_0-2-0',
    )
  })

  it('does not read a bare-string parent_spec as a name', async () => {
    const { parentSpecNameOf } = await import('../../src/naming/contract.js')
    expect(parentSpecNameOf({ parent_spec: 'business_V_0-2-0' })).toBeUndefined()
  })
})
