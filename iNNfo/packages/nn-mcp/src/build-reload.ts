/**
 * Serving a newer installed build from a running process.
 *
 * A package update replaces the bundle on disk while the process that serves it keeps the
 * bytes it booted from. Refusing every call until a human restarts the client strands every
 * running session, so the process imports the new build itself: the module the transport
 * is connected to stays the only owner of the `Server`, and its handlers delegate to the
 * module this resolver hands back. The logic takes its dependencies so a test needs no
 * second bundle on disk.
 */
import type { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js'

/** The slice of a built `server.js` that delegation relies on. */
export interface BuildModule {
  BUILD_VERSION: string | null
  toolDefinitions: Tool[]
  dispatchTool: (
    name: string,
    args: Record<string, unknown>,
    staleNotice?: string | null,
  ) => Promise<CallToolResult>
}

export type BuildResolution =
  { kind: 'local' } | { kind: 'delegate'; build: BuildModule } | { kind: 'stale'; notice: string }

export interface BuildReloaderDeps {
  /** Version baked into this process; `null` when running from source. */
  runningVersion: string | null
  /** `import.meta.url` of the file this process runs from. */
  baseUrl: string
  /** First bytes of that file, or `null` when unreadable. */
  readHead: () => string | null
  stat: () => { mtimeMs: number; size: number } | null
  importBuild: (url: string) => Promise<unknown>
  /** Tells the connected client the tool list may have changed. */
  notifyToolsChanged: () => Promise<void>
}

/** The `Version:` line of the bundle's legal-comment banner. */
const BANNER_VERSION = /^\s*\*\s*Version:\s*(\S+)\s*$/m

/** The version named by a bundle's banner, or `null` for a file that carries none. */
export function bannerVersionOf(source: string): string | null {
  const match = BANNER_VERSION.exec(source)
  return match ? match[1] : null
}

/** The one-line restart hint, or `null` when the served file matches this process. */
export function staleBuildNotice(running: string | null, onDisk: string | null): string | null {
  if (!running || !onDisk || running === onDisk) return null
  return (
    `nn-mcp ${running} is running but the installed bundle is now ${onDisk}: ` +
    `restart the MCP process to serve the updated build.`
  )
}

function isBuildModule(mod: unknown, version: string): mod is BuildModule {
  const m = mod as Partial<BuildModule> | null
  return (
    !!m &&
    typeof m.dispatchTool === 'function' &&
    Array.isArray(m.toolDefinitions) &&
    m.BUILD_VERSION === version
  )
}

export function createBuildReloader(deps: BuildReloaderDeps): {
  resolve: () => Promise<BuildResolution>
} {
  const loaded = new Map<string, BuildModule>()
  const inflight = new Map<string, Promise<BuildModule | null>>()
  const failed = new Set<string>()

  // Node caches a failed or partial import per URL, so the mtime and size of the file
  // are part of it: a rewritten file is a new URL and gets a fresh attempt.
  function urlFor(version: string, stat: { mtimeMs: number; size: number }): string {
    const base = new URL(deps.baseUrl)
    base.search = ''
    base.hash = ''
    return `${base.href}?v=${encodeURIComponent(version)}&t=${stat.mtimeMs}-${stat.size}`
  }

  function load(url: string, version: string): Promise<BuildModule | null> {
    const existing = inflight.get(url)
    if (existing) return existing
    const attempt = (async () => {
      try {
        const mod = await deps.importBuild(url)
        if (!isBuildModule(mod, version)) throw new Error('not a build of ' + version)
        loaded.set(version, mod)
        try {
          await deps.notifyToolsChanged()
        } catch {
          // The call that triggered the switch must not fail on a notification.
        }
        return mod
      } catch {
        failed.add(url)
        return null
      } finally {
        inflight.delete(url)
      }
    })()
    inflight.set(url, attempt)
    return attempt
  }

  async function resolve(): Promise<BuildResolution> {
    const running = deps.runningVersion
    if (!running) return { kind: 'local' }
    const head = deps.readHead()
    const onDisk = head === null ? null : bannerVersionOf(head)
    if (!onDisk || onDisk === running) return { kind: 'local' }

    const known = loaded.get(onDisk)
    if (known) return { kind: 'delegate', build: known }

    const notice = staleBuildNotice(running, onDisk) as string
    const stat = deps.stat()
    if (!stat) return { kind: 'stale', notice }
    const url = urlFor(onDisk, stat)
    if (failed.has(url)) return { kind: 'stale', notice }
    const build = await load(url, onDisk)
    return build ? { kind: 'delegate', build } : { kind: 'stale', notice }
  }

  return { resolve }
}
