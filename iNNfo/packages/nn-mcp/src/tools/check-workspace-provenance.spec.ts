import { describe, it, expect } from 'vitest'
import { join } from 'node:path'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { provenanceLinkInputs, readWorkspaceProvenance } from './check-workspace-provenance'

const root = join(import.meta.dirname!, '..', '..', 'temp-test-provenance-port')
const CANON =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts'
const PACKAGES = 'https://packages.example.com/reporting'

async function writeLock(blueprints: Record<string, unknown>): Promise<void> {
  await mkdir(join(root, 'specs', 'bluepriNNts'), { recursive: true })
  await writeFile(
    join(root, 'specs', 'bluepriNNts', '.blueprint-lock.json'),
    JSON.stringify({ format_version: 1, blueprints }),
    'utf-8',
  )
}

describe('provenanceLinkInputs', () => {
  it('passes the channels through and marks a third-party one', () => {
    const inputs = provenanceLinkInputs(
      [
        { name: 'official', distribution_url: CANON },
        {
          name: 'community',
          distribution_url: 'https://channels.test/community/main/x',
          third_party: true,
        },
      ],
      [{ ok: true, reason: null, byOrigin: new Map() }],
    )
    expect(inputs.channels[1].third_party).toBe(true)
    expect(inputs.locks).toHaveLength(1)
  })

  it('an unreadable lock list is still a list, never a silent empty one', () => {
    const inputs = provenanceLinkInputs([], [{ ok: false, reason: 'boom', byOrigin: new Map() }])
    expect(inputs.locks[0].ok).toBe(false)
  })
})

describe('readWorkspaceProvenance', () => {
  it('reads the workspace lock and indexes it by origin', async () => {
    await rm(root, { recursive: true, force: true })
    await writeLock({
      reporting: { version: 'V_0-2-0', distribution_url: PACKAGES, digests: {} },
    })
    try {
      const locks = await readWorkspaceProvenance(root)
      expect(locks).toHaveLength(1)
      expect(locks[0].ok).toBe(true)
      expect(locks[0].byOrigin.get(PACKAGES)?.installed).toBe('V_0-2-0')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('a workspace with no lock is an empty record set, not an error', async () => {
    await rm(root, { recursive: true, force: true })
    await mkdir(root, { recursive: true })
    try {
      const locks = await readWorkspaceProvenance(root)
      expect(locks).toHaveLength(1)
      expect(locks[0].ok).toBe(true)
      expect(locks[0].byOrigin.size).toBe(0)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('an unreadable lock is reported, never treated as empty', async () => {
    await rm(root, { recursive: true, force: true })
    await mkdir(join(root, 'specs', 'bluepriNNts'), { recursive: true })
    await writeFile(
      join(root, 'specs', 'bluepriNNts', '.blueprint-lock.json'),
      '{not json',
      'utf-8',
    )
    try {
      const locks = await readWorkspaceProvenance(root)
      expect(locks[0].ok).toBe(false)
      expect(String(locks[0].reason)).toMatch(/JSON/i)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
