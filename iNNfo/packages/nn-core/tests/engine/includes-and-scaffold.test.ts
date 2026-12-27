import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { validateKnowledge, validateBlueprint } from '../../src/changeset/engine/validate.js'
import { applyChange } from '../../src/changeset/engine/apply-change.js'
import { computeProposalSha, serializeChangeset } from '../../src/index.js'
import { readFileSync } from 'node:fs'

// Retired published specs (removed from iNNfo/specs); kept as fixtures for this suite.
const SHIPPED_SPECS = join(import.meta.dirname!, '..', 'fixtures', 'legacy-specs')
const L1 = readFileSync(join(SHIPPED_SPECS, 'iNNfo_V_0-1-0_NN.md'), 'utf-8')
// The Level-0 parent L1 pins: a domaiNN resolves the whole chain from its own specs/.
const L0 = readFileSync(join(SHIPPED_SPECS, 'defiNNe_V_0-1-0_NN.md'), 'utf-8')

describe('MCP — includes composition + init_model scaffolding', () => {
  let root: string
  let specsDir: string
  const origCache = process.env.INNFO_CACHE_DIR

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'innfo-mcp-inc-'))
    specsDir = join(root, 'specs')
    await mkdir(specsDir, { recursive: true })
    // The add_model apply path writes the model under kNNowledge/.
    await mkdir(join(root, 'kNNowledge'), { recursive: true })
    await writeFile(join(specsDir, 'iNNfo_V_0-1-0_NN.md'), L1)
    await writeFile(join(specsDir, 'defiNNe_V_0-1-0_NN.md'), L0)
    // Hermetic temp cache: file:// template saves must never leak into the
    // shared OS temp cache seen by other suites.
    process.env.INNFO_CACHE_DIR = join(root, 'isolated-cache')
  })

  afterEach(async () => {
    if (origCache !== undefined) process.env.INNFO_CACHE_DIR = origCache
    else delete process.env.INNFO_CACHE_DIR
    await rm(root, { recursive: true, force: true })
  })

  const l1Url = () =>
    'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-1-0_NN.md'

  async function writeTemplate(name: string, body: string, extraFm = ''): Promise<string> {
    const file = join(specsDir, `${name}_NN.md`)
    await writeFile(
      file,
      `---\nspec_version: "V_0-1-0"\nlevel: 2\ntitle: "${name}"\nparent_spec:\n  name: "iNNfo_V_0-1-0"\n  url: "${l1Url()}"\n${extraFm}---\n\n${body}\n`,
    )
    return pathToFileURL(file).href
  }

  it('validate_template reports a *diverging* includes name collision as an error', async () => {
    // iNNfo_V_0-2-0: a same-named Definition with a DIFFERENT body across two
    // sources is still a collision ERROR (naming both sources).
    await writeTemplate(
      'base_roles_a',
      '# NN Concept Definition\n## NN Concept Definition: Roles\ntype:: list\n',
    )
    await writeTemplate(
      'base_roles_b',
      '# NN Concept Definition\n## NN Concept Definition: Roles\ntype:: weight\n',
    )
    await writeTemplate(
      'composite_roles',
      '# NN Concept Definition\n## NN Concept Definition: Extra\ntype:: list\n',
      'includes:\n  - name: "base_roles_a"\n    url: ""\n  - name: "base_roles_b"\n    url: ""\n',
    )

    const res = await validateBlueprint(root, undefined, undefined, undefined) // needs id/content
    expect(res.valid).toBe(false) // no input → error, sanity

    const byContent = await validateBlueprint(
      root,
      undefined,
      await readFile(join(specsDir, 'composite_roles_NN.md'), 'utf-8'),
      undefined,
    )
    expect(
      byContent.errors.some((e) => /Roles/.test(e.message) && /base_roles/i.test(e.message)),
    ).toBe(true)
  })

  it('validate_template silently merges an AST-identical duplicate across includes', async () => {
    // iNNfo_V_0-2-0: two sources declaring a byte-identical Definition merge
    // into one entry — no collision error.
    await writeTemplate(
      'twin_roles_a',
      '# NN Concept Definition\n## NN Concept Definition: Roles\ntype:: list\n',
    )
    await writeTemplate(
      'twin_roles_b',
      '# NN Concept Definition\n## NN Concept Definition: Roles\ntype:: list\n',
    )
    await writeTemplate(
      'composite_twin_roles',
      '# NN Concept Definition\n## NN Concept Definition: Extra\ntype:: list\n',
      'includes:\n  - name: "twin_roles_a"\n    url: ""\n  - name: "twin_roles_b"\n    url: ""\n',
    )

    const byContent = await validateBlueprint(
      root,
      undefined,
      await readFile(join(specsDir, 'composite_twin_roles_NN.md'), 'utf-8'),
      undefined,
    )
    expect(byContent.errors.some((e) => /Roles/.test(e.message) && /includes/i.test(e.path))).toBe(
      false,
    )
  })

  it('add_model scaffolds a body (sections, markers, no index) and validates its output', async () => {
    const tplUrl = await writeTemplate(
      'demo_tpl',
      [
        '# NN Concept Definition',
        '## NN Concept Definition: Overview',
        'type:: text',
        '## NN Concept Definition: Item',
        'type:: list',
        '',
        '# NN Field Definition',
        '## NN Field Definition: status',
        'concept:: Item',
        'type:: select',
        'options:: [todo, done]',
        '',
        '# NN Marker Definition',
        '## NN Marker Definition: priority',
        'applies_to:: [Element]',
      ].join('\n'),
    )

    // The add_model changeset is the only way to create a model now: one change, sealed,
    // then applied through the normal apply path (what init_knowledge used to wrap).
    // The scaffolded model must be recorded as created through a real changeset, so the
    // proposal is written and applied inside the domain.
    const changesDir = join(root, 'changes')
    await mkdir(changesDir, { recursive: true })
    const change: ChangeItem = {
      id: 'c-01',
      op: 'add_model',
      target: 'my_model_demo_tpl',
      blueprint_url: tplUrl,
      blueprint_name: 'demo_tpl',
      name: 'My Model',
      evidence: 'decision',
    }
    const doc = {
      frontmatter: {
        spec_version: 'V_0-4-0',
        level: 3 as const,
        parent_spec: { name: 'changes' as const, url: 'https://example.test/changes/spec_NN.md' },
        blueprint_version: 'V_0-3-0',
        status: 'proposed' as const,
        proposal_sha: computeProposalSha([change]),
      },
      changes: [change],
    }
    await writeFile(join(changesDir, 'scaffold_changes_NN.md'), serializeChangeset(doc), 'utf-8')
    const applied = await applyChange(root, 'changes/scaffold_changes_NN.md')

    expect(applied.success).toBe(true)
    expect(applied.status).toBe('applied')
    expect(applied.createdModels).toEqual(['my_model_demo_tpl'])
    const content = await readFile(applied.newPath!, 'utf-8')
    // Version-aware scaffold (validator-robustness): frontmatter versions are
    // inferred from the resolved parent template (stamped V_0-1-0 above).
    expect(content).toContain('spec_version: "V_0-1-0"')
    expect(content).toContain('knowledge_slug: "my-model-demo-tpl"')
    expect(content).toMatch(/knowledge_version: "V_0-1-0"/)
    expect(content).not.toContain('# NN index')
    expect(content).toContain('# NN Overview')
    // No invented element: a seeded `Example Item` would carry a slug no change recorded.
    expect(content).not.toContain('## NN Item:')
    expect(content).not.toContain('Example')
    // A select field with options is not seeded with `options[0]`: the scaffold
    // writes no value it was not given.
    expect(content).not.toContain('status::')
    expect(content).not.toContain('# NN matrices: item-markers matrix')
    // the freshly scaffolded model passes validation (hygiene + schema)
    const validated = await validateKnowledge(root, 'my_model_demo_tpl')
    expect(validated.valid).toBe(true)
  })
})
