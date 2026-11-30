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
import { lockRecords, type ChannelRef, type ProvenanceLockDocument } from '@cognnitive/nn-core'

/** Where `install` writes the provenance record for a workspace. */
export const WORKSPACE_LOCK_FILE = '.blueprint-lock.json'

type LockIndex = ReturnType<typeof lockRecords>

/**
 * The provenance link inputs of one pass: the workspace lock, indexed by origin.
 *
 * A missing file is an empty lock (nothing installed, or installed before provenance
 * existed); an unreadable one is `ok: false`, which the builder reports as a degraded
 * slice instead of pretending nothing is installed.
 */
export async function readWorkspaceProvenance(rootDir: string): Promise<LockIndex[]> {
  const file = join(rootDir, 'bluepriNNts', WORKSPACE_LOCK_FILE)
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
