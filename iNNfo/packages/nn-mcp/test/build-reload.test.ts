import { describe, it, expect, vi } from 'vitest'
import { createBuildReloader, type BuildModule } from '../src/build-reload.js'

const banner = (v: string) => `/*!\n * nn-mcp.bundle.js\n * Version: ${v}\n */\n`

function fakeBuild(version: string): BuildModule {
  return {
    BUILD_VERSION: version,
    toolDefinitions: [],
    dispatchTool: vi.fn(async () => ({ content: [{ type: 'text' as const, text: version }] })),
  }
}

function setup(opts: { running?: string | null; disk?: string | null } = {}) {
  const state = {
    disk: opts.disk === undefined ? '1.0.0' : opts.disk,
    mtimeMs: 1,
    size: 100,
    imports: [] as string[],
    modules: new Map<string, unknown>(),
    fail: new Set<string>(),
  }
  const notify = vi.fn(async () => {})
  const reloader = createBuildReloader({
    runningVersion: opts.running === undefined ? '1.0.0' : opts.running,
    baseUrl: 'file:///x/nn-mcp.bundle.js?boot=1#frag',
    readHead: () => (state.disk === null ? null : banner(state.disk)),
    stat: () => ({ mtimeMs: state.mtimeMs, size: state.size }),
    importBuild: async (url) => {
      state.imports.push(url)
      if (state.fail.has(url)) throw new Error('boom')
      return state.modules.get(url) ?? fakeBuild(state.disk as string)
    },
    notifyToolsChanged: notify,
  })
  return { state, notify, reloader }
}

describe('createBuildReloader', () => {
  it('serves locally when the file names the running version', async () => {
    const { reloader, state } = setup()
    expect(await reloader.resolve()).toEqual({ kind: 'local' })
    expect(state.imports).toEqual([])
  })

  it('imports a newer banner by versioned url and delegates', async () => {
    const { reloader, state, notify } = setup({ disk: '1.1.0' })
    const r = await reloader.resolve()
    expect(r.kind).toBe('delegate')
    expect(state.imports).toEqual(['file:///x/nn-mcp.bundle.js?v=1.1.0&t=1-100'])
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it('does not re-import or re-notify on the next call of the same build', async () => {
    const { reloader, state, notify } = setup({ disk: '1.1.0' })
    await reloader.resolve()
    await reloader.resolve()
    expect(state.imports).toHaveLength(1)
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it('falls back to RESTART_REQUIRED on a failed import and never retries the same url', async () => {
    const { reloader, state, notify } = setup({ disk: '1.1.0' })
    state.fail.add('file:///x/nn-mcp.bundle.js?v=1.1.0&t=1-100')
    const r = await reloader.resolve()
    expect(r.kind).toBe('stale')
    expect((r as { notice: string }).notice).toContain('restart the MCP process')
    await reloader.resolve()
    expect(state.imports).toHaveLength(1)
    expect(notify).not.toHaveBeenCalled()
  })

  it('retries a rewritten file (new mtime) as a new url', async () => {
    const { reloader, state } = setup({ disk: '1.1.0' })
    state.fail.add('file:///x/nn-mcp.bundle.js?v=1.1.0&t=1-100')
    await reloader.resolve()
    state.mtimeMs = 2
    const r = await reloader.resolve()
    expect(r.kind).toBe('delegate')
    expect(state.imports).toHaveLength(2)
  })

  it('refuses a module that does not export the banner version', async () => {
    const { reloader, state } = setup({ disk: '1.1.0' })
    state.modules.set('file:///x/nn-mcp.bundle.js?v=1.1.0&t=1-100', fakeBuild('9.9.9'))
    expect((await reloader.resolve()).kind).toBe('stale')
  })

  it('refuses a module missing dispatchTool or toolDefinitions', async () => {
    const { reloader, state } = setup({ disk: '1.1.0' })
    state.modules.set('file:///x/nn-mcp.bundle.js?v=1.1.0&t=1-100', { BUILD_VERSION: '1.1.0' })
    expect((await reloader.resolve()).kind).toBe('stale')
  })

  it('shares one import between concurrent calls', async () => {
    const { reloader, state, notify } = setup({ disk: '1.1.0' })
    const [a, b] = await Promise.all([reloader.resolve(), reloader.resolve()])
    expect(a.kind).toBe('delegate')
    expect(b.kind).toBe('delegate')
    expect(state.imports).toHaveLength(1)
    expect(notify).toHaveBeenCalledTimes(1)
  })

  it('chains later updates from the original module', async () => {
    const { reloader, state, notify } = setup({ disk: '1.1.0' })
    await reloader.resolve()
    state.disk = '1.2.0'
    state.mtimeMs = 3
    const r = await reloader.resolve()
    expect(r.kind).toBe('delegate')
    expect(state.imports[1]).toBe('file:///x/nn-mcp.bundle.js?v=1.2.0&t=3-100')
    expect(notify).toHaveBeenCalledTimes(2)
  })

  it('a notification failure does not fail the call', async () => {
    const { reloader, notify } = setup({ disk: '1.1.0' })
    notify.mockRejectedValue(new Error('closed'))
    expect((await reloader.resolve()).kind).toBe('delegate')
  })

  it('never reloads from source (no running version)', async () => {
    const { reloader, state } = setup({ running: null, disk: '1.1.0' })
    expect(await reloader.resolve()).toEqual({ kind: 'local' })
    expect(state.imports).toEqual([])
  })

  it('serves locally when the file carries no banner or cannot be read', async () => {
    const { reloader } = setup({ disk: null })
    expect(await reloader.resolve()).toEqual({ kind: 'local' })
  })
})

describe('server wiring', () => {
  it('declares the listChanged capability', async () => {
    const mod = await import('../src/server.js')
    expect(mod.serverOptions.capabilities.tools).toEqual({ listChanged: true })
  })

  it('isDirectRunOf: the entry file runs, the same file imported with a query does not', async () => {
    const { isDirectRunOf } = await import('../src/server.js')
    const argv1 = process.platform === 'win32' ? 'C:\\x\\nn-mcp.bundle.js' : '/x/nn-mcp.bundle.js'
    const href = (await import('node:url')).pathToFileURL(argv1).href
    expect(isDirectRunOf(href, argv1)).toBe(true)
    expect(isDirectRunOf(`${href}?v=1.1.0&t=1-100`, argv1)).toBe(false)
    expect(isDirectRunOf(`${href}#x`, argv1)).toBe(false)
    expect(isDirectRunOf(href, undefined)).toBe(false)
  })
})
