import { describe, it, expect } from 'vitest'
import {
  lockRecords,
  originOf,
  resolveProvenance,
  type ProvenanceLockDocument,
} from './provenanceLink.js'

const CANON =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts'
const PACKAGES = 'https://packages.example.com/reporting'
const OTHER_PACKAGES = 'https://other.example.com/reporting'

const LOCK: ProvenanceLockDocument = {
  format_version: 1,
  blueprints: {
    business: {
      version: 'V_0-5-2',
      tag: 'blueprints-v0.115.0',
      commit: 'a'.repeat(40),
      distribution_url: `${CANON}/business`,
      digests: {},
    },
    filesourced: {
      version: 'V_0-1-0',
      tag: null,
      commit: null,
      distribution_url: null,
      digests: {},
      source: 'file',
    },
    reporting: {
      version: 'V_0-1-0',
      tag: null,
      commit: null,
      distribution_url: PACKAGES,
      digests: {},
      source: 'url',
    },
  },
}

describe('originOf', () => {
  it('keeps only the directory of a canonical versioned spec URL', () => {
    expect(originOf(`${CANON}/business/business_V_0-5-2_NN.md`)).toBe(`${CANON}/business`)
    expect(originOf(`${CANON}/business/V_0-5-2/spec_NN.md`)).toBe(`${CANON}/business`)
  })

  it('keeps only the directory of an unversioned spec URL', () => {
    expect(originOf(`${CANON}/business/spec_NN.md`)).toBe(`${CANON}/business`)
  })

  it('treats a bare package URL as its own origin and tolerates a trailing slash', () => {
    expect(originOf(PACKAGES)).toBe(PACKAGES)
    expect(originOf(`${PACKAGES}/`)).toBe(PACKAGES)
  })

  it('is not fooled by a query string or a fragment', () => {
    expect(originOf(`${PACKAGES}/versions.json?tag=x#y`)).toBe(PACKAGES)
  })

  it('a trailing slash is the same origin, never a different one', () => {
    expect(originOf(`${PACKAGES}/`)).toBe(originOf(PACKAGES))
  })

  it('a bare host is its own origin', () => {
    expect(originOf('https://packages.example.com')).toBe('https://packages.example.com')
  })

  it('returns null for anything that is not an http(s) URL', () => {
    for (const bad of [null, undefined, '', 'specs/bluepriNNts/business/spec_NN.md', 'ftp://x/y']) {
      expect(originOf(bad)).toBeNull()
    }
  })
})

describe('lockRecords (the shape of the on-disk lock)', () => {
  it('reports an absent lock as an empty record set, not an error', () => {
    expect(lockRecords(undefined)).toEqual({ ok: true, reason: null, byOrigin: new Map() })
    expect(lockRecords(null)).toEqual({ ok: true, reason: null, byOrigin: new Map() })
  })

  it('reports an unreadable lock as unreadable, never as empty', () => {
    const unreadable = lockRecords('{not json')
    expect(unreadable.ok).toBe(false)
    expect(unreadable.reason).toMatch(/not JSON|unreadable/i)
    expect(unreadable.byOrigin.size).toBe(0)
  })

  it('refuses a document whose blueprints is not an object', () => {
    const bad = lockRecords({ blueprints: [] })
    expect(bad.ok).toBe(false)
    expect(bad.reason).toMatch(/blueprints/)
  })

  it('indexes a record by its distribution_url, never by its name', () => {
    const { byOrigin } = lockRecords(LOCK)
    expect(byOrigin.get(`${CANON}/business`)?.name).toBe('business')
    expect(byOrigin.get(PACKAGES)?.name).toBe('reporting')
    // A name alone is not a key.
    expect(byOrigin.get('business')).toBeUndefined()
  })

  it('drops a record that names no URL: nothing to key it by', () => {
    const { byOrigin } = lockRecords(LOCK)
    expect(byOrigin.get('filesourced')).toBeUndefined()
    expect(byOrigin.size).toBe(2)
  })

  it('ignores a record that is not an object', () => {
    const { byOrigin } = lockRecords({ blueprints: { junk: 'nope', business: 'also nope' } })
    expect(byOrigin.size).toBe(0)
  })
})

describe('resolveProvenance', () => {
  const channels = [
    { name: 'official', distribution_url: CANON },
    {
      name: 'community',
      distribution_url: 'https://channels.test/community/main/iNNfo/specs/bluepriNNts',
      third_party: true,
    },
  ]

  it('a model with no origin is not recorded', () => {
    const link = resolveProvenance({ parentUrl: null, locks: [lockRecords(LOCK)], channels })
    expect(link.record).toBeNull()
    expect(link.thirdParty).toBe(false)
  })

  it('a core unit in the lock is recorded with its channel', () => {
    const link = resolveProvenance({
      parentUrl: `${CANON}/business/business_V_0-5-2_NN.md`,
      locks: [lockRecords(LOCK)],
      channels,
    })
    expect(link.record?.name).toBe('business')
    expect(link.record?.installed).toBe('V_0-5-2')
    expect(link.channel).toBe('official')
    expect(link.thirdParty).toBe(false)
  })

  it('an unlisted unit resolves from THE OTHER lock, keyed by its origin', () => {
    // The unit lives in the operator's own bluepriNNts directory; the workspace lock has
    // no record of it. Both locks are consulted, and the origin — not the model path —
    // decides which record applies.
    const workspaceLock = lockRecords({ blueprints: {} })
    const machineLock = lockRecords(LOCK)
    const link = resolveProvenance({
      parentUrl: `${PACKAGES}/spec_NN.md`,
      locks: [workspaceLock, machineLock],
      channels,
    })
    expect(link.record?.name).toBe('reporting')
    expect(link.record?.installed).toBe('V_0-1-0')
  })

  it('a record is applied only to the unit that carries its origin', () => {
    const link = resolveProvenance({
      parentUrl: OTHER_PACKAGES,
      locks: [lockRecords(LOCK)],
      channels,
    })
    expect(link.record).toBeNull()
  })

  it('a channel named by the record decides third-party status', () => {
    const link = resolveProvenance({
      parentUrl: PACKAGES,
      locks: [lockRecords(LOCK)],
      channels: [{ name: 'official', distribution_url: `https://official.test/root` }],
    })
    expect(link.record?.name).toBe('reporting')
    // No channel's root contains this origin.
    expect(link.channel).toBeNull()
    expect(link.thirdParty).toBe(true)
  })

  it('an origin under a third-party channel is third-party and names that channel', () => {
    const root = 'https://channels.test/community/main/iNNfo/specs/bluepriNNts'
    const link = resolveProvenance({
      parentUrl: `${root}/reporting`,
      locks: [
        lockRecords({
          blueprints: { reporting: { version: 'V_0-1-0', distribution_url: `${root}/reporting` } },
        }),
      ],
      channels: [
        { name: 'official', distribution_url: CANON },
        { name: 'community', distribution_url: root, third_party: true },
      ],
    })
    expect(link.channel).toBe('community')
    expect(link.thirdParty).toBe(true)
  })

  it('an origin under a first-party channel inside another root is still first-party', () => {
    const root = 'https://channels.test/team/main/iNNfo/specs/bluepriNNts'
    const link = resolveProvenance({
      parentUrl: `${root}/business`,
      locks: [
        lockRecords({
          blueprints: { business: { version: 'V_0-1-0', distribution_url: `${root}/business` } },
        }),
      ],
      channels: [
        { name: 'official', distribution_url: CANON },
        { name: 'team', distribution_url: root },
      ],
    })
    expect(link.channel).toBe('team')
    expect(link.thirdParty).toBe(false)
  })

  it('an origin under the official channel root is first-party', () => {
    const link = resolveProvenance({
      parentUrl: `${CANON}/business/spec_NN.md`,
      locks: [lockRecords(LOCK)],
      channels,
    })
    expect(link.thirdParty).toBe(false)
  })

  it('an origin outside every first-party channel is third-party, even with no flag', () => {
    const link = resolveProvenance({
      parentUrl: PACKAGES,
      locks: [lockRecords(LOCK)],
      channels: [{ name: 'official', distribution_url: CANON }],
    })
    expect(link.thirdParty).toBe(true)
  })

  it('an unreadable lock degrades the lookup and says so; it never guesses a record', () => {
    const link = resolveProvenance({
      parentUrl: `${CANON}/business/spec_NN.md`,
      locks: [lockRecords('{not json'), lockRecords(LOCK)],
      channels,
    })
    expect(link.record?.name).toBe('business')
    expect(link.unreadable.length).toBe(1)
    expect(link.unreadable[0]).toMatch(/not JSON|unreadable/i)
  })

  it('when both locks record the same origin, the earlier lock wins and the order is stated', () => {
    const first = lockRecords({
      blueprints: { a: { version: 'V_0-1-0', distribution_url: PACKAGES } },
    })
    const second = lockRecords({
      blueprints: { b: { version: 'V_0-9-9', distribution_url: PACKAGES } },
    })
    const link = resolveProvenance({ parentUrl: PACKAGES, locks: [first, second], channels })
    expect(link.record?.name).toBe('a')
    expect(link.record?.installed).toBe('V_0-1-0')
  })
})

describe('the record shapes the installer really writes', () => {
  const official = [{ name: 'official', distribution_url: CANON }]

  it('a digest-pinned channel install carries its source and its unit address', () => {
    const lock = lockRecords({
      blueprints: {
        business: {
          version: 'V_0-5-2',
          tag: null,
          commit: null,
          distribution_url: `${CANON}/business`,
          digests: {},
          source: 'channel',
          archive_digest: `sha256:${'b'.repeat(64)}`,
        },
      },
    })
    const link = resolveProvenance({
      parentUrl: `${CANON}/business/spec_NN.md`,
      locks: [lock],
      channels: official,
    })
    expect(link.record?.source).toBe('channel')
    expect(link.channel).toBe('official')
    expect(link.thirdParty).toBe(false)
  })

  it('a URL install is never first-party, even at an address under a first-party root', () => {
    const lookalike = `${CANON}/lookalike`
    const lock = lockRecords({
      blueprints: {
        lookalike: {
          version: 'V_0-1-0',
          tag: null,
          commit: null,
          distribution_url: lookalike,
          digests: {},
          source: 'url',
        },
      },
    })
    const link = resolveProvenance({ parentUrl: lookalike, locks: [lock], channels: official })
    expect(link.record?.source).toBe('url')
    expect(link.thirdParty).toBe(true)
  })

  it('a file install is never first-party either', () => {
    const lock = lockRecords({
      blueprints: {
        handed: {
          version: 'V_0-1-0',
          distribution_url: `${CANON}/handed`,
          digests: {},
          source: 'file',
        },
      },
    })
    const link = resolveProvenance({
      parentUrl: `${CANON}/handed`,
      locks: [lock],
      channels: official,
    })
    expect(link.thirdParty).toBe(true)
  })

  it('a legacy record with a source but no address links to nothing and shadows nothing', () => {
    // What URL installs wrote before they recorded the package address.
    const lock = lockRecords({
      blueprints: {
        reporting: {
          version: 'V_0-1-0',
          tag: null,
          commit: null,
          distribution_url: null,
          digests: {},
          source: 'url',
        },
        business: { version: 'V_0-5-2', distribution_url: `${CANON}/business`, digests: {} },
      },
    })
    expect(lock.ok).toBe(true)
    expect(lock.byOrigin.size).toBe(1)
    const legacy = resolveProvenance({ parentUrl: PACKAGES, locks: [lock], channels: official })
    expect(legacy.record).toBeNull()
    const business = resolveProvenance({
      parentUrl: `${CANON}/business`,
      locks: [lock],
      channels: official,
    })
    expect(business.record?.name).toBe('business')
    expect(business.thirdParty).toBe(false)
  })
})
