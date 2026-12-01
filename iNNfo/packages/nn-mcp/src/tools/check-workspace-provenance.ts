/**
 * The `readProvenance` port adapter for `check_domain`.
 *
 * The linking RULE lives in nn-core (`workspace/integrity/provenanceLink.ts`), so the
 * preflight CLI and this tool answer one question the same way. This module is only the
 * Node half: it reads the workspace's `.blueprint-lock.json` off disk and hands the
 * parsed document to the shared rule.
 *
 * Only the workspace lock is read here, on purpose. A workspace's own lock is the more
 * specific answer, and it is the one this tool can reach without guessing where a
 * machine-wide install lives. The machine lock is the CLI's `--blueprints-dir`; when the
 * two disagree, the workspace copy is what the tool reports for that workspace.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  CANONICAL_BLUEPRINTS_DIR,
  compareVersions,
  lockRecords,
  originOf,
  type ChannelRef,
  type ProvenanceLockDocument,
} from '@cognnitive/nn-core'

/** Where `install` writes the provenance record for a workspace. */
export const WORKSPACE_LOCK_FILE = '.blueprint-lock.json'

/**
 * How long a deliberate `versions.json` read may take. A routine integrity pass never
 * makes this call (see `fetchPublishedVersion` below); an opted-in one must still not
 * hang the tool, so it is bounded like the catalog fetch.
 */
export const PUBLISHED_VERSION_TIMEOUT_MS = 2500

type LockIndex = ReturnType<typeof lockRecords>

/**
 * The provenance link inputs of one pass: the workspace lock, indexed by origin.
 *
 * A missing file is an empty lock (nothing installed, or installed before provenance
 * existed); an unreadable one is `ok: false`, which the builder reports as a degraded
 * slice instead of pretending nothing is installed.
 */
export async function readWorkspaceProvenance(rootDir: string): Promise<LockIndex[]> {
  // The installer writes the lock beside the installed units, under specs/bluepriNNts
  // (scripts/lib/blueprint-provenance.js); reading `<root>/bluepriNNts` saw no lock at all.
  const file = join(rootDir, CANONICAL_BLUEPRINTS_DIR, WORKSPACE_LOCK_FILE)
  let text: string
  try {
    text = await readFile(file, 'utf-8')
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return [lockRecords(undefined)]
    /* v8 ignore start */
    // A directory, a permission error: reported, never silently empty.
    return [{ ok: false, reason: `${file}: ${(err as Error).message}`, byOrigin: new Map() }]
    /* v8 ignore stop */
  }
  return [lockRecords(text as ProvenanceLockDocument)]
}

/**
 * Normalises the channel list into the linking rule's shape.
 *
 * `third_party` is carried through verbatim: the rule, not the caller, decides what a
 * third-party channel means for the classification.
 */
export function provenanceLinkInputs(
  channels: ReadonlyArray<{ name: string; distribution_url: string; third_party?: boolean }>,
  locks: LockIndex[],
): { channels: ChannelRef[]; locks: LockIndex[] } {
  return {
    channels: channels.map((c) => ({
      name: c.name,
      distribution_url: c.distribution_url,
      ...(c.third_party === true ? { third_party: true } : {}),
    })),
    locks,
  }
}

/**
 * The newest version a recorded unit's own origin publishes, read from its
 * `<origin>/versions.json`.
 *
 * OPT-IN ONLY. A routine integrity pass leaves `published` null and classifies from the
 * catalog, so a unit the catalog does not carry is `unlisted` and nobody — least of all a
 * third party whose domain a routine scan would otherwise contact — pays for a network
 * call they did not ask for. `check_domain`'s `fetch_published` is the deliberate opt-in;
 * `status`/`update`/`install` are the always-remote family and do not come through here.
 *
 * Never throws. A remote that is unreachable, 404, or malformed degrades to a named
 * reason so the caller can report it in `degraded[]` and keep the catalog answer — the
 * same discipline `checkFreshness` follows.
 *
 * The body is a HINT: this reads the version list only. The digest/commit verification a
 * real install requires lives in `scripts/lib/blueprint-provenance.js` and is not
 * repeated here — a version read is all a classification needs.
 *
 * @param distributionUrl The unit's recorded distribution URL (never a guess).
 * @returns `{ published }` on success, `{ reason }` when it could not be determined.
 */
export async function fetchPublishedVersion(
  distributionUrl: string,
  timeoutMs: number = PUBLISHED_VERSION_TIMEOUT_MS,
): Promise<{ published: string } | { reason: string }> {
  const origin = originOf(distributionUrl)
  if (!origin) return { reason: `${distributionUrl}: not an http(s) URL, so it publishes nothing` }
  const url = `${origin}/versions.json`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const resp = await fetch(url, { signal: controller.signal })
    if (!resp.ok) return { reason: `${url}: versions.json is not published (HTTP ${resp.status})` }
    const body = (await resp.json()) as unknown
    const list = Array.isArray(body)
      ? body
      : body && typeof body === 'object' && Array.isArray((body as { versions?: unknown }).versions)
        ? ((body as { versions: unknown[] }).versions as unknown[])
        : null
    if (!list) return { reason: `${url}: versions.json is not a version list` }

    let newest: string | null = null
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue
      const version = (entry as { version?: unknown }).version
      if (typeof version !== 'string') continue
      if (newest === null || compareVersions(version, newest) > 0) newest = version
    }
    if (newest === null) return { reason: `${url}: versions.json lists no parsable version` }
    return { published: newest }
  } catch (err) {
    return { reason: `${url}: ${err instanceof Error ? err.message : String(err)}` }
  } finally {
    clearTimeout(timer)
  }
}
