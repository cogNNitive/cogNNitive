import { describe, expect, it } from 'vitest'
import { buildChangeLogFromChangesets, changesetLikeOf } from '../changelog/load.js'
import { buildProposedChangeset } from './engine/propose-changeset.js'
import { verifyProposalSha } from './hasher.js'
import { parseChangeset } from './parser.js'
import { serializeChangeset } from './serializer.js'
import { versionFactProblems, type ChangeItem } from './types.js'

const SHA = 'a'.repeat(64)
const change = (over: Partial<ChangeItem> = {}): ChangeItem => ({
  id: 'c-01',
  op: 'produce_artifact',
  target: 'artifacts/contracts/acme/document_V_1-0-0.md',
  evidence: 'decision',
  version_origin: 'template',
  basis: { 'contracts@acme&amount': SHA, 'Clause?contract=a%26b': SHA },
  ...over,
})
const written = (item: ChangeItem) =>
  serializeChangeset(buildProposedChangeset([item], { author: 'agent', workspaceId: 'shop' }))

describe('version facts', () => {
  it('survive a round trip and reach the change log', () => {
    const doc = parseChangeset(written(change()))
    expect(verifyProposalSha(doc)).toBe(true)
    expect(doc.changes[0]).toMatchObject({ version_origin: 'template', basis: change().basis })
    const [logged] = buildChangeLogFromChangesets([
      changesetLikeOf('changes/a_changes_NN.md', doc),
    ]).all
    expect(logged).toMatchObject({ versionOrigin: 'template', basis: change().basis })
  })

  it.each([
    ['version_origin:: template', 'version_origin:: received'],
    ['contracts@acme&amount', 'contracts@acme&client'],
  ])('are sealed: changing %s breaks the seal', (from, to) => {
    expect(verifyProposalSha(parseChangeset(written(change()).replace(from, to)))).toBe(false)
  })

  it('are checked', () => {
    expect(versionFactProblems(change())).toEqual([])
    expect(versionFactProblems(change({ version_origin: undefined, basis: undefined }))).toEqual([])
    expect(versionFactProblems(change({ op: 'update_field' }))[0]).toContain(
      'only on produce_artifact',
    )
    expect(versionFactProblems(change({ version_origin: 'found' }))[0]).toContain('must be one of')
    expect(versionFactProblems(change({ version_origin: 'received' }))[0]).toContain('has no basis')
    expect(versionFactProblems(change({ basis: { 'a@b&c': 'nope' } }))[0]).toContain('sha256')
  })

  it('name a basis that is not an object instead of losing it', () => {
    const text = written(change()).replace(/^basis:: .*$/m, 'basis:: everything')
    expect(versionFactProblems(parseChangeset(text).changes[0]!)[0]).toContain('everything')
  })
})
