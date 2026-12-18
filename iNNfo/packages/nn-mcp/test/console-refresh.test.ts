import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { consoleFreshness, requestConsoleRefresh } from '../src/tools/console-refresh.js'
import { withRunConsole } from '../src/tools/procedure-console.js'

/**
 * `procedure_start` and `procedure_record` used to regenerate the domain console before they
 * returned: 90-200 s on a domaiNN with sources. The regeneration now runs in a detached child
 * after the write committed. These tests drive that child for real, with a fake console writer
 * (`export-console.mjs`) whose delay, failure and calls are steered through files, so the
 * assertions are about timing and ordering, never about a mocked function.
 */

const SLOW = { timeout: 60_000 }
let root: string
let assets: string
let env: NodeJS.ProcessEnv

const WRITER = `
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const dir = ${'${DIR}'}
// The real export-console.mjs runs its CLI when it is the entry script, and exits non-zero
// without models. A worker that hands it argv[1] would die silently on every real domaiNN.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) process.exit(3)
export async function writeConsole({ rootDir }) {
  const busy = join(dir, 'busy')
  if (existsSync(busy)) appendFileSync(join(dir, 'overlap'), 'x')
  writeFileSync(busy, '1')
  appendFileSync(join(dir, 'calls'), 'c')
  const delay = existsSync(join(dir, 'delay')) ? Number(readFileSync(join(dir, 'delay'), 'utf8')) : 0
  await new Promise((r) => setTimeout(r, delay))
  rmSync(busy, { force: true })
  if (existsSync(join(dir, 'fail'))) throw new Error('writer exploded')
  writeFileSync(join(rootDir, 'domaiNN_console.html'), '<html></html>')
  return { path: join(rootDir, 'domaiNN_console.html'), status: 'written', opened: false }
}
`

const calls = (): number =>
  existsSync(join(assets, 'calls')) ? readFileSync(join(assets, 'calls'), 'utf8').length : 0

async function until(check: () => boolean, ms = 20_000): Promise<void> {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting for the background refresh')
    await new Promise((r) => setTimeout(r, 50))
  }
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-refresh-root-')))
  assets = realpathSync(mkdtempSync(join(tmpdir(), 'nn-refresh-assets-')))
  writeFileSync(
    join(assets, 'export-console.mjs'),
    WRITER.replace('${DIR}', JSON.stringify(assets)),
    'utf-8',
  )
  env = {
    ...process.env,
    INNFO_CONSOLE_DIR: assets,
    INNFO_CONSOLE_REFRESH: 'on',
    INNFO_CONSOLE_REFRESH_DEBOUNCE_MS: '100',
  }
})

afterEach(async () => {
  // The worker removes its lock last: wait for it so the temp dirs go away cleanly.
  const lock = join(root, '.cognnitive', 'console-refresh', 'lock')
  await until(() => !existsSync(lock)).catch(() => undefined)
  rmSync(root, { recursive: true, force: true })
  rmSync(assets, { recursive: true, force: true })
})

describe('requestConsoleRefresh', () => {
  it(
    'returns while a slow writer is still running, and the console ends up fresh',
    SLOW,
    async () => {
      writeFileSync(join(assets, 'delay'), '1500')
      const started = Date.now()
      const requested = requestConsoleRefresh(root, { run: 'r1', seq: 3 }, { env })
      expect(Date.now() - started).toBeLessThan(1000)
      expect(requested).toEqual({ regenerating: true })
      expect(consoleFreshness(root, 'r1', 3).fresh).toBe(false)
      await until(() => consoleFreshness(root, 'r1', 3).fresh)
      expect(existsSync(join(root, 'domaiNN_console.html'))).toBe(true)
      expect(calls()).toBe(1)
    },
  )

  it(
    'coalesces a burst of requests into one regeneration that covers the last seq',
    SLOW,
    async () => {
      writeFileSync(join(assets, 'delay'), '300')
      for (let seq = 1; seq <= 5; seq++) requestConsoleRefresh(root, { run: 'r1', seq }, { env })
      await until(() => consoleFreshness(root, 'r1', 5).fresh)
      expect(calls()).toBe(1)
    },
  )

  it('follows up once when a request lands while a regeneration is running', SLOW, async () => {
    writeFileSync(join(assets, 'delay'), '800')
    requestConsoleRefresh(root, { run: 'r1', seq: 1 }, { env })
    await until(() => calls() === 1)
    requestConsoleRefresh(root, { run: 'r1', seq: 2 }, { env })
    await until(() => consoleFreshness(root, 'r1', 2).fresh)
    expect(calls()).toBe(2)
    expect(existsSync(join(assets, 'overlap'))).toBe(false)
  })

  it('never runs two writers at once, even from two requesters', SLOW, async () => {
    writeFileSync(join(assets, 'delay'), '400')
    requestConsoleRefresh(root, { run: 'a', seq: 1 }, { env })
    requestConsoleRefresh(root, { run: 'b', seq: 1 }, { env })
    await until(() => consoleFreshness(root, 'a', 1).fresh && consoleFreshness(root, 'b', 1).fresh)
    expect(existsSync(join(assets, 'overlap'))).toBe(false)
  })

  it('reports a failing writer as a warning on the next read, never as a throw', SLOW, async () => {
    writeFileSync(join(assets, 'fail'), '1')
    expect(() => requestConsoleRefresh(root, { run: 'r1', seq: 1 }, { env })).not.toThrow()
    await until(() => consoleFreshness(root, 'r1', 1).warning !== undefined)
    const read = consoleFreshness(root, 'r1', 1)
    expect(read.fresh).toBe(false)
    expect(read.warning).toContain('writer exploded')
    expect(read.warning).toContain('regenerate_console')
  })

  it('reports a console writer that cannot even be loaded', SLOW, async () => {
    writeFileSync(join(assets, 'export-console.mjs'), 'throw new Error("broken asset")\n', 'utf-8')
    requestConsoleRefresh(root, { run: 'r1', seq: 1 }, { env })
    await until(() => consoleFreshness(root, 'r1', 1).warning !== undefined)
    expect(consoleFreshness(root, 'r1', 1).warning).toContain('broken asset')
  })

  it('does nothing when INNFO_CONSOLE_REFRESH is off', SLOW, async () => {
    const off = { ...env, INNFO_CONSOLE_REFRESH: 'off' }
    expect(requestConsoleRefresh(root, { run: 'r1', seq: 1 }, { env: off })).toEqual({
      regenerating: false,
    })
    expect(withRunConsole(root, { ok: true, run: 'r1', seq: 1 }, { env: off })).toEqual({
      ok: true,
      run: 'r1',
      seq: 1,
    })
    await new Promise((r) => setTimeout(r, 500))
    expect(calls()).toBe(0)
    expect(existsSync(join(root, '.cognnitive'))).toBe(false)
  })

  it('warns at once when no console assets can be found', SLOW, () => {
    const bare = { ...env, INNFO_CONSOLE_DIR: join(assets, 'nope') }
    const requested = requestConsoleRefresh(
      root,
      { run: 'r1', seq: 1 },
      { env: bare, home: join(root, 'no-home'), devRoot: null },
    )
    expect(requested.regenerating).toBe(false)
    expect(requested.warning).toContain('Console assets not found')
  })
})

describe('a request without a run', () => {
  it('is recorded and debounced with run requests', SLOW, async () => {
    writeFileSync(join(assets, 'delay'), '300')
    expect(requestConsoleRefresh(root, undefined, { env })).toEqual({ regenerating: true })
    requestConsoleRefresh(root, { run: 'r1', seq: 4 }, { env })
    requestConsoleRefresh(root, undefined, { env })
    const token = JSON.parse(
      readFileSync(join(root, '.cognnitive', 'console-refresh', 'request.json'), 'utf8'),
    ).token
    await until(() => consoleFreshness(root, 'r1', 4).fresh)
    expect(calls()).toBe(1)
    const done = JSON.parse(
      readFileSync(join(root, '.cognnitive', 'console-refresh', 'done.json'), 'utf8'),
    )
    expect(done.token).toBe(token)
    expect(done.runs).toEqual({ r1: 4 })
  })
})

describe('withRunConsole', () => {
  it('adds console_regenerating and leaves the result untouched', SLOW, async () => {
    writeFileSync(join(assets, 'delay'), '1500')
    const started = Date.now()
    const result = withRunConsole(root, { ok: true, run: 'r1', seq: 2 }, { env })
    expect(Date.now() - started).toBeLessThan(1000)
    expect(result).toMatchObject({ ok: true, run: 'r1', seq: 2, console_regenerating: true })
    await until(() => consoleFreshness(root, 'r1', 2).fresh)
  })

  it('never regenerates after a refusal', SLOW, async () => {
    const result = withRunConsole(root, { ok: false, code: 'RUN_BUSY' }, { env })
    expect(result).toEqual({ ok: false, code: 'RUN_BUSY' })
    await new Promise((r) => setTimeout(r, 500))
    expect(calls()).toBe(0)
  })
})
