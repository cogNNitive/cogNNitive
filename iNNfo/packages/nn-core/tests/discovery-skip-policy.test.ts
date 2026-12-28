/**
 * Characterization of the three model-discovery sites: which directories and files each one
 * skips on one shared fixture tree. The differences between them are deliberate or historical
 * and are pinned here, so sharing the walker cannot change what a site sees.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { discoverDomainModels } from '../src/helpers.js'
import { collectWorkspaceModels } from '../src/changeset/engine/apply/delete-impact.js'
import type { ApplyContext } from '../src/changeset/engine/apply/types.js'
// @ts-expect-error plain .mjs script, no types
import { ensureAssets } from '../../../../scripts/console-export-assets.mjs'
// @ts-expect-error plain .mjs script, no types
import { loadModels } from '../../../../scripts/console-export-scan.mjs'

/** Each directory gets one model whose stem names it. */
const DIRS = [
  '.',
  'plain',
  'plain/deeper',
  'node_modules',
  '.git',
  '.cogNNitive',
  '.hidden',
  '.spec-cache',
  'artifacts',
  'dist',
  'docs',
  'tests',
  'backups',
  'archive',
  'specs',
  'changes',
  'temp',
  'staging',
  'plain/archive',
  'plain/changes',
  'plain/specs',
  'plain/docs',
  'cased/Node_Modules',
  'cased/Archive',
  'cased/Docs',
  'nested',
  'nested/inner',
]

const tag = (dir: string): string =>
  dir === '.' ? 'root' : dir.replace(/\//g, '-').replace(/\./g, 'dot').toLowerCase()

const model = [
  '---',
  'level: 3',
  'knowledge_version: V_1-0-0',
  'parent_spec:',
  '  name: business_V_1-0-0',
  '---',
  '',
  '# Model',
  '',
].join('\n')

let root = ''

function put(rel: string, content = model): void {
  const abs = join(root, rel)
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, content)
}

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'nn-walk-'))
  for (const dir of DIRS) put(join(dir, `${tag(dir)}_business_NN.md`))
  put('nested/domaiNN_NN.md')
  put('plain/index.md')
  put('plain/notes.md')
  put('plain/data.csv_sidecar_NN.md')
  put('plain/x_changes_NN.md')
  put('plain/upper_business_NN.MD')
  await ensureAssets()
})

afterAll(() => rmSync(root, { recursive: true, force: true }))

const rel = (abs: string): string => relative(root, abs).split('\\').join('/')

describe('model discovery skip sets', () => {
  it('discoverDomainModels', async () => {
    const found = (await discoverDomainModels(root)).map((m) => m.input.path)
    expect(found).toMatchInlineSnapshot(`
      [
        "artifacts/artifacts_business_NN.md",
        "cased/Docs/cased-docs_business_NN.md",
        "dist/dist_business_NN.md",
        "docs/docs_business_NN.md",
        "plain/changes/plain-changes_business_NN.md",
        "plain/deeper/plain-deeper_business_NN.md",
        "plain/docs/plain-docs_business_NN.md",
        "plain/plain_business_NN.md",
        "plain/upper_business_NN.MD",
        "plain/x_changes_NN.md",
        "root_business_NN.md",
        "temp/temp_business_NN.md",
        "tests/tests_business_NN.md",
      ]
    `)
  })

  it('delete-impact peer scan', async () => {
    const ctx = {
      rootDir: root,
      csDoc: { changes: [{ id: 'c1', op: 'remove_element', target: 't' }] },
      blockedChanges: new Map(),
      loadedModels: new Map(),
    } as unknown as ApplyContext
    await collectWorkspaceModels(ctx)
    expect([...ctx.workspaceModels.keys()]).toMatchInlineSnapshot(`
      [
        "artifacts_business",
        "cased-docs_business",
        "docs_business",
        "domainn",
        "nested-inner_business",
        "nested_business",
        "data.csv_sidecar",
        "plain-deeper_business",
        "plain-docs_business",
        "plain_business",
        "upper_business",
        "root_business",
        "temp_business",
        "tests_business",
      ]
    `)
    expect([...ctx.blockedChanges.values()]).toEqual([])
  })

  it('console export scan', async () => {
    const found = (await loadModels(root)) as Array<{ filePath: string }>
    expect(found.map((m) => rel(m.filePath))).toMatchInlineSnapshot(`
      [
        "cased/Archive/cased-archive_business_NN.md",
        "cased/Docs/cased-docs_business_NN.md",
        "cased/Node_Modules/cased-node_modules_business_NN.md",
        "changes/changes_business_NN.md",
        "nested/inner/nested-inner_business_NN.md",
        "nested/nested_business_NN.md",
        "plain/changes/plain-changes_business_NN.md",
        "plain/deeper/plain-deeper_business_NN.md",
        "plain/plain_business_NN.md",
        "plain/specs/plain-specs_business_NN.md",
        "plain/upper_business_NN.MD",
        "plain/x_changes_NN.md",
        "root_business_NN.md",
        "temp/temp_business_NN.md",
      ]
    `)
  })
})
