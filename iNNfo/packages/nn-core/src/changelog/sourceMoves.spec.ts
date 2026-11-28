/**
 * `move_source` (move-source-relink): a recorded source move is the register, and
 * every citation resolution follows it. These are the pure, no-disk rules; the
 * filesystem-backed ones live in `tests/source-moves.test.ts`.
 */
import { describe, it, expect } from 'vitest'
import { buildChangeLogFromChangesets, type ChangesetLike } from './load.js'
import { validateCitations, type CitationSite } from '../validator/workspaceSources.js'
import { resolveCitation } from '../console/citations.js'
import type { SourceResolver } from '../validator/workspaceSources.js'

const MOVE = {
  id: 'c-01',
  op: 'move_source',
  target: 'sources/import/a.md',
  to: 'sources/archive/a.md',
}

function appliedLog(...changesets: ChangesetLike[]) {
  return buildChangeLogFromChangesets(
    changesets.length > 0
      ? changesets
      : [{ path: 'changes/moves_changes_NN.md', status: 'applied', changes: [MOVE] }],
  )
}

/** A resolver that only knows the recorded moves: no file on disk. */
function movesOnlyResolver(moves: ReadonlyArray<{ from: string; to: string }>): SourceResolver {
  const byFrom = new Map(moves.map((move) => [move.from, move.to]))
  return (refPath) => {
    const to = byFrom.get(refPath)
    if (to === undefined) return { exists: false }
    return { exists: true, movedTo: to, content: '# archived\n' }
  }
}

const site = (value: string): CitationSite => ({
  value,
  referringPath: 'kNNowledge/library_NN.md',
  element: 'Overview',
  field: 'source',
})

describe('move_source: the recorded move chain', () => {
  it('exposes the applied pair', () => {
    const log = appliedLog()
    expect(log.sourceMoves.map((move) => [move.from, move.to])).toEqual([
      ['sources/import/a.md', 'sources/archive/a.md'],
    ])
  })

  it('records nothing for a change that was only proposed', () => {
    const log = buildChangeLogFromChangesets([
      { path: 'changes/moves_changes_NN.md', status: 'proposed', changes: [MOVE] },
    ])
    expect(log.sourceMoves).toEqual([])
  })

  it('records nothing for a conflicted change', () => {
    const log = buildChangeLogFromChangesets([
      {
        path: 'changes/moves_changes_NN.md',
        status: 'conflict',
        changes: [{ ...MOVE, status: 'conflict' as const }],
      },
    ])
    expect(log.sourceMoves).toEqual([])
  })

  it('follows a chain of moves forward to the current path', () => {
    const log = buildChangeLogFromChangesets([
      {
        path: 'changes/one_changes_NN.md',
        status: 'applied',
        changes: [MOVE],
      },
      {
        path: 'changes/two_changes_NN.md',
        status: 'applied',
        changes: [
          {
            id: 'c-01',
            op: 'move_source',
            target: 'sources/archive/a.md',
            to: 'sources/final/a.md',
          },
        ],
      },
    ])
    expect(log.resolveSourceMove('sources/import/a.md')).toBe('sources/final/a.md')
    expect(log.resolveSourceMove('sources/archive/a.md')).toBe('sources/final/a.md')
  })

  it('answers undefined for a path no recorded move names', () => {
    const log = appliedLog()
    expect(log.resolveSourceMove('sources/import/other.md')).toBeUndefined()
  })
})

describe('move_source: citation resolution follows the record', () => {
  const moves = [{ from: 'sources/import/a.md', to: 'sources/archive/a.md' }]

  it('names the move instead of reporting KU_DANGLING_FILE', () => {
    const diagnostics = validateCitations([site('sources/import/a.md')], movesOnlyResolver(moves))
    expect(diagnostics).toHaveLength(1)
    expect(diagnostics[0]!.code).toBe('KU_SOURCE_MOVED')
    expect(diagnostics[0]!.severity).toBe('warning')
    expect(diagnostics[0]!.message).toContain('sources/import/a.md')
    expect(diagnostics[0]!.message).toContain('sources/archive/a.md')
    expect(diagnostics[0]!.meta).toMatchObject({
      movedFrom: 'sources/import/a.md',
      movedTo: 'sources/archive/a.md',
    })
  })

  it('keeps KU_DANGLING_FILE for a path with no recorded move', () => {
    const diagnostics = validateCitations(
      [site('sources/import/ghost.md')],
      movesOnlyResolver(moves),
    )
    expect(diagnostics.map((d) => d.code)).toEqual(['KU_DANGLING_FILE'])
  })

  it('reports the citation resolved at the moved path, naming the previous one', () => {
    const [citation] = [
      resolveCitation(
        'sources/import/a.md',
        'source',
        movesOnlyResolver(moves),
        'kNNowledge/library_NN.md',
      ),
    ]
    expect(citation!.exists).toBe(true)
    expect(citation!.path).toBe('sources/archive/a.md')
    expect(citation!.movedFrom).toBe('sources/import/a.md')
    expect(citation!.error).toBeUndefined()
  })

  it('reports a citation with no recorded move as dangling', () => {
    const citation = resolveCitation(
      'sources/import/ghost.md',
      'source',
      movesOnlyResolver(moves),
      'kNNowledge/library_NN.md',
    )
    expect(citation.exists).toBe(false)
    expect(citation.error).toBe('DANGLING_FILE')
  })
})
