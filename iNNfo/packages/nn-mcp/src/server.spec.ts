import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest'
import { join, resolve } from 'node:path'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { readFile, readdir, rm, mkdir, writeFile } from 'node:fs/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { CHANGE_OPS } from '@cognnitive/nn-core'

const rootDir = join(import.meta.dirname!, '..', 'temp-test-server')
const specsDir = join(rootDir, 'specs')
/** The marker `isDomainRoot` reads: without it the root is not a domaiNN. */
const ENTRYPOINT = ['---', 'title: "test domaiNN"', '---', ''].join('\n')
process.env.INNFO_DOMAIN_DIR = rootDir

const { server, toolDefinitions, resolveRootDir } = await import('./server')

const pkgVersion = JSON.parse(
  await readFile(join(import.meta.dirname!, '..', 'package.json'), 'utf-8'),
).version

function textOf(result: CallToolResult): string {
  const first = result.content[0]
  if (!first || first.type !== 'text') throw new Error('Expected text content')
  return first.text
}

/** Write the level-1 + level-0 spec chain locally so resolution never hits the network. */
async function stubSpecChain() {
  await writeFile(
    join(specsDir, 'iNNfo_V_0-3-0_NN.md'),
    [
      '---',
      'spec_version: "V_0-3-0"',
      'level: 1',
      'title: "Local iNNfo Spec"',
      'parent_spec:',
      '  name: "defiNNition_V_0-1-0"',
      '  url: "https://example.com/defiNNition_V_0-1-0_NN.md"',
      '---',
    ].join('\n'),
    'utf-8',
  )
  await writeFile(
    join(specsDir, 'defiNNition_V_0-1-0_NN.md'),
    ['---', 'spec_version: "V_0-1-0"', 'level: 0', 'title: "Local defiNNition Spec"', '---'].join(
      '\n',
    ),
    'utf-8',
  )
}

/** Write a level-2 business blueprint (declaring a "Work" list concept)
 * resolving up to the stubbed level-1 chain â€” fully resolvable locally. */
async function stubBlueprintChain() {
  await writeFile(
    join(specsDir, 'business_V_0-2-0_NN.md'),
    [
      '---',
      'spec_version: "V_0-2-0"',
      'level: 2',
      'title: "Local Business Blueprint"',
      'parent_spec:',
      '  name: "iNNfo_V_0-3-0"',
      '  url: "https://example.com/iNNfo_V_0-3-0_NN.md"',
      '---',
      '',
      '# NN Concept Definition',
      '',
      '## NN Concept Definition: Work',
      'type:: list',
      '',
    ].join('\n'),
    'utf-8',
  )
  await stubSpecChain()
}

/** A minimal, valid iNNfo knowledge document instantiating the "Work" concept. */
const MUTABLE_KNOWLEDGE_CONTENT = [
  '---',
  'spec_version: "V_0-3-0"',
  'level: 3',
  'knowledge_version: "V_0-0-1"',
  'title: "Test"',
  'parent_spec:',
  '  name: "business_V_0-2-0"',
  '  url: "https://example.com/business_V_0-2-0_NN.md"',
  '---',
  '',
  '# NN index',
  '* [[Work]]',
  '',
  '# NN Work',
  '## NN Work: Triage',
  '  First element.',
  '',
].join('\n')

describe('nn-mcp server (dispatch/handler layer, real MCP client/server round-trip)', () => {
  let client: Client
  const origCache = process.env.INNFO_CACHE_DIR

  beforeAll(async () => {
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
    client = new Client({ name: 'test-client', version: '1.0.0' }, { capabilities: {} })
    await Promise.all([client.connect(clientTransport), server.connect(serverTransport)])
  })

  afterAll(async () => {
    await client.close()
  })

  beforeEach(async () => {
    process.env.INNFO_CACHE_DIR = join(rootDir, 'isolated-cache')
    await rm(rootDir, { recursive: true, force: true })
    await mkdir(specsDir, { recursive: true })
    // The server this suite drives is a real one that writes: a mutating tool refuses
    // a root with no domaiNN_NN.md, so the fixture is the domaiNN it claims to be. The
    // tests that need a root WITHOUT the marker write and remove it themselves.
    await writeFile(join(rootDir, 'domaiNN_NN.md'), ENTRYPOINT, 'utf-8')
    vi.restoreAllMocks()
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled in tests'))
  })

  afterEach(async () => {
    if (origCache !== undefined) process.env.INNFO_CACHE_DIR = origCache
    else delete process.env.INNFO_CACHE_DIR
    await rm(rootDir, { recursive: true, force: true })
  })

  it('reports the package.json version in the initialize handshake', async () => {
    const info = client.getServerVersion()
    expect(info).toBeDefined()
    expect(info?.version).toBe(pkgVersion)
  })

  it('lists exactly the 33 canonical tools and no retired names', async () => {
    const { tools } = await client.listTools()
    const names = tools.map((t) => t.name).sort()
    expect(names).toEqual(toolDefinitions.map((t) => t.name).sort())
    expect(tools).toHaveLength(34)

    const canonicalNames = [
      'list_knowledge',
      'read_knowledge',
      'get_spec',
      'get_blueprint',
      'validate_knowledge',
      'validate_procedure',
      'apply_change',
      'regenerate_console',
      'propose_changeset',
      'withdraw_changeset',
      'supersede_changeset',
      'init_domain',
      'validate_knowledge_url',
      'validate_blueprint',
      'list_blueprints',
      'hydrate_blueprint',
      'sync_domain_manifest',
      'check_domain',
      'query_units',
      'cognitivize',
      'read_lineage',
      'resolve_sources',
      'list_blueprint_procedures',
      'list_blueprint_skills',
      'resolve_effective',
      'explain',
      'procedure_start',
      'procedure_state',
      'procedure_record',
      'procedure_pending',
      'import_console',
      'render_template',
      'publish_render',
      'record_artifact',
    ].sort()
    expect(names).toEqual(canonicalNames)

    // Verify all 34 tools declare MCP tool annotations with readOnlyHint
    for (const tool of tools) {
      expect(tool.annotations).toBeDefined()
      expect(typeof tool.annotations?.readOnlyHint).toBe('boolean')
    }

    // Verify retired names are not present
    const retired = [
      // Removed 2026-12-01: it scaffolded one placeholder element per concept, which
      // wrote junk into user content and, on a blueprint declaring two or more
      // distributed concepts, produced a model check_domain rejects with
      // MIXED_INSTANCE_MODEL. Models are created through a propose_changeset
      // add_model changeset and applied by apply_change.
      'init_knowledge',
      'record_feedback_verdict',
      'evaluate_feedback_items',
      'list_models',
      'read_model',
      'init_model',
      'validate_model',
      'validate_model_url',
      'get_template',
      'validate_template',
      'list_templates',
      'hydrate_template',
      'list_template_procedures',
      'list_template_skills',
      'sync_workspace_manifest',
      'check_workspace',
      'migrate_domain',
      'build_console_payload',
      'prune_changesets',
    ]
    for (const r of retired) {
      expect(names).not.toContain(r)
    }
  })

  it('propose_changeset names every operation the engine accepts, so none stays invisible', async () => {
    const { tools } = await client.listTools()
    const propose = tools.find((t) => t.name === 'propose_changeset')
    expect(propose).toBeDefined()
    const description = propose?.description ?? ''
    for (const op of CHANGE_OPS) {
      if (op === 'review_gate') {
        // The console reviewer writes verdicts; propose_changeset refuses them.
        expect(description).not.toContain('review_gate')
        continue
      }
      expect(description, `propose_changeset description omits "${op}"`).toMatch(
        new RegExp(`\\b${op}\\b`),
      )
    }
  })

  it('declares one name per parameter: no alias, no in_place, no intent', async () => {
    const { tools } = await client.listTools()
    const removed = ['root', 'changeset_path', 'model_id', 'model_path', 'in_place', 'intent']
    for (const tool of tools) {
      const props = Object.keys(
        (tool.inputSchema as { properties?: Record<string, unknown> }).properties ?? {},
      )
      for (const name of removed) expect(props, `${tool.name}.${name}`).not.toContain(name)
      expect(JSON.stringify(tool.inputSchema), tool.name).not.toMatch(/alias for/)
    }
    const read = tools.find((t) => t.name === 'read_knowledge')!
    expect(Object.keys((read.inputSchema as { properties: object }).properties)).not.toContain(
      'knowledge_id',
    )
  })

  it('ignores a removed alias instead of reading it', async () => {
    const read = await client.callTool({
      name: 'read_knowledge',
      arguments: { knowledge_id: 'anything' },
    })
    expect(read.isError).toBe(true)
    expect(textOf(read as CallToolResult)).toBe('Missing required argument: id')
    const apply = await client.callTool({
      name: 'apply_change',
      arguments: { changeset_path: 'changes/does_not_exist_changes_NN.md' },
    })
    expect(textOf(apply as CallToolResult)).toMatch(/Missing required arguments/)
  })

  it('returns an isError result for a retired or unknown tool name', async () => {
    const result1 = await client.callTool({ name: 'get_template', arguments: {} })
    expect(result1.isError).toBe(true)
    expect(textOf(result1 as CallToolResult)).toBe('Unknown tool: get_template')

    const result2 = await client.callTool({ name: 'list_models', arguments: {} })
    expect(result2.isError).toBe(true)
    expect(textOf(result2 as CallToolResult)).toBe('Unknown tool: list_models')
  })

  describe('procedure runner dispatch', () => {
    it('procedure_state is read-only and answers a structured isError refusal for an unknown run', async () => {
      const tools = (await client.listTools()).tools
      expect(tools.find((t) => t.name === 'procedure_state')?.annotations?.readOnlyHint).toBe(true)
      expect(tools.find((t) => t.name === 'procedure_record')?.annotations?.readOnlyHint).toBe(
        false,
      )
      const result = await client.callTool({
        name: 'procedure_state',
        arguments: { run: 'ghost', domain: rootDir },
      })
      expect(result.isError).toBe(true)
      expect(JSON.parse(textOf(result as CallToolResult))).toMatchObject({
        version: 'innfo-procedure-state@1',
        ok: false,
        code: 'RUN_NOT_FOUND',
      })
      const record = await client.callTool({
        name: 'procedure_record',
        arguments: { run: 'ghost', action: 'jump', domain: rootDir },
      })
      expect(JSON.parse(textOf(record as CallToolResult))).toMatchObject({ code: 'INVALID_ACTION' })
    })
  })

  describe('resolve_effective and explain dispatch', () => {
    it('resolve over the server domain root; explain carries the same trace; failures are structured isError results', async () => {
      await writeFile(join(rootDir, 'domaiNN_NN.md'), '---\ntitle: t\n---\n# t\n', 'utf-8')
      await writeFile(
        join(rootDir, 'root_scope_NN.md'),
        '---\nlevel: 3\nscope: true\n---\n\n# NN Settings\n\n## NN Settings: Root\ncolor:: red\n',
        'utf-8',
      )
      const args = { path: 'note_NN.md', key: 'color', strategy: 'override' }

      const value = await client.callTool({ name: 'resolve_effective', arguments: args })
      expect(value.isError).toBeFalsy()
      const valueBody = JSON.parse(textOf(value as CallToolResult))
      expect(valueBody).toMatchObject({
        version: 'innfo-resolve-effective@1',
        ok: true,
        present: true,
        value: 'red',
      })

      const explained = await client.callTool({ name: 'explain', arguments: args })
      const explainBody = JSON.parse(textOf(explained as CallToolResult))
      expect(explainBody.version).toBe('innfo-explain@1')
      expect(explainBody.trace).toEqual(valueBody.trace)
      expect(explainBody.chain).toEqual([
        { id: '', kind: 'root', doc: 'root_scope_NN.md', isolate: false },
      ])

      const outside = await client.callTool({
        name: 'resolve_effective',
        arguments: { ...args, path: '../elsewhere_NN.md' },
      })
      expect(outside.isError).toBe(true)
      expect(JSON.parse(textOf(outside as CallToolResult))).toMatchObject({
        ok: false,
        code: 'PATH_OUTSIDE_SCOPE',
      })

      const missing = await client.callTool({ name: 'explain', arguments: {} })
      expect(missing.isError).toBe(true)
      expect(JSON.parse(textOf(missing as CallToolResult))).toMatchObject({
        ok: false,
        code: 'INVALID_ARGUMENT',
      })
    })
  })

  describe('list_blueprint_procedures path dispatch', () => {
    it('lists the root procedures/ as the root scope with a path; a path outside any domaiNN is an isError result', async () => {
      await writeFile(join(rootDir, 'domaiNN_NN.md'), '---\ntitle: t\n---\n# t\n', 'utf-8')
      await mkdir(join(rootDir, 'procedures'), { recursive: true })
      await writeFile(
        join(rootDir, 'procedures', 'close-month_procedures_NN.md'),
        '---\nlevel: 3\ntitle: Close Month\n---\n',
        'utf-8',
      )

      const scoped = await client.callTool({
        name: 'list_blueprint_procedures',
        arguments: { path: 'note_NN.md' },
      })
      expect(scoped.isError).toBeFalsy()
      const body = JSON.parse(textOf(scoped as CallToolResult))
      expect(body.version).toBe('innfo-list-blueprint-procedures@1')
      expect(body.procedures).toMatchObject([
        { id: 'close-month', source_kind: 'scope', source: '', status: 'selected' },
      ])

      const outside = await client.callTool({
        name: 'list_blueprint_procedures',
        arguments: { path: '../elsewhere_NN.md' },
      })
      expect(outside.isError).toBe(true)
      expect(JSON.parse(textOf(outside as CallToolResult))).toMatchObject({
        ok: false,
        code: 'PATH_OUTSIDE_SCOPE',
      })
    })

    it.each([['domain']])(
      'refuses %s together with path: the scoped listing is bound to the server root',
      async (override) => {
        await writeFile(join(rootDir, 'domaiNN_NN.md'), '---\ntitle: t\n---\n# t\n', 'utf-8')
        const other = mkdtempSync(join(tmpdir(), 'nn-other-domain-'))
        try {
          writeFileSync(join(other, 'domaiNN_NN.md'), '---\ntitle: t\n---\n# t\n')
          mkdirSync(join(other, 'procedures'))
          writeFileSync(
            join(other, 'procedures', 'secret_procedures_NN.md'),
            '---\nlevel: 3\n---\n',
          )
          const result = await client.callTool({
            name: 'list_blueprint_procedures',
            arguments: { path: 'note_NN.md', [override]: other },
          })
          expect(result.isError).toBe(true)
          const body = JSON.parse(textOf(result as CallToolResult))
          expect(body).toMatchObject({ ok: false, code: 'INVALID_ARGUMENT' })
          expect(JSON.stringify(body)).not.toContain('secret')
        } finally {
          rmSync(other, { recursive: true, force: true })
        }
      },
    )

    it.each([[''], [42], [null], [{}]])(
      'answers a structured INVALID_ARGUMENT for path %j instead of falling back to the unscoped listing',
      async (path) => {
        const result = await client.callTool({
          name: 'list_blueprint_procedures',
          arguments: { path },
        })
        expect(result.isError).toBe(true)
        expect(JSON.parse(textOf(result as CallToolResult))).toMatchObject({
          ok: false,
          code: 'INVALID_ARGUMENT',
        })
      },
    )
  })

  describe('list_blueprint_procedures: package procedures are visible (#1601)', () => {
    /** A root with the `procedures` package carried flat: an undeclared SOP and the guide. */
    async function domainWithProceduresPackage(): Promise<void> {
      await writeFile(join(rootDir, 'domaiNN_NN.md'), ENTRYPOINT, 'utf-8')
      const pkg = join(rootDir, 'specs', 'bluepriNNts', 'procedures')
      await mkdir(join(pkg, 'procedures'), { recursive: true })
      await writeFile(
        join(pkg, 'spec_NN.md'),
        '---\nlevel: 2\nspec_version: "V_0-1-0"\nblueprint_version: "V_0-1-0"\ntitle: "Procedures"\n---\n',
        'utf-8',
      )
      for (const name of ['document_sop_procedures_NN.md', 'usage_procedures_NN.md']) {
        await writeFile(
          join(pkg, 'procedures', name),
          `---\nlevel: 3\ntitle: "${name}"\n---\n\n# NN Procedure\n`,
          'utf-8',
        )
      }
    }

    it('the unscoped listing discovers a procedures folder that is itself a bluepriNNt package', async () => {
      await domainWithProceduresPackage()

      const result = await client.callTool({
        name: 'list_blueprint_procedures',
        arguments: { domain: rootDir },
      })
      expect(result.isError).toBeFalsy()
      const procedures = JSON.parse(textOf(result as CallToolResult)).procedures as Array<{
        id: string
        source_template?: string
        path?: string
      }>
      expect(procedures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: 'document-sop',
            path: 'procedures/document_sop_procedures_NN.md',
            source_template: 'procedures',
          }),
        ]),
      )
    })

    it('the scoped listing carries the floor of a root whose scope document names its package', async () => {
      await domainWithProceduresPackage()
      // The scope marker's `parent_spec` is the innermost values document: the floor follows it.
      await writeFile(
        join(rootDir, 'note_NN.md'),
        '---\nlevel: 3\ntitle: "Note"\nscope: true\nparent_spec:\n  name: "procedures_V_0-1-0"\n  url: "specs/bluepriNNts/procedures/spec_NN.md"\n---\n',
        'utf-8',
      )

      // The scoped listing is bound to the server root and refuses `domain`; point the root here.
      const previous = process.env.INNFO_DOMAIN_DIR
      process.env.INNFO_DOMAIN_DIR = rootDir
      let scoped: CallToolResult
      try {
        scoped = (await client.callTool({
          name: 'list_blueprint_procedures',
          arguments: { path: 'note_NN.md' },
        })) as CallToolResult
      } finally {
        if (previous === undefined) delete process.env.INNFO_DOMAIN_DIR
        else process.env.INNFO_DOMAIN_DIR = previous
      }
      expect(scoped.isError).toBeFalsy()
      const procedures = JSON.parse(textOf(scoped as CallToolResult)).procedures as Array<{
        id: string
        source_kind: string
        source: string
        status: string
      }>
      expect(procedures).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: 'document-sop',
            source_kind: 'blueprint',
            source: 'bluepriNNt:procedures',
            status: 'selected',
          }),
          // The guide's id carries its package, so no other package's guide shadows it.
          expect.objectContaining({
            id: 'procedures-usage',
            source_kind: 'blueprint',
            source: 'bluepriNNt:procedures',
            status: 'selected',
          }),
        ]),
      )
    })
  })

  describe('apply_change dispatch (changeset vs legacy bare calls)', () => {
    it('rejects when neither changeset nor (id, op) is provided', async () => {
      const result = await client.callTool({ name: 'apply_change', arguments: {} })
      expect(result.isError).toBe(true)
      expect(textOf(result as CallToolResult)).toMatch(/Missing required arguments/)
    })

    it('routes changeset to the changeset engine', async () => {
      const result = await client.callTool({
        name: 'apply_change',
        arguments: { changeset: 'changes/does_not_exist_changes_NN.md' },
      })
      expect(textOf(result as CallToolResult)).toMatch(/Failed to read changeset file/)
    })
  })

  describe('verdicts are never produced or synthesized by an agent tool', () => {
    const verdict = {
      id: 'c-01',
      op: 'review_gate',
      target: 'acme@scene-1',
      gate: 'script',
      verdict: 'approved',
      reviewed_hash: 'a'.repeat(64),
    }

    it('propose_changeset refuses a review_gate with GATE_VERDICT_REFUSED and writes nothing', async () => {
      await stubBlueprintChain()
      const result = await client.callTool({
        name: 'propose_changeset',
        arguments: { operations: [verdict], open: false },
      })
      expect(result.isError).toBe(true)
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.code).toBe('GATE_VERDICT_REFUSED')
      // Nothing was written: the changes/ directory does not exist.
      expect(() => readFileSync(join(rootDir, 'changes'), 'utf-8')).toThrow()
    })

    it('a bare-intent apply_change op rejects a review_gate with GATE_VERDICT_REFUSED', async () => {
      const result = await client.callTool({
        name: 'apply_change',
        arguments: {
          id: 'acme',
          op: 'review_gate',
          args: { gate: 'script', verdict: 'approved', reviewed_hash: 'a'.repeat(64) },
          open: false,
        },
      })
      expect(result.isError).toBe(true)
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.code).toBe('GATE_VERDICT_REFUSED')
    })

    it('a changeset file path is still routed to the engine (human console download)', async () => {
      const result = await client.callTool({
        name: 'apply_change',
        arguments: { changeset: 'changes/missing_changes_NN.md' },
      })
      expect(textOf(result as CallToolResult)).not.toMatch(/GATE_VERDICT_REFUSED/)
      expect(textOf(result as CallToolResult)).toMatch(/Failed to read changeset file/)
    })
  })

  describe('list_knowledge', () => {
    const docFrontmatter = [
      '---',
      'spec_version: "V_0-3-0"',
      'level: 3',
      'parent_spec:',
      '  name: business_V_0-2-0',
      '  url: https://example.com/business_V_0-2-0_NN.md',
      '---',
      '',
    ].join('\n')

    const writeEntrypoint = (dir: string) =>
      writeFile(join(dir, 'domaiNN_NN.md'), ENTRYPOINT, 'utf-8')

    it('scans the configured domain and returns knowledge info enveloped under "knowledge"', async () => {
      await writeEntrypoint(rootDir)
      const kDir = join(rootDir, 'kNNowledge')
      await mkdir(kDir, { recursive: true })
      await writeFile(join(kDir, 'Alpha_V_1-0-0_business_NN.md'), docFrontmatter, 'utf-8')
      await writeFile(join(kDir, 'Beta_V_1-0-0_business_NN.md'), docFrontmatter, 'utf-8')

      const result = await client.callTool({ name: 'list_knowledge', arguments: {} })
      expect(result.isError).toBeFalsy()
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.version).toBe('innfo-list-knowledge@1')
      expect(parsed.ok).toBe(true)
      expect(parsed.root).toBe(rootDir)
      expect(parsed.knowledge.map((m: { id: string }) => m.id)).toEqual([
        'Alpha_V_1-0-0_business',
        'Beta_V_1-0-0_business',
      ])
    })

    it('honors an explicit domain root override', async () => {
      const otherRoot = join(rootDir, 'other-domain')
      await mkdir(otherRoot, { recursive: true })
      await writeEntrypoint(otherRoot)
      await writeFile(join(otherRoot, 'Only_V_1-0-0_NN.md'), docFrontmatter, 'utf-8')

      const result = await client.callTool({
        name: 'list_knowledge',
        arguments: { domain: otherRoot },
      })
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.version).toBe('innfo-list-knowledge@1')
      expect(parsed.root).toBe(otherRoot)
      expect(parsed.knowledge.map((m: { id: string }) => m.id)).toEqual(['Only_V_1-0-0'])
    })

    it('reports NO_DOMAIN_ROOT with the resolved root instead of a bare empty list', async () => {
      // Without a domaiNN_NN.md a scan there finds no model, and `knowledge: []` alone
      // would read as "no such model exists".
      await rm(join(rootDir, 'domaiNN_NN.md'), { force: true })
      const result = await client.callTool({ name: 'list_knowledge', arguments: {} })
      expect(result.isError).toBe(true)
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed).toMatchObject({ ok: false, code: 'NO_DOMAIN_ROOT', root: rootDir })
      expect(parsed.knowledge).toEqual([])
      expect(parsed.detail).toContain(rootDir)
    })

    it('reports NO_MODELS when the domaiNN holds no model document', async () => {
      await writeEntrypoint(rootDir)

      const result = await client.callTool({ name: 'list_knowledge', arguments: {} })
      expect(result.isError).toBe(true)
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed).toMatchObject({ ok: false, code: 'NO_MODELS', root: rootDir })
      expect(parsed.knowledge).toEqual([])
    })

    it('keeps a plain empty list for an empty collection of a real domaiNN', async () => {
      await writeEntrypoint(rootDir)
      const kDir = join(rootDir, 'kNNowledge')
      await mkdir(kDir, { recursive: true })
      await writeFile(join(kDir, 'Alpha_V_1-0-0_business_NN.md'), docFrontmatter, 'utf-8')

      const result = await client.callTool({
        name: 'list_knowledge',
        arguments: { collection: 'Nothing' },
      })
      expect(result.isError).toBeFalsy()
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed).toMatchObject({ ok: true, root: rootDir })
      expect(parsed.knowledge).toEqual([])
    })
  })

  describe('read_knowledge', () => {
    it('returns an isError result when id is missing', async () => {
      const result = await client.callTool({ name: 'read_knowledge', arguments: {} })
      expect(result.isError).toBe(true)
      expect(textOf(result as CallToolResult)).toBe('Missing required argument: id')
    })

    it('returns an isError result when the knowledge document does not exist', async () => {
      const result = await client.callTool({ name: 'read_knowledge', arguments: { id: 'Nope' } })
      expect(result.isError).toBe(true)
      expect(textOf(result as CallToolResult)).toBe('Knowledge document not found: Nope')
    })

    it('parses and returns a knowledge document by id with innfo-read-knowledge@1 envelope', async () => {
      await writeFile(join(rootDir, 'Sample_NN.md'), MUTABLE_KNOWLEDGE_CONTENT, 'utf-8')
      const result = await client.callTool({ name: 'read_knowledge', arguments: { id: 'Sample' } })
      expect(result.isError).toBeFalsy()
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.version).toBe('innfo-read-knowledge@1')
      expect(parsed.frontmatter.title).toBe('Test')
    })
  })

  describe('get_spec', () => {
    it('returns an isError result when neither url nor knowledge_id is provided', async () => {
      const result = await client.callTool({ name: 'get_spec', arguments: {} })
      expect(result.isError).toBe(true)
      expect(textOf(result as CallToolResult)).toBe('Provide either url or knowledge_id')
    })

    it('resolves the level-1 spec from an explicit url with innfo-get-spec@1 envelope', async () => {
      await stubSpecChain()
      const result = await client.callTool({
        name: 'get_spec',
        arguments: { url: 'https://example.com/iNNfo_V_0-3-0_NN.md' },
      })
      expect(result.isError).toBeFalsy()
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.version).toBe('innfo-get-spec@1')
      expect(parsed.spec.frontmatter.title).toBe('Local iNNfo Spec')
    })
  })

  describe('get_blueprint', () => {
    it('returns an isError result when neither url nor knowledge_id is provided', async () => {
      const result = await client.callTool({ name: 'get_blueprint', arguments: {} })
      expect(result.isError).toBe(true)
      expect(textOf(result as CallToolResult)).toBe('Provide either url or knowledge_id')
    })

    it('resolves a blueprint from an explicit url with innfo-get-blueprint@1 envelope', async () => {
      await stubBlueprintChain()
      const result = await client.callTool({
        name: 'get_blueprint',
        arguments: { url: 'https://example.com/business_V_0-2-0_NN.md' },
      })
      expect(result.isError).toBeFalsy()
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.version).toBe('innfo-get-blueprint@1')
      expect(parsed.frontmatter.title).toBe('Local Business Blueprint')
    })

    it('declares an explicit domain and resolves the blueprint the domaiNN carries', async () => {
      const domain = join(rootDir, 'explicit-domain')
      const specs = join(domain, 'specs')
      await mkdir(join(specs, 'bluepriNNts', 'users'), { recursive: true })
      await writeFile(
        join(specs, 'bluepriNNts', 'users', 'spec_NN.md'),
        [
          '---',
          'spec_version: "V_0-1-0"',
          'level: 2',
          'title: "Domain Users"',
          'parent_spec:',
          '  name: "iNNfo_V_0-9-0"',
          '  url: "https://example.com/iNNfo_V_0-9-0_NN.md"',
          '---',
          '',
        ].join('\n'),
      )
      await writeFile(
        join(specs, 'iNNfo_V_0-9-0_NN.md'),
        ['---', 'spec_version: "V_0-9-0"', 'level: 1', 'title: "Carried iNNfo"', '---', ''].join(
          '\n',
        ),
      )

      const definition = toolDefinitions.find((tool) => tool.name === 'get_blueprint')
      expect(definition?.inputSchema.properties).toHaveProperty('domain')
      const result = await client.callTool({
        name: 'get_blueprint',
        arguments: { url: 'https://example.com/users_NN.md', domain },
      })
      expect(result.isError).toBeFalsy()
      expect(JSON.parse(textOf(result as CallToolResult)).frontmatter.title).toBe('Domain Users')
    })

    it('names the missing ancestor when a carried blueprint lacks its parent spec', async () => {
      const domain = join(rootDir, 'ancestor-domain')
      const specs = join(domain, 'specs')
      await mkdir(join(specs, 'bluepriNNts', 'users'), { recursive: true })
      await writeFile(
        join(specs, 'bluepriNNts', 'users', 'spec_NN.md'),
        [
          '---',
          'spec_version: "V_0-1-0"',
          'level: 2',
          'title: "Domain Users"',
          'parent_spec:',
          '  name: "iNNfo_V_0-7-0"',
          '  url: "https://example.com/iNNfo_V_0-7-0_NN.md"',
          '---',
          '',
        ].join('\n'),
      )

      const result = await client.callTool({
        name: 'get_blueprint',
        arguments: { url: 'https://example.com/users_NN.md', domain },
      })
      expect(result.isError).toBe(true)
      const text = textOf(result as CallToolResult)
      expect(text).toContain('ANCESTOR_SPEC_NOT_CARRIED')
      expect(text).toContain('iNNfo_V_0-7-0')
      expect(text).not.toContain('BLUEPRINT_NOT_HYDRATED')
    })
  })

  describe('validate_knowledge', () => {
    it('returns an isError result when neither id nor content is provided', async () => {
      const result = await client.callTool({ name: 'validate_knowledge', arguments: {} })
      expect(result.isError).toBe(true)
      expect(textOf(result as CallToolResult)).toBe('Provide either id or content')
    })

    it('reports BLUEPRINT_NOT_HYDRATED when the domaiNN does not carry the declared bluepriNNt', async () => {
      const result = await client.callTool({
        name: 'validate_knowledge',
        arguments: { content: MUTABLE_KNOWLEDGE_CONTENT },
      })
      expect(result.isError).toBeFalsy()
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.version).toBe('innfo-validate-knowledge@1')
      expect(parsed.valid).toBe(false)
      expect(
        parsed.errors.some((e: { code?: string }) => e.code === 'BLUEPRINT_NOT_HYDRATED'),
      ).toBe(true)
    })
  })

  describe('apply_change', () => {
    it('returns an isError result when required arguments are missing', async () => {
      const result = await client.callTool({ name: 'apply_change', arguments: { id: 'X' } })
      expect(result.isError).toBe(true)
      expect(textOf(result as CallToolResult)).toBe('Missing required arguments: id, op, args')
    })

    it('applies a mutation, validates against the resolved blueprint, and writes back to disk', async () => {
      await stubBlueprintChain()
      await writeFile(join(rootDir, 'Mutable_NN.md'), MUTABLE_KNOWLEDGE_CONTENT, 'utf-8')

      const result = await client.callTool({
        name: 'apply_change',
        arguments: {
          id: 'Mutable',
          op: 'add_element',
          args: { conceptName: 'Work', elementName: 'Review', description: 'Code review step.' },
        },
      })
      expect(result.isError).toBeFalsy()
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.version).toBe('innfo-apply-change@1')
      expect(parsed.success).toBe(true)

      const onDisk = await readFile(join(rootDir, 'Mutable_NN.md'), 'utf-8')
      expect(onDisk).toContain('Work: Review')
    })

    it('ignores non-model markdown (session transcripts) during the pre-check', async () => {
      await stubBlueprintChain()
      await writeFile(join(rootDir, 'Mutable_NN.md'), MUTABLE_KNOWLEDGE_CONTENT, 'utf-8')
      // A session transcript: not a `_NN.md` model, no `level`/`parent_spec`.
      await mkdir(join(rootDir, 'conversations'), { recursive: true })
      await writeFile(
        join(rootDir, 'conversations', '2026-10-01_192904.md'),
        '# Session log\n\nNo frontmatter here â€” this is a transcript, not a model.\n',
        'utf-8',
      )

      const result = await client.callTool({
        name: 'apply_change',
        arguments: {
          id: 'Mutable',
          op: 'add_element',
          args: { conceptName: 'Work', elementName: 'Transcribe', description: 'A step.' },
        },
      })
      expect(result.isError).toBeFalsy()
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.success).toBe(true)
    })

    it('never advertises a preview URL, even when the retired INNFO_PREVIEW flag is set', async () => {
      await stubBlueprintChain()
      await writeFile(join(rootDir, 'Mutable_NN.md'), MUTABLE_KNOWLEDGE_CONTENT, 'utf-8')
      const orig = process.env.INNFO_PREVIEW
      process.env.INNFO_PREVIEW = '1'
      try {
        const result = await client.callTool({
          name: 'apply_change',
          arguments: {
            id: 'Mutable',
            op: 'add_element',
            args: { conceptName: 'Work', elementName: 'NoPreview', description: 'A step.' },
          },
        })
        const text = textOf(result as CallToolResult)
        const parsed = JSON.parse(text)
        expect(parsed.success).toBe(true)
        expect(Object.keys(parsed).filter((k) => /preview/i.test(k))).toEqual([])
        expect(text).not.toMatch(
          /preview_url|preview_app_url|127\.0\.0\.1|cognnitive\.com\/innfo\/app/,
        )
      } finally {
        if (orig === undefined) delete process.env.INNFO_PREVIEW
        else process.env.INNFO_PREVIEW = orig
      }
    })
  })

  it('tool descriptions never mention a live preview or the hosted app', async () => {
    const { tools } = await client.listTools()
    const blob = JSON.stringify(tools)
    expect(blob).not.toMatch(
      /live[- ]preview|preview_url|preview_app_url|INNFO_PREVIEW|hosted app|innfo\/app/i,
    )
  })

  it('does not register init_knowledge and answers it as an unknown tool', async () => {
    // The tool was removed, not renamed: a client that still calls it must get the
    // unknown-tool answer, never a silent fallback that writes a scaffolded model.
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name)).not.toContain('init_knowledge')
    expect(toolDefinitions.map((t) => t.name)).not.toContain('init_knowledge')

    const call = await client.callTool({
      name: 'init_knowledge',
      arguments: { id: 'test_doc', blueprint_name: 'business', blueprint_url: 'u' },
    })
    expect(call.isError).toBe(true)
    expect(textOf(call as CallToolResult)).toBe('Unknown tool: init_knowledge')
  })

  describe('create a model through a propose_changeset add_model changeset', () => {
    it('applies an add_model proposal and writes the model file', async () => {
      // The path that replaces init_knowledge: a one-change proposal applied by
      // apply_change. It must stay the working way to create a model.
      await stubBlueprintChain()
      await mkdir(join(rootDir, 'kNNowledge'), { recursive: true })
      const proposed = await client.callTool({
        name: 'propose_changeset',
        arguments: {
          domain: rootDir,
          title: 'Create the probe model',
          operations: [
            {
              id: 'c-01',
              op: 'add_model',
              target: 'test_doc',
              blueprint_name: 'business_V_0-2-0',
              blueprint_url: 'https://example.com/business_V_0-2-0_NN.md',
              name: 'Test Doc',
              knowledge_version: 'V_0-2-0',
              evidence: 'decision',
            },
          ],
        },
      })
      const proposal = JSON.parse(textOf(proposed as CallToolResult))
      expect(proposal.version).toBe('innfo-propose-changeset@1')
      expect(proposal.success).toBe(true)
      expect(proposal.changeset).toMatch(/^changes\/.+_changes_NN\.md$/)

      const applied = await client.callTool({
        name: 'apply_change',
        arguments: { domain: rootDir, changeset: proposal.changeset },
      })
      const result = JSON.parse(textOf(applied as CallToolResult))
      expect(result.success).toBe(true)
      expect(result.status).toBe('applied')
      expect(result.createdModels).toEqual(['test_doc_business'])
      expect(result.newPath).toContain('test_doc_business_NN.md')
    })

    it('records the add_model proposal as a change, so the created model carries lineage', async () => {
      // The scaffolded model is created through a sealed changeset, not outside one: the
      // domain check must never report MODEL_WITHOUT_RECORD for a model created this way.
      await stubBlueprintChain()
      await mkdir(join(rootDir, 'kNNowledge'), { recursive: true })
      const proposed = await client.callTool({
        name: 'propose_changeset',
        arguments: {
          domain: rootDir,
          title: 'Create the recorded model',
          operations: [
            {
              id: 'c-01',
              op: 'add_model',
              target: 'recorded',
              blueprint_name: 'business_V_0-2-0',
              blueprint_url: 'https://example.com/business_V_0-2-0_NN.md',
              evidence: 'decision',
            },
          ],
        },
      })
      const proposal = JSON.parse(textOf(proposed as CallToolResult))
      const applied = await client.callTool({
        name: 'apply_change',
        arguments: { domain: rootDir, changeset: proposal.changeset },
      })
      expect(JSON.parse(textOf(applied as CallToolResult)).status).toBe('applied')
      // The add_model change that created it is on disk, applied and naming the model.
      for (const entry of await readdir(join(rootDir, 'changes'))) {
        if (!entry.endsWith('_changes_NN.md')) continue
        expect(await readFile(join(rootDir, 'changes', entry), 'utf-8')).toContain(
          'recorded_business',
        )
      }
    })
  })

  describe('list_blueprints and hydrate_blueprint', () => {
    it('list_blueprints returns enveloped array under "blueprints" and states the root', async () => {
      // A domaiNN root makes an empty listing a true answer; a bare directory is the case the
      // tool now refuses, so the enveloped success has to be asserted from a real domain.
      await writeFile(
        join(rootDir, 'domaiNN_NN.md'),
        ['---', 'level: 2', '---'].join('\n'),
        'utf-8',
      )
      const result = await client.callTool({
        name: 'list_blueprints',
        arguments: { domain: rootDir },
      })
      expect(result.isError).toBeFalsy()
      const parsed = JSON.parse(textOf(result as CallToolResult))
      expect(parsed.version).toBe('innfo-list-blueprints@1')
      expect(parsed.root).toBe(resolve(rootDir))
      expect(Array.isArray(parsed.blueprints)).toBe(true)
    })

    it('hydrate_blueprint returns BLUEPRINT_NOT_INSTALLED when blueprint is missing', async () => {
      const result = await client.callTool({
        name: 'hydrate_blueprint',
        arguments: { blueprint_name: 'non_existent_spec_xyz', domain: rootDir },
      })
      expect(result.isError).toBe(true)
      expect(JSON.parse(textOf(result as CallToolResult))).toMatchObject({
        code: 'BLUEPRINT_NOT_INSTALLED',
        installCommand:
          'node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js install --blueprint non_existent_spec_xyz',
      })
    })

    it.each([
      ['a ../ blueprint name', { blueprint_name: '../../escaped' }, 'blueprint name'],
      [
        'an absolute blueprint name',
        { blueprint_name: resolve(tmpdir(), 'escaped') },
        'blueprint name',
      ],
      ['a ../ target_dir', { blueprint_name: 'business', target_dir: '../escaped' }, 'target_dir'],
      [
        'an absolute target_dir outside the domain',
        { blueprint_name: 'business', target_dir: resolve(tmpdir(), 'nn-escaped-target') },
        'target_dir',
      ],
    ])('hydrate_blueprint refuses %s with UNSAFE_PATH', async (_label, args, field) => {
      const result = await client.callTool({
        name: 'hydrate_blueprint',
        arguments: { ...args, domain: rootDir },
      })
      expect(result.isError).toBe(true)
      expect(JSON.parse(textOf(result as CallToolResult))).toMatchObject({
        code: 'UNSAFE_PATH',
        field,
      })
    })

    it('hydrate_blueprint refuses NOT_INSTALLED_COPY over a copy the domain owns', async () => {
      // The domain carries a flat package with no lock entry: it is owned, and hydrating
      // the installed one would overwrite authored work.
      const flatDir = join(specsDir, 'bluepriNNts', 'testlab')
      await mkdir(flatDir, { recursive: true })
      await writeFile(
        join(flatDir, 'spec_NN.md'),
        ['---', 'level: 2', 'blueprint_version: "V_0-35-0"', '---'].join('\n'),
        'utf-8',
      )
      const isolatedHome = join(rootDir, 'isolated-home')
      await mkdir(join(isolatedHome, '.agents', 'bluepriNNts', 'testlab', 'V_0-35-1'), {
        recursive: true,
      })
      await writeFile(
        join(isolatedHome, '.agents', 'bluepriNNts', 'testlab', 'V_0-35-1', 'spec_NN.md'),
        ['---', 'level: 2', 'blueprint_version: "V_0-35-1"', '---'].join('\n'),
        'utf-8',
      )
      const previousHome = process.env.HOME
      const previousProfile = process.env.USERPROFILE
      process.env.HOME = isolatedHome
      process.env.USERPROFILE = isolatedHome
      try {
        const result = await client.callTool({
          name: 'hydrate_blueprint',
          arguments: { blueprint_name: 'testlab', domain: rootDir },
        })
        expect(result.isError).toBe(true)
        const parsed = JSON.parse(textOf(result as CallToolResult))
        expect(parsed.code).toBe('NOT_INSTALLED_COPY')
        expect(parsed.blueprint).toBe('testlab')
        expect(parsed.path).toBe(flatDir)
      } finally {
        if (previousHome === undefined) delete process.env.HOME
        else process.env.HOME = previousHome
        if (previousProfile === undefined) delete process.env.USERPROFILE
        else process.env.USERPROFILE = previousProfile
      }
    })

    it('hydrate_blueprint reports BLUEPRINT_NOT_INSTALLED with the install command for a catalog blueprint', async () => {
      // The root carries a catalog so the tool can name the blueprint instead of
      // guessing; nothing is installed, so the read-only contract is what answers.
      // The resolver writes its cache under INNFO_CACHE_DIR, which the suite isolates.
      const catalogPath = join(rootDir, 'catalog.json')
      await writeFile(
        catalogPath,
        JSON.stringify({
          generator: 'test',
          blueprints: {
            organization: { name: 'organization', adopted: 'V_0-4-0', versions: [] },
          },
        }),
        'utf-8',
      )
      const previousCatalog = process.env.INNFO_BLUEPRINT_CATALOG
      const previousHome = process.env.HOME
      const previousProfile = process.env.USERPROFILE
      process.env.INNFO_BLUEPRINT_CATALOG = catalogPath
      // An isolated HOME: the point is that this machine has the blueprint nowhere,
      // and the developer machine's own ~/.agents must not supply it.
      process.env.HOME = join(rootDir, 'isolated-home')
      process.env.USERPROFILE = join(rootDir, 'isolated-home')
      try {
        const result = await client.callTool({
          name: 'hydrate_blueprint',
          arguments: { blueprint_name: 'organization', domain: rootDir },
        })
        expect(result.isError).toBe(true)
        const parsed = JSON.parse(textOf(result as CallToolResult))
        expect(parsed.code).toBe('BLUEPRINT_NOT_INSTALLED')
        expect(parsed.installCommand).toBe(
          'node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js install --blueprint organization',
        )
      } finally {
        if (previousCatalog === undefined) delete process.env.INNFO_BLUEPRINT_CATALOG
        else process.env.INNFO_BLUEPRINT_CATALOG = previousCatalog
        if (previousHome === undefined) delete process.env.HOME
        else process.env.HOME = previousHome
        if (previousProfile === undefined) delete process.env.USERPROFILE
        else process.env.USERPROFILE = previousProfile
      }
    })
  })

  describe('no legacy domain interception across MCP tools', () => {
    it('does not intercept a domain carrying retired-era frontmatter keys', async () => {
      await writeFile(
        join(rootDir, 'domaiNN_NN.md'),
        ['---', 'level: 2', 'model_version: "V_0-1-0"', '---'].join('\n'),
        'utf-8',
      )
      await writeFile(
        join(rootDir, 'Sample_V_1-0-0_business_NN.md'),
        [
          '---',
          'spec_version: "V_0-3-0"',
          'level: 3',
          'parent_spec:',
          '  name: business_V_0-2-0',
          '  url: https://example.com/business_V_0-2-0_NN.md',
          '---',
          '',
        ].join('\n'),
        'utf-8',
      )

      const result = await client.callTool({ name: 'list_knowledge', arguments: {} })
      expect(result.isError).toBeFalsy()
      const text = textOf(result as CallToolResult)
      expect(text).not.toContain('isLegacy')
      expect(text).not.toContain('legacy layout')
    })

    it('does not refuse writes on a domain carrying a retired layout folder', async () => {
      await mkdir(join(rootDir, 'sources', 'nn'), { recursive: true })
      await writeFile(join(rootDir, 'sources', 'nn', 'raw_NN.md'), '# raw\n', 'utf-8')

      const write = await client.callTool({
        name: 'init_knowledge',
        arguments: { id: 'x', blueprint_url: 'u', blueprint_name: 'n', knowledge_version: '0.1.0' },
      })
      const text = textOf(write as CallToolResult)
      expect(text).not.toContain('isLegacy')
      expect(text).not.toContain('legacy layout')
    })
  })
})

describe('resolveRootDir', () => {
  let base: string

  beforeEach(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'nn-mcp-root-dir-')))
  })

  afterEach(() => {
    rmSync(base, { recursive: true, force: true })
  })

  function marker(dir: string): void {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'domaiNN_NN.md'), '# NN kNNowledge\n', 'utf-8')
  }

  it('resolves the root from a subdirectory of a domaiNN', () => {
    marker(join(base, 'acme'))
    const sub = join(base, 'acme', 'programs', 'alpha')
    mkdirSync(sub, { recursive: true })
    expect(resolveRootDir(sub, {})).toBe(join(base, 'acme'))
  })

  it('resolves a domaiNN that has no .git', () => {
    marker(join(base, 'plain'))
    expect(resolveRootDir(join(base, 'plain'), {})).toBe(join(base, 'plain'))
  })

  it('prefers the domaiNN marker over a .git directory above it', () => {
    mkdirSync(join(base, '.git'), { recursive: true })
    marker(join(base, 'acme'))
    expect(resolveRootDir(join(base, 'acme'), {})).toBe(join(base, 'acme'))
  })

  it('lets INNFO_DOMAIN_DIR win over the marker walk', () => {
    marker(join(base, 'acme'))
    expect(resolveRootDir(join(base, 'acme'), { INNFO_DOMAIN_DIR: '/somewhere/else' })).toBe(
      '/somewhere/else',
    )
  })

  it('falls back to cwd when no marker exists, never to the repository root', () => {
    mkdirSync(join(base, 'repo', '.git'), { recursive: true })
    const sub = join(base, 'repo', 'docs')
    mkdirSync(sub, { recursive: true })
    expect(resolveRootDir(sub, {})).toBe(sub)
  })
})
