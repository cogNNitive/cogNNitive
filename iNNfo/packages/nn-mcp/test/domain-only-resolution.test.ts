import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtemp, mkdir, writeFile, rm, rename } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initDomain } from '../src/tools/init-domain.js'
import { checkDomain } from '../src/tools/check-workspace.js'
import { validateKnowledge } from '@cognnitive/nn-core/engine/validate'
import { installCoreBlueprints } from './helpers/core-blueprints'

// Contract: openspec/changes/self-contained-domain/specs/blueprint-resolution/spec.md,
// "Domain Resolution Reads Only The DomaiNN".

const L2 = (version: string) =>
  [
    '---',
    'spec_version: "V_0-5-0"',
    'level: 2',
    'parent_spec:',
    '  name: "iNNfo_V_0-10-0"',
    '  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-10-0_NN.md"',
    `blueprint_version: "${version}"`,
    'title: "Shelf"',
    '---',
    '',
    '# NN Concept Definition',
    '## NN Concept Definition: Book',
    'type:: list',
    '',
  ].join('\n')

const MODEL = [
  '---',
  'level: 3',
  'parent_spec:',
  '  name: "shelf"',
  '  url: "https://example.com/bluepriNNts/shelf/spec_NN.md"',
  'knowledge_version: "V_0-1-0"',
  'title: "Library"',
  '---',
  '',
  '# NN Book',
  '## NN Book: Dune',
  '',
].join('\n')

describe('a domaiNN resolves only what it carries', () => {
  let scratch: string
  let domain: string
  let globalDir: string
  let fetchSpy: ReturnType<typeof vi.spyOn>

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-domain-only-'))
    domain = join(scratch, 'domain')
    globalDir = join(scratch, 'global')
    vi.stubEnv('INNFO_GLOBAL_DIR', globalDir)
    vi.stubEnv('INNFO_CACHE_DIR', join(scratch, 'cache'))
    fetchSpy = vi.spyOn(global, 'fetch').mockRejectedValue(new Error('network disabled'))
    await installCoreBlueprints(globalDir)
    expect((await initDomain(domain, 'Library')).success).toBe(true)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await rm(scratch, { recursive: true, force: true })
  })

  it('scenario: a domaiNN resolves with no global store and no network', async () => {
    await mkdir(join(domain, 'specs', 'bluepriNNts', 'shelf'), { recursive: true })
    await writeFile(join(domain, 'specs', 'bluepriNNts', 'shelf', 'spec_NN.md'), L2('V_0-1-0'))
    await writeFile(join(domain, 'kNNowledge', 'library_NN.md'), MODEL)
    await rename(globalDir, `${globalDir}-away`)

    const report = await checkDomain(domain, { offline: true })
    expect(JSON.stringify(report)).not.toMatch(/"severity":"error"/)
    const result = await validateKnowledge(domain, 'library')
    expect(result.errors).toEqual([])
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('scenario: a model whose bluepriNNt is only in the global store fails with BLUEPRINT_NOT_HYDRATED', async () => {
    await mkdir(join(globalDir, 'shelf'), { recursive: true })
    await writeFile(join(globalDir, 'shelf', 'spec_NN.md'), L2('V_0-1-0'))
    await writeFile(join(domain, 'kNNowledge', 'library_NN.md'), MODEL)

    const result = await validateKnowledge(domain, 'library')
    expect(result.valid).toBe(false)
    const error = result.errors.find((e) => e.code === 'BLUEPRINT_NOT_HYDRATED')
    expect(error?.message).toContain('hydrate_blueprint')
    expect(error?.message).toContain('"shelf"')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('never reads a versioned folder specs/bluepriNNts/<name>/V_x-y-z/', async () => {
    await mkdir(join(domain, 'specs', 'bluepriNNts', 'shelf', 'V_0-1-0'), { recursive: true })
    await writeFile(
      join(domain, 'specs', 'bluepriNNts', 'shelf', 'V_0-1-0', 'spec_NN.md'),
      L2('V_0-1-0'),
    )
    await writeFile(join(domain, 'kNNowledge', 'library_NN.md'), MODEL)

    const result = await validateKnowledge(domain, 'library')
    expect(result.errors.map((e) => e.code)).toContain('BLUEPRINT_NOT_HYDRATED')
  })
})
