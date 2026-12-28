/**
 * `move_source` through the MCP tools (move-source-relink, issue #952).
 *
 * The four requirements of the delta, end to end:
 * 1. a move is a changeset operation whose record is the applied change, and an
 *    already-applied changeset keeps its `evidence_sha256` map byte for byte;
 * 2. citation resolution follows the recorded move instead of reporting
 *    `KU_DANGLING_FILE`;
 * 3. `check_domain` names every document whose citation still carries the old path;
 * 4. a move whose previous path has no file on disk fails and records nothing.
 *
 * A Level-3 model declares no citation field (`CITATION_FIELD_BANNED`): provenance is
 * the evidence of the applied change, and plain artifacts declare their upstream in
 * frontmatter. Both are citation sites, so both are exercised here.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { computeProposalSha, serializeChangeset, type ChangeItem } from '@cognnitive/nn-core'
import { initDomain } from '../src/tools/init-domain.js'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { resolveSources } from '../src/tools/resolve-sources.js'
import { checkDomain } from '../src/tools/check-workspace.js'
import { SPEC_L0, SPEC_L1 } from './helpers/scaffold-fixtures'
import { installCoreBlueprints } from './helpers/core-blueprints'

const base = join(import.meta.dirname!, '..', 'temp-test-source-moves')
const domainDir = join(base, 'domain')
const changesDir = join(domainDir, 'changes')

const BLUEPRINT_NAME = 'library_V_0-2-0'
const BLUEPRINT_URL = 'specs/library_V_0-2-0_NN.md'
const BLUEPRINT = `---
spec_version: "V_0-4-0"
level: 2
blueprint_version: "V_0-2-0"
blueprint_name: "library"
title: "Library Template"
parent_spec:
  name: "iNNfo_V_0-3-0"
  url: "specs/iNNfo_V_0-3-0_NN.md"
---

# NN Concept Definition
## NN Concept Definition: Shelf
type:: list

# NN Field Definition
## NN Field Definition: title
concept:: Shelf
type:: string
`

/** Two artifacts that declare the moved source as their upstream. */
const artifact = (title: string) => `---
sources: sources/import/a.md
---

# ${title}
`

const MOVE: ChangeItem = {
  id: 'c-01',
  op: 'move_source',
  target: 'sources/import/a.md',
  to: 'sources/archive/a.md',
  evidence: 'decision',
}

const RECORD_OVERVIEW: ChangeItem = {
  id: 'c-01',
  op: 'update_field',
  target: 'library@Overview&title',
  to: 'Library',
  evidence: 'sources/import/a.md',
}

async function stubSpecs() {
  const specs = join(domainDir, 'specs')
  await mkdir(specs, { recursive: true })
  await writeFile(join(specs, 'iNNfo_V_0-3-0_NN.md'), SPEC_L1, 'utf-8')
  await writeFile(join(specs, 'defiNNition_V_0-1-0_NN.md'), SPEC_L0, 'utf-8')
  await writeFile(
    join(specs, 'domaiNN_NN.md'),
    await readFile(
      join(import.meta.dirname!, '..', '..', '..', 'specs', 'bluepriNNts', 'domaiNN', 'spec_NN.md'),
      'utf-8',
    ),
    'utf-8',
  )
  await writeFile(join(specs, 'library_V_0-2-0_NN.md'), BLUEPRINT, 'utf-8')
}

async function writeCs(name: string, changes: ChangeItem[]) {
  const doc = {
    frontmatter: {
      spec_version: 'V_0-4-0',
      level: 3 as const,
      parent_spec: { name: 'changes' as const, url: 'https://example.test/changes/spec_NN.md' },
      blueprint_version: 'V_0-3-0',
      status: 'proposed' as const,
      proposal_sha: computeProposalSha(changes),
    },
    changes,
  }
  await mkdir(changesDir, { recursive: true })
  const path = join(changesDir, name)
  await writeFile(path, serializeChangeset(doc), 'utf-8')
  return 'changes/' + name
}

/** The evidence of an applied change is a citation site; the record is a plain unit. */
async function recordOverviewEvidence() {
  const cs = await writeCs('evidence_changes_NN.md', [RECORD_OVERVIEW])
  const applied = await applyChange(domainDir, cs)
  expect(applied.success, JSON.stringify(applied.errors)).toBe(true)
  return cs
}

beforeEach(async () => {
  process.env.INNFO_CACHE_DIR = join(base, '.cache')
  vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  await rm(base, { recursive: true, force: true })
  await mkdir(base, { recursive: true })
  vi.stubEnv('INNFO_GLOBAL_DIR', join(base, '.global'))
  await installCoreBlueprints(join(base, '.global'))
  expect((await initDomain(domainDir, 'ACME')).success).toBe(true)
  await stubSpecs()
  await mkdir(join(domainDir, 'sources', 'import'), { recursive: true })
  await writeFile(
    join(domainDir, 'sources', 'import', 'a.md'),
    '# A\n\n## Section\nbody\n',
    'utf-8',
  )
  await mkdir(join(domainDir, 'kNNowledge'), { recursive: true })
  await writeFile(
    join(domainDir, 'kNNowledge', 'library_NN.md'),
    `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: "${BLUEPRINT_NAME}"
  url: "${BLUEPRINT_URL}"
knowledge_version: "V_0-1-0"
title: "Library"
---

# NN Shelf
## NN Shelf: Overview
title:: Overview
`,
    'utf-8',
  )
  await mkdir(join(domainDir, 'artifacts'), { recursive: true })
  await writeFile(join(domainDir, 'artifacts', 'one.md'), artifact('One'), 'utf-8')
  await writeFile(join(domainDir, 'artifacts', 'two.md'), artifact('Two'), 'utf-8')
})

afterEach(async () => {
  delete process.env.INNFO_CACHE_DIR
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  await rm(base, { recursive: true, force: true })
})

describe('move_source: recording the move (S1, S4)', () => {
  it('applies, relocates the file, and leaves every sealed changeset byte for byte', async () => {
    const sealedPath = await recordOverviewEvidence()
    const sealedBefore = await readFile(join(domainDir, sealedPath), 'utf-8')
    expect(sealedBefore).toContain('evidence_sha256')

    const applied = await applyChange(domainDir, await writeCs('moves_changes_NN.md', [MOVE]))
    expect(applied.success, JSON.stringify(applied.errors)).toBe(true)
    expect(applied.status).toBe('applied')

    // The record and the relocation are the same applied change.
    expect(existsSync(join(domainDir, 'sources', 'archive', 'a.md'))).toBe(true)
    expect(existsSync(join(domainDir, 'sources', 'import', 'a.md'))).toBe(false)
    const report = await checkDomain(domainDir, { offline: true })
    expect(report.sourceMoves.map((move) => [move.from, move.to])).toEqual([
      ['sources/import/a.md', 'sources/archive/a.md'],
    ])

    // The sealed evidence map is historical: never re-rendered by a later apply.
    expect(await readFile(join(domainDir, sealedPath), 'utf-8')).toBe(sealedBefore)
  })

  it('fails a move whose previous path has no file on disk, and writes no record', async () => {
    const res = await applyChange(
      domainDir,
      await writeCs('ghost_changes_NN.md', [{ ...MOVE, target: 'sources/import/ghost.md' }]),
    )

    expect(res.success).toBe(false)
    expect(JSON.stringify(res.errors)).toContain('sources/import/ghost.md')
    expect(existsSync(join(domainDir, 'sources', 'archive', 'ghost.md'))).toBe(false)
    const report = await checkDomain(domainDir, { offline: true })
    expect(report.sourceMoves).toEqual([])
  })
})

describe('move_source: resolution follows the record (S2)', () => {
  it('resolves the evidence citation at the moved path and names the previous one', async () => {
    await recordOverviewEvidence()
    const applied = await applyChange(domainDir, await writeCs('moves_changes_NN.md', [MOVE]))
    expect(applied.success, JSON.stringify(applied.errors)).toBe(true)

    const [citation] = await resolveSources(domainDir, {
      model: 'library',
      target: 'library@overview&title',
    })
    expect(citation!.exists).toBe(true)
    expect(citation!.path).toBe('sources/archive/a.md')
    expect(citation!.movedFrom).toBe('sources/import/a.md')
    expect(citation!.error).toBeUndefined()
  })

  it('reports the move instead of KU_DANGLING_FILE', async () => {
    await recordOverviewEvidence()
    await applyChange(domainDir, await writeCs('moves_changes_NN.md', [MOVE]))

    const report = await checkDomain(domainDir, { offline: true })
    expect(report.sourceMoves).toHaveLength(1)
    expect(JSON.stringify(report)).not.toContain('KU_DANGLING_FILE')
  })

  it('reports no moved source for a domain with no recorded move', async () => {
    const report = await checkDomain(domainDir, { offline: true })
    expect(report.sourceMoves).toEqual([])
  })
})

describe('move_source: check_domain names the citing documents (S3)', () => {
  it('reports every document whose citation still carries the previous path', async () => {
    const applied = await applyChange(domainDir, await writeCs('moves_changes_NN.md', [MOVE]))
    expect(applied.success, JSON.stringify(applied.errors)).toBe(true)

    const report = await checkDomain(domainDir, { offline: true })
    expect(report.sourceMoves).toHaveLength(1)
    const move = report.sourceMoves[0]!
    expect(move.from).toBe('sources/import/a.md')
    expect(move.to).toBe('sources/archive/a.md')
    const documents = move.documents.map((entry) => entry.path).sort()
    expect(documents).toEqual(['artifacts/one.md', 'artifacts/two.md'])
  })
})
