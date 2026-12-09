import { describe, it, expect } from 'vitest'
import { parseKnowledge } from '../../src/parser/index.js'
import {
  parseChangeset,
  serializeChangeset,
  computeProposalSha,
  verifyProposalSha,
} from '../../src/changeset/index.js'
import { buildChangeLogFromChangesets } from '../../src/changelog/load.js'
import type { ChangeLike, ChangesetLike } from '../../src/changelog/load.js'
import { checkProvenance } from '../../src/changelog/drift.js'
import type { ProvenanceModel } from '../../src/changelog/drift.js'

let stamp = 0
function logOf(
  changesets: Array<{
    status?: string
    changes: Array<Partial<ChangeLike> & Pick<ChangeLike, 'id' | 'op' | 'target'>>
  }>,
) {
  const records: ChangesetLike[] = changesets.map((cs) => {
    stamp += 1
    return {
      path: `changes/t_20260101T0001${String(stamp).padStart(2, '0')}Z_changes_NN.md`,
      status: cs.status ?? 'applied',
      author: 'lucas',
      appliedAt: `2026-01-01T00:01:${String(stamp).padStart(2, '0')}.000Z`,
      changes: cs.changes.map((c) =>
        c.evidence === undefined ? { ...c, evidence: 'decision' } : c,
      ),
    }
  })
  return buildChangeLogFromChangesets(records)
}

const MODEL = `---
spec_version: "V_0-4-0"
level: 3
knowledge_version: "V_0-1-0"
title: "Strategy"
---

# NN Goal
## NN Goal: Grow
slug:: grow
owner:: Ana
`

const modelOf = (content: string, modelId = 'm', archived?: boolean): ProvenanceModel => ({
  modelId,
  model: parseKnowledge(content),
  path: `kNNowledge/${modelId}_NN.md`,
  ...(archived !== undefined ? { archived } : {}),
})

describe('accept_warnings parser & proposal_sha', () => {
  it('parses, seals, and serializes accept_warnings with codes, change_ids, and provenance_accepted', () => {
    const changes = [
      {
        id: 'c-01',
        op: 'accept_warnings' as const,
        target: 'hombre-decimo/e01-georec',
        codes: ['EVIDENCE_UNKNOWN', 'UNIT_WITHOUT_RECORD'],
        notes: 'Imported historical episode; content reviewed.',
        author: 'lucas',
        evidence: 'decision',
      },
    ]
    const sha = computeProposalSha(changes)
    const doc = {
      frontmatter: {
        spec_version: 'V_0-4-0',
        level: 3 as const,
        parent_spec: { name: 'changes' as const, url: 'https://example.test/changes/spec_NN.md' },
        blueprint_version: 'V_0-17-0',
        status: 'proposed' as const,
        proposal_sha: sha,
        author: 'lucas',
      },
      changes,
    }
    const md = serializeChangeset(doc)
    const reparsed = parseChangeset(md)
    expect(verifyProposalSha(reparsed)).toBe(true)
    expect(reparsed.changes[0]?.codes).toEqual(['EVIDENCE_UNKNOWN', 'UNIT_WITHOUT_RECORD'])

    // Adding provenance_accepted execution fact keeps proposal_sha intact.
    reparsed.changes[0]!.status = 'applied'
    reparsed.changes[0]!.provenance_accepted = {
      model: 'hombre-decimo/e01-georec',
      codes: { EVIDENCE_UNKNOWN: 111, UNIT_WITHOUT_RECORD: 89 },
      reviewer: 'lucas',
      accepted_at: '2026-12-09T10:00:00.000Z',
    }
    const withFact = parseChangeset(serializeChangeset(reparsed))
    expect(verifyProposalSha(withFact)).toBe(true)
    expect(withFact.changes[0]?.provenance_accepted?.codes).toEqual({
      EVIDENCE_UNKNOWN: 111,
      UNIT_WITHOUT_RECORD: 89,
    })
  })

  it('rejects malformed accept_warnings (missing notes, invalid code, change_ids with UNIT_WITHOUT_RECORD)', () => {
    const baseHeader = [
      '---',
      'spec_version: "V_0-4-0"',
      'level: 3',
      'parent_spec:',
      '  name: changes',
      '  url: "https://example.test/changes/spec_NN.md"',
      'blueprint_version: "V_0-17-0"',
      'status: proposed',
      '---',
      '',
      '# NN Change',
      '',
    ].join('\n')

    expect(() =>
      parseChangeset(
        baseHeader +
          '## NN Change: c-01\nop:: accept_warnings\ntarget:: m\ncodes:: [EVIDENCE_UNKNOWN]\nevidence:: decision\n',
      ),
    ).toThrow(/notes/)

    expect(() =>
      parseChangeset(
        baseHeader +
          '## NN Change: c-01\nop:: accept_warnings\ntarget:: m\ncodes:: [NOT_A_CODE]\nnotes:: ok\nevidence:: decision\n',
      ),
    ).toThrow(/not an acceptable provenance warning/)

    expect(() =>
      parseChangeset(
        baseHeader +
          '## NN Change: c-01\nop:: accept_warnings\ntarget:: m\ncodes:: [UNIT_WITHOUT_RECORD]\nchange_ids:: [c-01]\nnotes:: ok\nevidence:: decision\n',
      ),
    ).toThrow(/UNIT_WITHOUT_RECORD/)
  })
})

describe('checkProvenance acceptance and growth invalidation', () => {
  it('moves accepted warnings from diagnostics to acknowledged while keeping ok true', () => {
    const log = logOf([
      {
        changes: [
          {
            id: 'c-01',
            op: 'update_field',
            target: 'm@grow&owner',
            to: 'Ana',
            resolved_target: 'm@grow&owner',
            evidence: 'unknown',
          },
        ],
      },
      {
        changes: [
          {
            id: 'c-02',
            op: 'accept_warnings',
            target: 'm',
            codes: ['EVIDENCE_UNKNOWN', 'UNIT_WITHOUT_RECORD'],
            notes: 'Imported legacy fields',
            provenance_accepted: {
              model: 'm',
              codes: { EVIDENCE_UNKNOWN: 1, UNIT_WITHOUT_RECORD: 1 },
              reviewer: 'lucas',
              accepted_at: '2026-01-01T00:05:00.000Z',
            },
          },
        ],
      },
    ])
    const file = MODEL.replace('owner:: Ana', 'owner:: Ana\nteam:: Blue')
    const report = checkProvenance(log, [modelOf(file)])
    expect(report.ok).toBe(true)
    expect(report.diagnostics).toEqual([])
    expect(report.acknowledged.map((d) => d.code).sort()).toEqual([
      'EVIDENCE_UNKNOWN',
      'UNIT_WITHOUT_RECORD',
    ])
  })

  it('invalidates acceptance when warning count grows beyond the accepted snapshot', () => {
    const fileWithOneExtra = MODEL.replace('owner:: Ana', 'owner:: Ana\nteam:: Blue')
    const fileWithTwoExtra = MODEL.replace('owner:: Ana', 'owner:: Ana\nteam:: Blue\nphase:: Two')
    const log = logOf([
      {
        changes: [
          {
            id: 'c-01',
            op: 'update_field',
            target: 'm@grow&owner',
            to: 'Ana',
            resolved_target: 'm@grow&owner',
          },
        ],
      },
      {
        changes: [
          {
            id: 'c-02',
            op: 'accept_warnings',
            target: 'm',
            codes: ['UNIT_WITHOUT_RECORD'],
            notes: 'Accept initial unrecorded unit',
            provenance_accepted: {
              model: 'm',
              codes: { UNIT_WITHOUT_RECORD: 1 },
              reviewer: 'lucas',
              accepted_at: '2026-01-01T00:05:00.000Z',
            },
          },
        ],
      },
    ])

    const atSnapshot = checkProvenance(log, [modelOf(fileWithOneExtra)])
    expect(atSnapshot.diagnostics).toEqual([])
    expect(atSnapshot.acknowledged).toHaveLength(1)

    const grown = checkProvenance(log, [modelOf(fileWithTwoExtra)])
    expect(grown.acknowledged).toEqual([])
    expect(grown.diagnostics.filter((d) => d.code === 'UNIT_WITHOUT_RECORD')).toHaveLength(2)
  })

  it('supports change_ids scoping so accepting one bad import does not hide another', () => {
    const log = logOf([
      {
        changes: [
          {
            id: 'c-01',
            op: 'update_field',
            target: 'm@grow&owner',
            to: 'Ana',
            resolved_target: 'm@grow&owner',
            evidence: 'unknown',
          },
          {
            id: 'c-02',
            op: 'update_field',
            target: 'm@grow&team',
            to: 'Blue',
            resolved_target: 'm@grow&team',
            evidence: 'unknown',
          },
        ],
      },
      {
        changes: [
          {
            id: 'c-03',
            op: 'accept_warnings',
            target: 'm',
            codes: ['EVIDENCE_UNKNOWN'],
            change_ids: ['c-01'],
            notes: 'Accept c-01 only',
            provenance_accepted: {
              model: 'm',
              codes: { EVIDENCE_UNKNOWN: 1 },
              change_ids: ['c-01'],
              reviewer: 'lucas',
              accepted_at: '2026-01-01T00:05:00.000Z',
            },
          },
        ],
      },
    ])
    const file = MODEL.replace('owner:: Ana', 'owner:: Ana\nteam:: Blue')
    const report = checkProvenance(log, [modelOf(file)])
    expect(report.acknowledged.map((d) => d.changeId)).toEqual(['c-01'])
    expect(report.diagnostics.map((d) => d.changeId)).toEqual(['c-02'])
  })
})

describe('archived and closed models summary in checkProvenance', () => {
  it('collapses archived and closed models into archived summary by default, and expands with includeArchived: true', () => {
    const archivedInstance = `---
spec_version: "V_0-4-0"
level: 3
knowledge_version: "V_0-1-0"
title: "Episode 1"
---

# NN Episode
## NN Episode: e01
slug:: e01
status:: archived
extra:: unrecorded
`
    const closedModel = MODEL.replace(
      'title: "Strategy"',
      'title: "Strategy"\nclosed: true',
    ).replace('owner:: Ana', 'owner:: Ana\nuntracked:: x')

    const log = logOf([
      {
        changes: [
          {
            id: 'c-01',
            op: 'update_field',
            target: 'series/e01@e01&status',
            to: 'archived',
            resolved_target: 'series/e01@e01&status',
            evidence: 'unknown',
          },
          {
            id: 'c-02',
            op: 'update_field',
            target: 'closed-m@grow&owner',
            to: 'Ana',
            resolved_target: 'closed-m@grow&owner',
          },
        ],
      },
    ])

    const models = [modelOf(archivedInstance, 'series/e01'), modelOf(closedModel, 'closed-m')]

    const defaultReport = checkProvenance(log, models)
    expect(defaultReport.diagnostics).toEqual([])
    expect(defaultReport.archived).toEqual({
      models: 2,
      diagnostics: 3,
      codes: { EVIDENCE_UNKNOWN: 1, UNIT_WITHOUT_RECORD: 2 },
      detail: 'Pass include_archived: true to list them.',
    })

    const exhaustive = checkProvenance(log, models, { includeArchived: true })
    expect(exhaustive.archived).toBeUndefined()
    expect(exhaustive.diagnostics).toHaveLength(3)

    // strict: true ignores the aggregate by default
    const strictDefault = checkProvenance(log, models, { strict: true })
    expect(strictDefault.archived).toBeUndefined()
    expect(strictDefault.diagnostics).toHaveLength(3)
  })
})
