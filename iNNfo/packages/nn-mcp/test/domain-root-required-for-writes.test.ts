import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, readdir, rm } from 'node:fs/promises'
import { dispatchTool, toolDefinitions } from '../src/server.js'

/**
 * A server booted outside a domaiNN resolves its root to `cwd` (server.ts
 * `resolveRootDir`). Reads already refuse that root with NO_DOMAIN_ROOT; a write
 * must refuse it too, so a stray server never mutates the directory it was
 * started in. An explicit `domain` that IS a domaiNN stays the override.
 */

const root = join(import.meta.dirname!, '..', 'temp-test-domain-root-writes')
/** A server root that holds no `domaiNN_NN.md`: not a domaiNN, like `~/.agents/mcp`. */
const nonDomain = join(root, 'not-a-domain')
/** A real domaiNN, reachable only through the explicit `domain` argument. */
const domain = join(root, 'a-domain')

const ENTRYPOINT = '---\ndomain_name: "Probe"\n---\n'
const BLUEPRINT = `---
spec_version: "V_0-4-0"
level: 2
blueprint_version: "V_0-2-0"
blueprint_name: "strategy"
title: "Strategy Template"
parent_spec:
  name: "iNNfo_V_0-3-0"
  url: "specs/iNNfo_V_0-3-0_NN.md"
---

# NN Concept Definition
## NN Concept Definition: Work
type:: list

# NN Field Definition
## NN Field Definition: statement
concept:: Work
type:: string
`

const MODEL = `---
spec_version: "V_0-4-0"
level: 3
parent_spec:
  name: "strategy_V_0-2-0"
  url: "specs/strategy_V_0-2-0_NN.md"
knowledge_version: "V_0-1-0"
title: "Strategy"
---

# NN index
* [[Work]]

# NN Work
## NN Work: Vision
statement:: Accelerate green energy
`

/** Every directory/file below the marker, so "wrote nothing" is a full inventory. */
async function inventory(dir: string): Promise<string[]> {
  const out: string[] = []
  const walk = async (current: string): Promise<void> => {
    const entries = await readdir(current, { withFileTypes: true })
    for (const entry of entries) {
      const full = join(current, entry.name)
      out.push(full.slice(dir.length).split('\\').join('/'))
      if (entry.isDirectory()) await walk(full)
    }
  }
  await walk(dir)
  return out.sort()
}

beforeEach(async () => {
  process.env.INNFO_CACHE_DIR = join(root, '.cache')
  await rm(root, { recursive: true, force: true })
  await mkdir(nonDomain, { recursive: true })
  await mkdir(join(domain, 'specs'), { recursive: true })
  await mkdir(join(domain, 'kNNowledge'), { recursive: true })
  await mkdir(join(domain, 'changes'), { recursive: true })
  await writeFile(join(domain, 'domaiNN_NN.md'), ENTRYPOINT, 'utf-8')
  await writeFile(
    join(domain, 'specs', 'iNNfo_V_0-3-0_NN.md'),
    '---\nspec_version: "V_0-3-0"\nlevel: 1\ntitle: "iNNfo"\nparent_spec:\n  name: "defiNNition_V_0-1-0"\n  url: "specs/defiNNition_V_0-1-0_NN.md"\n---\n',
    'utf-8',
  )
  await writeFile(
    join(domain, 'specs', 'defiNNition_V_0-1-0_NN.md'),
    '---\nspec_version: "V_0-1-0"\nlevel: 0\ntitle: "defiNNition"\n---\n',
    'utf-8',
  )
  await writeFile(join(domain, 'specs', 'strategy_V_0-2-0_NN.md'), BLUEPRINT, 'utf-8')
  await writeFile(join(domain, 'kNNowledge', 'strategy_NN.md'), MODEL, 'utf-8')
})

afterEach(async () => {
  delete process.env.INNFO_CACHE_DIR
  await rm(root, { recursive: true, force: true })
})

const PROPOSAL = {
  operations: [
    {
      id: 'c-01',
      op: 'update_field',
      target: 'strategy@Vision&statement',
      to: 'Value',
      evidence: 'decision',
    },
  ],
  title: 'Probe',
}

describe('a mutating tool needs a domaiNN root', () => {
  it('propose_changeset refuses a non-domaiNN root with NO_DOMAIN_ROOT and writes nothing', async () => {
    const before = await inventory(nonDomain)
    const res = await dispatchTool('propose_changeset', { domain: nonDomain, ...PROPOSAL })

    expect(res.isError).toBe(true)
    const payload = JSON.parse(res.content[0]!.text as string)
    expect(payload.code).toBe('NO_DOMAIN_ROOT')
    expect(payload.root).toBe(nonDomain)
    expect(await inventory(nonDomain)).toEqual(before)
  })

  it('every tool declared readOnlyHint:false is gated by the guard, and init_knowledge is gone', async () => {
    // The gate is explicit, so a new writer must be added to it by hand. Reading the
    // advertised annotations proves no writer was added without one.
    const writers = toolDefinitions
      .filter((tool) => tool.annotations?.readOnlyHint === false)
      .map((tool) => tool.name)
      .sort()
    const gated = [
      'apply_change',
      'propose_changeset',
      'regenerate_console',
      'hydrate_blueprint',
      'sync_domain_manifest',
      'cognitivize',
      'procedure_start',
      'procedure_record',
      'import_console',
      'supersede_changeset',
      'withdraw_changeset',
      'render_template',
      'publish_render',
      'record_artifact',
    ].sort()
    // `init_domain` creates the domaiNN, so no root can be required of it.
    expect(writers.filter((name) => name !== 'init_domain')).toEqual(gated)
    // init_knowledge was the ninth writer and is removed: a client that still calls it
    // gets the unknown-tool answer instead of a scaffolded model.
    expect(toolDefinitions.map((tool) => tool.name)).not.toContain('init_knowledge')
    const gone = await dispatchTool('init_knowledge', { domain: nonDomain, id: 'probe_strategy' })
    expect(gone.isError).toBe(true)
    expect(gone.content[0]!.text).toContain('Unknown tool: init_knowledge')
    expect(await inventory(nonDomain)).toEqual([])
  })

  it('a read tool keeps its own NO_DOMAIN_ROOT answer, not the write guard', async () => {
    // list_knowledge refuses the same root for the same reason, but as a read: its
    // payload names no `tool`, so the two paths stay distinguishable.
    const res = await dispatchTool('list_knowledge', { domain: nonDomain })
    const payload = JSON.parse(res.content[0]!.text as string)
    expect(payload.code).toBe('NO_DOMAIN_ROOT')
    expect(payload.tool).toBeUndefined()
  })

  it('the explicit domain argument stays the override: a domaiNN root still writes', async () => {
    const res = await dispatchTool('propose_changeset', { domain, ...PROPOSAL })

    const payload = JSON.parse(res.content[0]!.text as string)
    expect(payload.added?.ok ?? payload.ok ?? true).toBeTruthy()
    const written = await readdir(join(domain, 'changes'))
    expect(written.filter((name) => name.endsWith('_NN.md'))).toHaveLength(1)
  })
})
