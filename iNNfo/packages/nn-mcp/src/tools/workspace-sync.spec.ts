import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { rm, mkdir, writeFile, readFile } from 'node:fs/promises'
import { syncWorkspaceManifest, buildUnifiedDiff } from './workspace-sync'

const rootDir = join(import.meta.dirname!, '..', '..', 'temp-test-workspace-sync')

function modelFrontmatter(overrides: Record<string, string> = {}): string {
  const lines = [
    '---',
    'level: 3',
    'parent_spec:',
    '  name: "business_V_0-2-0"',
    'title: "Acme Business Model"',
    '---',
    '',
    '# NN Workspace',
    'placeholder',
  ]
  return lines.join('\n')
}

describe('syncWorkspaceManifest', () => {
  beforeEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
    await mkdir(rootDir, { recursive: true })
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  it('reports zero changes and does not write when no manifest is found', async () => {
    const result = await syncWorkspaceManifest(rootDir, { dry_run: true })
    expect(result.manifest_path).toBe('')
    expect(result.changes).toEqual([])
    expect(result.written).toBe(false)
  })

  it('dry-run reports discovered model as an "added" change without writing the manifest', async () => {
    await writeFile(join(rootDir, 'domaiNN_NN.md'), ['# NN Models', ''].join('\n'), 'utf-8')
    await writeFile(join(rootDir, 'acme_business_NN.md'), modelFrontmatter(), 'utf-8')

    const before = await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')
    const result = await syncWorkspaceManifest(rootDir, { dry_run: true })

    expect(result.dry_run).toBe(true)
    expect(result.written).toBe(false)
    expect(result.changes).toEqual([
      { kind: 'added', path: 'acme_business_NN.md', name: 'Acme Business Model' },
    ])
    expect(result.diff).toBeDefined()
    expect(result.diff).toContain('acme_business_NN.md')

    const after = await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')
    expect(after).toBe(before)
  })

  it('dry_run: false writes the reconciled content to disk', async () => {
    await writeFile(join(rootDir, 'domaiNN_NN.md'), ['# NN Models', ''].join('\n'), 'utf-8')
    await writeFile(join(rootDir, 'acme_business_NN.md'), modelFrontmatter(), 'utf-8')

    const result = await syncWorkspaceManifest(rootDir, { dry_run: false })

    expect(result.written).toBe(true)
    const after = await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')
    expect(after).toContain('## NN Models: Acme Business Model')
    expect(after).toContain('<!-- nn:auto -->')
  })

  it('defaults dry_run to true when omitted', async () => {
    await writeFile(join(rootDir, 'domaiNN_NN.md'), ['# NN Models', ''].join('\n'), 'utf-8')
    await writeFile(join(rootDir, 'acme_business_NN.md'), modelFrontmatter(), 'utf-8')

    const before = await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')
    const result = await syncWorkspaceManifest(rootDir, {})

    expect(result.dry_run).toBe(true)
    expect(result.written).toBe(false)
    const after = await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')
    expect(after).toBe(before)
  })

  it('does not write when the only changes are skipped-not-owned', async () => {
    const manifestBody = [
      '# NN Models',
      '',
      '## NN Models: Manual Entry',
      'path:: gone_NN.md',
      'status:: active',
      '',
    ].join('\n')
    await writeFile(join(rootDir, 'domaiNN_NN.md'), manifestBody, 'utf-8')

    const result = await syncWorkspaceManifest(rootDir, { dry_run: false })

    expect(result.changes).toEqual([
      {
        kind: 'skipped-not-owned',
        path: 'gone_NN.md',
        name: 'Manual Entry',
        reason: 'file missing, entry not tool-owned',
      },
    ])
    expect(result.written).toBe(false)
    const after = await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')
    expect(after).toBe(manifestBody)
  })

  it('keeps cogNNitive-templated models in discovery (record role retired) and excludes the manifest', async () => {
    await writeFile(join(rootDir, 'domaiNN_NN.md'), ['# NN Models', ''].join('\n'), 'utf-8')
    await writeFile(
      join(rootDir, 'acme_cogNNitive_NN.md'),
      ['---', 'level: 3', 'parent_spec:', '  name: "cogNNitive_V_0-2-0"', '---'].join('\n'),
      'utf-8',
    )

    const result = await syncWorkspaceManifest(rootDir, { dry_run: true })
    expect(result.changes).toEqual([expect.objectContaining({ path: 'acme_cogNNitive_NN.md' })])
    expect(result.changes.every((change) => change.path !== 'domaiNN_NN.md')).toBe(true)
  })

  it('keeps a document whose parent is the retired workspace word in discovery', async () => {
    // `workspace` is a retired word with no bluepriNNt behind it, exactly like the retired
    // `cognnitive` record above: a document naming it as its parent is an ordinary knowledge
    // model now, so discovery keeps it instead of silently dropping it.
    await writeFile(join(rootDir, 'domaiNN_NN.md'), ['# NN Models', ''].join('\n'), 'utf-8')
    await writeFile(
      join(rootDir, 'acme_V_0-2-0_domaiNN_NN.md'),
      ['---', 'level: 3', 'parent_spec:', '  name: "workspace_V_0-3-0_spec_NN"', '---'].join('\n'),
      'utf-8',
    )

    const result = await syncWorkspaceManifest(rootDir, { dry_run: true })
    expect(result.changes).toEqual([
      expect.objectContaining({ path: 'acme_V_0-2-0_domaiNN_NN.md' }),
    ])
  })

  it('regression: procedure/sources/artifacts catalogs never become ## NN Models entries', async () => {
    const manifestBody = [
      '# NN Models',
      '',
      '# NN Procedures',
      '',
      '## NN Procedures: Master Procedures Catalog',
      'path:: procedures/procedures_NN.md',
      '',
    ].join('\n')
    await writeFile(join(rootDir, 'domaiNN_NN.md'), manifestBody, 'utf-8')
    await mkdir(join(rootDir, 'procedures'), { recursive: true })
    await writeFile(
      join(rootDir, 'procedures', 'procedures_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "procedures"',
        'title: "Procedures Catalog"',
        '---',
      ].join('\n'),
      'utf-8',
    )
    await writeFile(
      join(rootDir, 'procedures', 'generar_guion_video_V_0-1-0_procedures_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "procedures"',
        'title: "Generar guion"',
        '---',
      ].join('\n'),
      'utf-8',
    )
    await writeFile(
      join(rootDir, 'sources_NN.md'),
      [
        '---',
        'level: 3',
        'parent_spec:',
        '  name: "sources"',
        'title: "Sources Catalog"',
        '---',
      ].join('\n'),
      'utf-8',
    )

    const result = await syncWorkspaceManifest(rootDir, { dry_run: true })
    expect(result.changes).toEqual([])
    expect(result.written).toBe(false)

    const after = await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')
    expect(after).toBe(manifestBody)
  })

  it('reports a repeated model id as a diagnostic naming the id and both paths, never dropping either model', async () => {
    await writeFile(join(rootDir, 'domaiNN_NN.md'), '# NN Models\n', 'utf-8')
    await mkdir(join(rootDir, 'alpha'), { recursive: true })
    await mkdir(join(rootDir, 'beta'), { recursive: true })
    await writeFile(join(rootDir, 'alpha', 'status_NN.md'), modelFrontmatter(), 'utf-8')
    await writeFile(join(rootDir, 'beta', 'status_NN.md'), modelFrontmatter(), 'utf-8')

    const result = await syncWorkspaceManifest(rootDir, { dry_run: true })

    expect(result.collisions).toEqual([
      {
        code: 'MODEL_ID_COLLISION',
        severity: 'warning',
        id: 'status',
        paths: ['alpha/status_NN.md', 'beta/status_NN.md'],
        message: expect.stringContaining('status'),
      },
    ])
    expect(result.changes.map((c) => c.path).sort()).toEqual([
      'alpha/status_NN.md',
      'beta/status_NN.md',
    ])
  })

  it('reports no collisions when every model id is unique', async () => {
    await writeFile(join(rootDir, 'domaiNN_NN.md'), '# NN Models\n', 'utf-8')
    await writeFile(join(rootDir, 'acme_business_NN.md'), modelFrontmatter(), 'utf-8')
    const result = await syncWorkspaceManifest(rootDir, { dry_run: true })
    expect(result.collisions).toEqual([])
  })

  it('never lists a raw import under sources/ as a model', async () => {
    await writeFile(join(rootDir, 'domaiNN_NN.md'), '# NN Models\n', 'utf-8')
    await writeFile(join(rootDir, 'acme_business_NN.md'), modelFrontmatter(), 'utf-8')
    await mkdir(join(rootDir, 'sources', 'import', 'old-domain'), { recursive: true })
    await writeFile(join(rootDir, 'sources', 'import', 'foo_NN.md'), modelFrontmatter(), 'utf-8')
    await writeFile(
      join(rootDir, 'sources', 'import', 'old-domain', 'bar_NN.md'),
      modelFrontmatter(),
      'utf-8',
    )

    const result = await syncWorkspaceManifest(rootDir, { dry_run: true })

    expect(result.changes).toEqual([
      { kind: 'added', path: 'acme_business_NN.md', name: 'Acme Business Model' },
    ])
  })

  it('does not absorb a nested domaiNN into the outer manifest', async () => {
    await writeFile(join(rootDir, 'domaiNN_NN.md'), ['# NN Models', ''].join('\n'), 'utf-8')
    await writeFile(join(rootDir, 'acme_business_NN.md'), modelFrontmatter(), 'utf-8')
    await mkdir(join(rootDir, 'vendor', 'inner'), { recursive: true })
    await writeFile(
      join(rootDir, 'vendor', 'inner', 'domaiNN_NN.md'),
      ['# NN Models', ''].join('\n'),
      'utf-8',
    )
    await writeFile(
      join(rootDir, 'vendor', 'inner', 'inner_business_NN.md'),
      modelFrontmatter(),
      'utf-8',
    )

    const result = await syncWorkspaceManifest(rootDir, { dry_run: true })

    expect(result.changes).toEqual([
      { kind: 'added', path: 'acme_business_NN.md', name: 'Acme Business Model' },
    ])
  })

  it('takes only domaiNN_NN.md as the manifest, never a workspace*/domain* prefix match', async () => {
    await writeFile(join(rootDir, 'workspace_NN.md'), ['# NN Models', ''].join('\n'), 'utf-8')
    await writeFile(join(rootDir, 'acme_business_NN.md'), modelFrontmatter(), 'utf-8')

    const result = await syncWorkspaceManifest(rootDir, { dry_run: true })

    expect(result.manifest_path).toBe('')
    expect(result.changes).toEqual([])
  })

  it('reconciles into canonical # NN kNNowledge section when present (#246)', async () => {
    await writeFile(
      join(rootDir, 'domaiNN_NN.md'),
      ['# NN domaiNN', 'Desc', '', '# NN kNNowledge', ''].join('\n'),
      'utf-8',
    )
    await writeFile(join(rootDir, 'acme_business_NN.md'), modelFrontmatter(), 'utf-8')

    await syncWorkspaceManifest(rootDir, { dry_run: false })
    const updated = await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')

    expect(updated).toContain('## NN kNNowledge: Acme Business Model')
    expect(updated).toContain('blueprint:: [[business_V_0-2-0]]')
    expect(updated).not.toContain('# NN Models')
  })

  const FOUR_SECTION_MANIFEST = [
    '# NN kNNowledge',
    '',
    '## NN kNNowledge: Existing',
    '<!-- nn:auto -->',
    'path:: existing_business_NN.md',
    'blueprint:: [[business_V_0-2-0]]',
    'status:: active',
    '',
    '# NN Sources',
    '',
    '## NN Sources: Sources Catalog',
    'path:: sources/sources_NN.md',
    '',
    '# NN Procedures',
    '',
    '## NN Procedures: Procedures Catalog',
    'path:: procedures_NN.md',
    '',
    '# NN Artifacts',
    '',
    '## NN Artifacts: Artifacts Catalog',
    'path:: artifacts/artifacts_NN.md',
    '',
  ].join('\n')

  async function writeCatalog(
    relPath: string,
    parentSpecName: string,
    title: string,
  ): Promise<void> {
    const slash = relPath.lastIndexOf('/')
    await mkdir(join(rootDir, slash < 0 ? '' : relPath.slice(0, slash)), { recursive: true })
    await writeFile(
      join(rootDir, relPath),
      [
        '---',
        'level: 3',
        'parent_spec:',
        `  name: "${parentSpecName}"`,
        `title: "${title}"`,
        '---',
      ].join('\n'),
      'utf-8',
    )
  }

  async function writeCatalogDomain(): Promise<void> {
    await writeCatalog('sources/sources_NN.md', 'sources', 'Sources Catalog')
    await writeCatalog('procedures_NN.md', 'procedures', 'Procedures Catalog')
    await writeCatalog('artifacts/artifacts_NN.md', 'artifacts', 'Artifacts Catalog')
    await writeFile(join(rootDir, 'existing_business_NN.md'), modelFrontmatter(), 'utf-8')
  }

  it('owns all four sections: a kNNowledge sync keeps the three catalog sections byte-identical', async () => {
    await writeFile(join(rootDir, 'domaiNN_NN.md'), FOUR_SECTION_MANIFEST, 'utf-8')
    await writeCatalogDomain()
    await writeFile(join(rootDir, 'acme_business_NN.md'), modelFrontmatter(), 'utf-8')

    const result = await syncWorkspaceManifest(rootDir, { dry_run: false })

    expect(result.changes).toEqual([
      { kind: 'added', path: 'acme_business_NN.md', name: 'Acme Business Model' },
    ])
    expect(result.written).toBe(true)
    const updated = await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')
    expect(updated).toContain('## NN kNNowledge: Acme Business Model')
    expect(
      updated.endsWith(FOUR_SECTION_MANIFEST.slice(FOUR_SECTION_MANIFEST.indexOf('# NN Sources'))),
    ).toBe(true)
  })

  it('adds the missing catalog pointer inside the section the manifest already declares', async () => {
    await writeFile(
      join(rootDir, 'domaiNN_NN.md'),
      [
        '# NN kNNowledge',
        '',
        '# NN Sources',
        '',
        '# NN Artifacts',
        '',
        '## NN Artifacts: Old',
        'path:: artifacts/old_artifacts_NN.md',
        '',
      ].join('\n'),
      'utf-8',
    )
    await writeCatalog('sources/sources_NN.md', 'sources', 'Sources Catalog')

    const result = await syncWorkspaceManifest(rootDir, { dry_run: false })

    expect(result.changes).toEqual([
      { kind: 'added', path: 'sources/sources_NN.md', name: 'Sources Catalog' },
      {
        kind: 'missing-target',
        path: 'artifacts/old_artifacts_NN.md',
        name: 'Old',
        reason: 'no catalog document discovered, entry not tool-owned',
      },
    ])
    const updated = await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')
    expect(updated).toContain(
      '# NN Sources\n\n## NN Sources: Sources Catalog\n<!-- nn:auto -->\npath:: sources/sources_NN.md\n\n# NN Artifacts',
    )
    expect(updated).not.toContain('# NN Procedures')
    expect(updated).toContain('path:: artifacts/old_artifacts_NN.md')
  })

  it('reports a catalog pointer with no document and does not write when nothing else changes', async () => {
    const manifest = [
      '# NN kNNowledge',
      '',
      '# NN Artifacts',
      '',
      '## NN Artifacts: Old',
      'path:: artifacts/old_artifacts_NN.md',
      '',
    ].join('\n')
    await writeFile(join(rootDir, 'domaiNN_NN.md'), manifest, 'utf-8')

    const result = await syncWorkspaceManifest(rootDir, { dry_run: false })

    expect(result.changes).toEqual([
      {
        kind: 'missing-target',
        path: 'artifacts/old_artifacts_NN.md',
        name: 'Old',
        reason: 'no catalog document discovered, entry not tool-owned',
      },
    ])
    expect(result.written).toBe(false)
    expect(result.diff).toBeUndefined()
    expect(await readFile(join(rootDir, 'domaiNN_NN.md'), 'utf-8')).toBe(manifest)
  })
})

describe('buildUnifiedDiff', () => {
  it('returns an empty string when contents are identical', () => {
    expect(buildUnifiedDiff('same', 'same', 'domaiNN_NN.md')).toBe('')
  })

  it('produces a single-hunk diff around the changed region', () => {
    const oldContent = ['a', 'b', 'c'].join('\n')
    const newContent = ['a', 'b', 'c', 'd'].join('\n')
    const diff = buildUnifiedDiff(oldContent, newContent, 'domaiNN_NN.md')
    expect(diff).toContain('--- a/domaiNN_NN.md')
    expect(diff).toContain('+++ b/domaiNN_NN.md')
    expect(diff).toContain('+d')
  })
})
