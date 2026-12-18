import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dispatchTool } from '../src/server.js'

/**
 * `apply_change` used to await the whole-domain export (minutes on a domaiNN with sources).
 * It now asks the background worker for it and answers at once. These tests drive the real
 * tools and the real detached worker with a fake console writer whose delay and mode are
 * steered through files.
 */

const SLOW = { timeout: 60_000 }
let domain: string
let assets: string
const saved: Record<string, string | undefined> = {}

const WRITER = `
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const dir = ${'${DIR}'}
export async function writeConsole({ rootDir, scope }) {
  appendFileSync(join(dir, 'calls'), 'c')
  const delay = existsSync(join(dir, 'delay')) ? Number(readFileSync(join(dir, 'delay'), 'utf8')) : 0
  await new Promise((r) => setTimeout(r, delay))
  if (existsSync(join(dir, 'fail'))) throw new Error('sync export failed')
  // A model-scoped console is another file than the domain console the worker maintains.
  const path = join(rootDir, typeof scope === 'object' ? 'model_console.html' : 'domaiNN_console.html')
  if (existsSync(join(dir, 'noop'))) return { path, status: 'unchanged', opened: false }
  writeFileSync(path, '<html></html>')
  return { path, status: 'written', opened: false }
}
`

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

const proposal = (to: string) => ({
  operations: [
    {
      id: 'c-01',
      op: 'update_field',
      target: 'strategy@Vision&statement',
      to,
      evidence: 'decision',
    },
  ],
  title: 'Probe',
})

const stateDir = (): string => join(domain, '.cognnitive', 'console-refresh')
const calls = (): number =>
  existsSync(join(assets, 'calls')) ? readFileSync(join(assets, 'calls'), 'utf8').length : 0
const body = (res: { content: Array<{ text?: unknown }> }): Record<string, any> =>
  JSON.parse(String(res.content[0]!.text))

async function until(check: () => boolean, ms = 20_000): Promise<void> {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out')
    await new Promise((r) => setTimeout(r, 50))
  }
}

beforeEach(() => {
  for (const key of [
    'INNFO_CONSOLE_DIR',
    'INNFO_CONSOLE_REFRESH',
    'INNFO_CONSOLE_REFRESH_DEBOUNCE_MS',
    'INNFO_CACHE_DIR',
  ])
    saved[key] = process.env[key]
  domain = realpathSync(mkdtempSync(join(tmpdir(), 'nn-apply-bg-')))
  assets = realpathSync(mkdtempSync(join(tmpdir(), 'nn-apply-bg-assets-')))
  writeFileSync(
    join(assets, 'export-console.mjs'),
    WRITER.replace('${DIR}', JSON.stringify(assets)),
  )
  process.env.INNFO_CONSOLE_DIR = assets
  process.env.INNFO_CONSOLE_REFRESH = 'on'
  process.env.INNFO_CONSOLE_REFRESH_DEBOUNCE_MS = '100'
  process.env.INNFO_CACHE_DIR = join(domain, '.cache')
  for (const dir of ['specs', 'kNNowledge', 'changes'])
    mkdirSync(join(domain, dir), { recursive: true })
  writeFileSync(join(domain, 'domaiNN_NN.md'), '---\ndomain_name: "Probe"\n---\n')
  writeFileSync(
    join(domain, 'specs', 'iNNfo_V_0-3-0_NN.md'),
    '---\nspec_version: "V_0-3-0"\nlevel: 1\ntitle: "iNNfo"\nparent_spec:\n  name: "defiNNition_V_0-1-0"\n  url: "specs/defiNNition_V_0-1-0_NN.md"\n---\n',
  )
  writeFileSync(
    join(domain, 'specs', 'defiNNition_V_0-1-0_NN.md'),
    '---\nspec_version: "V_0-1-0"\nlevel: 0\ntitle: "defiNNition"\n---\n',
  )
  writeFileSync(join(domain, 'specs', 'strategy_V_0-2-0_NN.md'), BLUEPRINT)
  writeFileSync(join(domain, 'kNNowledge', 'strategy_NN.md'), MODEL)
})

afterEach(async () => {
  await until(() => !existsSync(join(stateDir(), 'lock'))).catch(() => undefined)
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  rmSync(domain, { recursive: true, force: true })
  rmSync(assets, { recursive: true, force: true })
})

/** Propose with the background worker off, so only the apply under test asks for a refresh. */
async function proposeQuietly(to: string): Promise<string> {
  process.env.INNFO_CONSOLE_REFRESH = 'off'
  const res = await dispatchTool('propose_changeset', { domain, ...proposal(to) })
  process.env.INNFO_CONSOLE_REFRESH = 'on'
  return body(res).changeset as string
}

describe('apply_change regenerates in the background', () => {
  it(
    'answers while a slow writer runs, with console_regenerating and no console outcome',
    SLOW,
    async () => {
      const changeset = await proposeQuietly('Clean')
      writeFileSync(join(assets, 'delay'), '1500')
      const started = Date.now()
      const res = await dispatchTool('apply_change', { domain, changeset })
      expect(Date.now() - started).toBeLessThan(1200)
      const payload = body(res).data ?? body(res)
      const result = payload.result ?? payload
      expect(result.status).toBe('applied')
      expect(result.console_regenerating).toBe(true)
      expect('console' in result).toBe(false)
      expect(result.next_steps.notice).toContain('being regenerated')
      await until(() => existsSync(join(domain, 'domaiNN_console.html')))
    },
  )
})

describe('a recorded background failure', () => {
  const seedFailure = (): void => {
    const consolePath = join(domain, 'domaiNN_console.html')
    writeFileSync(consolePath, '<html>old</html>')
    const old = new Date(Date.now() - 60_000)
    utimesSync(consolePath, old, old)
    mkdirSync(stateDir(), { recursive: true })
    writeFileSync(
      join(stateDir(), 'done.json'),
      JSON.stringify({
        token: 1,
        runs: {},
        status: 'failed',
        error: 'writer exploded',
        at: new Date(Date.now() - 30_000).toISOString(),
      }),
    )
  }

  it(
    'rides on the next apply, propose and regenerate results until a regeneration rewrites the console',
    SLOW,
    async () => {
      writeFileSync(join(assets, 'fail'), '1')
      const changeset = await proposeQuietly('Clean')
      seedFailure()

      const proposed = body(
        await dispatchTool('propose_changeset', { domain, ...proposal('Other') }),
      )
      expect(proposed.console_warning).toContain('writer exploded')

      const applied = await dispatchTool('apply_change', { domain, changeset })
      expect(JSON.stringify(body(applied))).toContain('writer exploded')
      expect(JSON.stringify(body(applied))).toContain('console_warning')

      const regenerated = body(await dispatchTool('regenerate_console', { domain }))
      expect(regenerated.console_warning).toContain('writer exploded')

      rmSync(join(assets, 'fail'))
      const rewritten = body(await dispatchTool('regenerate_console', { domain }))
      expect(rewritten.console_warning).toBeUndefined()
      expect(
        body(await dispatchTool('regenerate_console', { domain })).console_warning,
      ).toBeUndefined()
    },
  )
})

describe('a synchronous regeneration that finds the console unchanged', () => {
  it('clears a recorded failure although it rewrites nothing', SLOW, async () => {
    writeFileSync(join(assets, 'noop'), '1')
    const consolePath = join(domain, 'domaiNN_console.html')
    writeFileSync(consolePath, '<html>old</html>')
    const old = new Date(Date.now() - 60_000)
    utimesSync(consolePath, old, old)
    mkdirSync(stateDir(), { recursive: true })
    writeFileSync(
      join(stateDir(), 'done.json'),
      JSON.stringify({
        token: 7,
        runs: { r1: 2 },
        status: 'failed',
        error: 'writer exploded',
        at: new Date(Date.now() - 30_000).toISOString(),
      }),
    )
    const first = body(await dispatchTool('regenerate_console', { domain }))
    expect(first.console.status).toBe('unchanged')
    expect(first.console_warning).toBeUndefined()
    expect(
      body(await dispatchTool('regenerate_console', { domain })).console_warning,
    ).toBeUndefined()
    const done = JSON.parse(readFileSync(join(stateDir(), 'done.json'), 'utf8'))
    expect(done).toMatchObject({ token: 7, runs: { r1: 2 }, status: 'unchanged' })
  })
})

describe('a synchronous regeneration while the worker is live', () => {
  it('records a refresh request so the worker covers it', SLOW, async () => {
    mkdirSync(stateDir(), { recursive: true })
    writeFileSync(join(stateDir(), 'lock'), JSON.stringify({ pid: process.pid, at: Date.now() }))
    expect(existsSync(join(stateDir(), 'request.json'))).toBe(false)
    await dispatchTool('propose_changeset', { domain, ...proposal('Clean') })
    expect(existsSync(join(stateDir(), 'request.json'))).toBe(true)
    // No second worker is spawned while the lock is live.
    await new Promise((r) => setTimeout(r, 500))
    expect(existsSync(join(stateDir(), 'done.json'))).toBe(false)
    rmSync(join(stateDir(), 'lock'))
    expect(calls()).toBe(1)
  })

  it('records nothing when no worker is live', SLOW, async () => {
    await dispatchTool('propose_changeset', { domain, ...proposal('Clean') })
    expect(existsSync(join(stateDir(), 'request.json'))).toBe(false)
  })
})

describe('a model-scoped regeneration', () => {
  it('leaves the recorded domain-console failure standing', SLOW, async () => {
    const consolePath = join(domain, 'domaiNN_console.html')
    writeFileSync(consolePath, '<html>old</html>')
    const old = new Date(Date.now() - 60_000)
    utimesSync(consolePath, old, old)
    mkdirSync(stateDir(), { recursive: true })
    const done = {
      token: 7,
      runs: {},
      status: 'failed',
      error: 'writer exploded',
      at: new Date(Date.now() - 30_000).toISOString(),
    }
    writeFileSync(join(stateDir(), 'done.json'), JSON.stringify(done))
    const scoped = body(await dispatchTool('regenerate_console', { domain, model: 'strategy' }))
    expect(scoped.console.status).toBe('written')
    expect(scoped.console_warning).toContain('writer exploded')
    expect(JSON.parse(readFileSync(join(stateDir(), 'done.json'), 'utf8')).status).toBe('failed')
    expect(
      body(await dispatchTool('regenerate_console', { domain })).console_warning,
    ).toBeUndefined()
  })
})

describe('a synchronous regeneration the worker left behind', () => {
  it('requests a refresh when the worker was live before it and gone after', SLOW, async () => {
    mkdirSync(stateDir(), { recursive: true })
    writeFileSync(join(stateDir(), 'lock'), JSON.stringify({ pid: process.pid, at: Date.now() }))
    writeFileSync(join(assets, 'delay'), '600')
    const pending = dispatchTool('regenerate_console', { domain })
    // The older export finished and the worker released the lock while the regeneration ran.
    setTimeout(() => rmSync(join(stateDir(), 'lock'), { force: true }), 200)
    await pending
    expect(existsSync(join(stateDir(), 'request.json'))).toBe(true)
    await until(() => existsSync(join(stateDir(), 'done.json')))
  })
})

describe('an apply that is regenerating and carries an earlier failure', () => {
  it('names the failure in next_steps.notice too', SLOW, async () => {
    const changeset = await proposeQuietly('Clean')
    const consolePath = join(domain, 'domaiNN_console.html')
    writeFileSync(consolePath, '<html>old</html>')
    const old = new Date(Date.now() - 60_000)
    utimesSync(consolePath, old, old)
    mkdirSync(stateDir(), { recursive: true })
    writeFileSync(
      join(stateDir(), 'done.json'),
      JSON.stringify({
        token: 1,
        runs: {},
        status: 'failed',
        error: 'writer exploded',
        at: new Date(Date.now() - 30_000).toISOString(),
      }),
    )
    // A long debounce keeps the worker from rewriting the console before the result is read.
    process.env.INNFO_CONSOLE_REFRESH_DEBOUNCE_MS = '1500'
    const payload = body(await dispatchTool('apply_change', { domain, changeset }))
    const result = payload.data ?? payload
    const applied = result.result ?? result
    expect(applied.console_regenerating).toBe(true)
    expect(applied.console_warning).toContain('writer exploded')
    expect(applied.next_steps.notice).toContain('being regenerated')
    expect(applied.next_steps.notice).toContain('writer exploded')
  })
})
