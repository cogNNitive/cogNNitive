/**
 * `move_source` end to end over the filesystem (move-source-relink):
 *
 * - the op parses as a changeset change and its structural problems are refused;
 * - an applied move reaches the change log, and the resolver follows it;
 * - the plan-then-relocate order is what makes requirement 4 meaningful, so the
 *   previous path is checked while it still exists.
 * - a sealed `evidence_sha256` map is historical: recording a later move never
 *   re-renders an applied changeset.
 */
import { describe, it, expect } from 'vitest'
import { join } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { computeProposalSha, parseChangeset, serializeChangeset } from '../src/changeset/index.js'
import { moveSourceProblems } from '../src/changeset/types.js'
import type { ChangeItem, ChangesetDocument } from '../src/changeset/index.js'
import { loadChangeLog } from '../src/changelog/node.js'
import { createFsSourceResolver } from '../src/console/fs-source-resolver.js'
import { resolveCitation } from '../src/console/citations.js'

const MOVE: ChangeItem = {
  id: 'c-01',
  op: 'move_source',
  target: 'sources/import/a.md',
  to: 'sources/archive/a.md',
  evidence: 'decision',
}

function changeset(
  changes: ChangeItem[],
  status: 'proposed' | 'applied' = 'applied',
): ChangesetDocument {
  return {
    frontmatter: {
      spec_version: 'V_0-7-0',
      level: 3,
      parent_spec: { name: 'changes', url: 'https://example.test/changes/spec_NN.md' },
      blueprint_version: 'V_0-7-0',
      status,
      proposal_sha: computeProposalSha(changes),
    },
    changes,
  }
}

function writeChangeset(root: string, name: string, doc: ChangesetDocument): string {
  mkdirSync(join(root, 'changes'), { recursive: true })
  const path = join(root, 'changes', name)
  writeFileSync(path, serializeChangeset(doc), 'utf8')
  return path
}

describe('move_source: the changeset operation', () => {
  it('parses from a changeset with target and to', () => {
    const doc = parseChangeset(serializeChangeset(changeset([MOVE])))
    expect(doc.changes).toHaveLength(1)
    expect(doc.changes[0]).toMatchObject({
      op: 'move_source',
      target: 'sources/import/a.md',
      to: 'sources/archive/a.md',
    })
  })

  it('is well formed when it carries a previous path and a new one', () => {
    expect(moveSourceProblems(MOVE)).toEqual([])
  })

  it('refuses a missing new path', () => {
    const problems = moveSourceProblems({ ...MOVE, to: undefined })
    expect(problems.join(' ')).toContain('"to"')
  })

  it('refuses a "from" key: the previous path is the target', () => {
    const problems = moveSourceProblems({ ...MOVE, from: 'sources/import/a.md' })
    expect(problems.join(' ')).toContain('"from"')
  })

  it('refuses an absolute, escaping or element-shaped path', () => {
    for (const target of ['/etc/a.md', 'C:/a.md', '../outside/a.md', 'sources/a.md@Section']) {
      expect(moveSourceProblems({ ...MOVE, target }).length).toBeGreaterThan(0)
    }
  })
})

describe('move_source: the log and the resolver over real files', () => {
  it('records the pair, and resolution follows it once the file has moved', () => {
    const root = mkdtempSync(join(tmpdir(), 'move-source-'))
    try {
      mkdirSync(join(root, 'sources', 'import'), { recursive: true })
      mkdirSync(join(root, 'sources', 'archive'), { recursive: true })
      writeFileSync(join(root, 'sources', 'import', 'a.md'), '# A\n\n## Section\nbody\n', 'utf8')
      writeChangeset(root, 'moves_changes_NN.md', changeset([MOVE]))

      const log = loadChangeLog(root)
      expect(log.sourceMoves.map((move) => [move.from, move.to])).toEqual([
        ['sources/import/a.md', 'sources/archive/a.md'],
      ])

      // The move the engine performed: the previous path is gone, the destination exists.
      renameSync(join(root, 'sources', 'import', 'a.md'), join(root, 'sources', 'archive', 'a.md'))

      const resolver = createFsSourceResolver(root, { moves: log.sourceMoves })
      const resolved = resolver('sources/import/a.md', 'kNNowledge/library_NN.md')
      expect(resolved?.exists).toBe(true)
      expect(resolved?.movedTo).toBe('sources/archive/a.md')
      expect(resolved?.content).toContain('body')

      const citation = resolveCitation(
        'sources/import/a.md@## Section',
        'source',
        resolver,
        'kNNowledge/library_NN.md',
      )
      expect(citation.exists).toBe(true)
      expect(citation.path).toBe('sources/archive/a.md')
      expect(citation.movedFrom).toBe('sources/import/a.md')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('never re-renders a changeset that was already applied', () => {
    const root = mkdtempSync(join(tmpdir(), 'move-source-seal-'))
    try {
      mkdirSync(join(root, 'sources', 'import'), { recursive: true })
      mkdirSync(join(root, 'sources', 'archive'), { recursive: true })
      writeFileSync(join(root, 'sources', 'import', 'cited.md'), '# Cited\n', 'utf8')
      const sealed = changeset(
        [
          {
            id: 'c-01',
            op: 'produce_artifact',
            target: 'artifacts/report.md',
            evidence: 'sources/import/cited.md',
          },
        ],
        'applied',
      )
      sealed.frontmatter.evidence_sha256 = { 'sources/import/cited.md': 'a'.repeat(64) }
      const sealedPath = writeChangeset(root, 'sealed_changes_NN.md', sealed)
      const before = readFileSync(sealedPath, 'utf8')

      writeChangeset(root, 'moves_changes_NN.md', changeset([MOVE]))
      const log = loadChangeLog(root)
      expect(log.sourceMoves).toHaveLength(1)

      expect(readFileSync(sealedPath, 'utf8')).toBe(before)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
