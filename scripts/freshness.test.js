#!/usr/bin/env node
/**
 * scripts/freshness.test.js
 *
 * Plain-node tests for scripts/freshness.js's pure computeFreshness().
 * Git is fully injected via a stubbed runGit — no real git, no network.
 */

const assert = require('node:assert')
const { CONSOLE_EXPORT_MODULES } = require('./release/release-keys.js')

const freshnessScript = require.resolve('./freshness.js')

function freshFreshnessModule() {
  delete require.cache[freshnessScript]
  return require(freshnessScript)
}

const HEAD = 'HEAD'

/**
 * Builds an injectable runGit stub from an exact command-string -> response map.
 * A response that is an Error instance is thrown instead of returned.
 * @param {Record<string, string | Error>} responses
 * @returns {(args: string[]) => string}
 */
function fakeRunGit(responses) {
  return (args) => {
    const cmd = args.join(' ')
    if (Object.prototype.hasOwnProperty.call(responses, cmd)) {
      const res = responses[cmd]
      if (res instanceof Error) throw res
      return res
    }
    throw new Error(`unstubbed git command: ${cmd}`)
  }
}

function main() {
  console.log('Running freshness unit tests...')

  // (a) Two subsystems, distinct tags, distinct commitsSincePin — no misattribution.
  {
    const mod = freshFreshnessModule()
    const runGit = fakeRunGit({
      'tag -l skills-v*': 'skills-v2.0.0\n',
      'tag -l blueprints-v*': 'blueprints-v0.18.0\n',
      'tag -l nn-mcp-v*': 'nn-mcp-v0.9.0\n',
      'tag -l nn-console-v*': 'nn-console-v0.2.0\n',

      'rev-parse skills-v2.0.0^{commit}': '6ad8eb8000000000000000000000000000000000\n',
      'log -1 --format=%cI skills-v2.0.0': '2026-09-16T08:41:12+00:00\n',
      'rev-list --count skills-v2.0.0..HEAD -- skills/': '9\n',
      'diff --name-only skills-v2.0.0..HEAD -- skills/':
        'skills/nn-preflight/scripts/preflight-check.js\n',

      'rev-parse blueprints-v0.18.0^{commit}': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n',
      'log -1 --format=%cI blueprints-v0.18.0': '2026-09-10T00:00:00+00:00\n',
      'rev-list --count blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/': '3\n',
      'diff --name-only blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/':
        'iNNfo/specs/bluepriNNts/business/spec_01.md\n',

      'rev-parse nn-mcp-v0.9.0^{commit}': 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n',
      'log -1 --format=%cI nn-mcp-v0.9.0': '2026-09-01T00:00:00+00:00\n',
      'rev-list --count nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '0\n',
      'diff --name-only nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '',

      'rev-parse nn-console-v0.2.0^{commit}': 'cccccccccccccccccccccccccccccccccccccccc\n',
      'log -1 --format=%cI nn-console-v0.2.0': '2026-08-01T00:00:00+00:00\n',
      [`rev-list --count nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '0\n',
      [`diff --name-only nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '',
    })
    const subsystems = mod.computeFreshness({ runGit, head: HEAD })
    assert.strictEqual(subsystems.skills.commitsSincePin, 9, 'skills drift must be 9')
    assert.strictEqual(subsystems.blueprints.commitsSincePin, 3, 'blueprints drift must be 3')
    assert.notStrictEqual(
      subsystems.skills.commitsSincePin,
      subsystems.blueprints.commitsSincePin,
      'skills and blueprints drift must not be conflated',
    )
    assert.deepStrictEqual(
      subsystems.skills.filesTouched,
      ['skills/nn-preflight/scripts/preflight-check.js'],
      'skills filesTouched must only list skills/ paths',
    )
    console.log('✔ (a) two subsystems, distinct tags, distinct commitsSincePin')
  }

  // (b) Unresolvable tag -> commitsSincePin: null + unresolved reason, never 0, never omitted.
  {
    const mod = freshFreshnessModule()
    const runGit = fakeRunGit({
      'tag -l skills-v*': 'skills-v2.0.0\n',
      'tag -l blueprints-v*': 'blueprints-v0.18.0\n',
      'tag -l nn-mcp-v*': 'nn-mcp-v0.9.0\n',
      'tag -l nn-console-v*': 'nn-console-v0.2.0\n',

      'rev-parse skills-v2.0.0^{commit}': new Error('fatal: ambiguous argument'),
      'rev-parse blueprints-v0.18.0^{commit}': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n',
      'log -1 --format=%cI blueprints-v0.18.0': '2026-09-10T00:00:00+00:00\n',
      'rev-list --count blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/': '0\n',
      'diff --name-only blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/': '',
      'rev-parse nn-mcp-v0.9.0^{commit}': 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n',
      'log -1 --format=%cI nn-mcp-v0.9.0': '2026-09-01T00:00:00+00:00\n',
      'rev-list --count nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '0\n',
      'diff --name-only nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '',
      'rev-parse nn-console-v0.2.0^{commit}': 'cccccccccccccccccccccccccccccccccccccccc\n',
      'log -1 --format=%cI nn-console-v0.2.0': '2026-08-01T00:00:00+00:00\n',
      [`rev-list --count nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '0\n',
      [`diff --name-only nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '',
    })
    const subsystems = mod.computeFreshness({ runGit, head: HEAD })
    assert.strictEqual(
      subsystems.skills.commitsSincePin,
      null,
      'unresolved tag must report null, never 0',
    )
    assert.ok(subsystems.skills.unresolved, 'unresolved subsystem must carry a reason')
    assert.notStrictEqual(subsystems.skills, undefined, 'unresolved subsystem must not be omitted')
    console.log('✔ (b) unresolvable tag -> commitsSincePin: null + unresolved reason')
  }

  // (c) Zero commits since pin -> subsystem still published with commitsSincePin: 0, filesTouched: [].
  {
    const mod = freshFreshnessModule()
    const runGit = fakeRunGit({
      'tag -l skills-v*': 'skills-v2.0.0\n',
      'tag -l blueprints-v*': 'blueprints-v0.18.0\n',
      'tag -l nn-mcp-v*': 'nn-mcp-v0.9.0\n',
      'tag -l nn-console-v*': 'nn-console-v0.2.0\n',

      'rev-parse skills-v2.0.0^{commit}': '6ad8eb8000000000000000000000000000000000\n',
      'log -1 --format=%cI skills-v2.0.0': '2026-09-16T08:41:12+00:00\n',
      'rev-list --count skills-v2.0.0..HEAD -- skills/': '0\n',
      'diff --name-only skills-v2.0.0..HEAD -- skills/': '',
      'rev-parse blueprints-v0.18.0^{commit}': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n',
      'log -1 --format=%cI blueprints-v0.18.0': '2026-09-10T00:00:00+00:00\n',
      'rev-list --count blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/': '0\n',
      'diff --name-only blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/': '',
      'rev-parse nn-mcp-v0.9.0^{commit}': 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n',
      'log -1 --format=%cI nn-mcp-v0.9.0': '2026-09-01T00:00:00+00:00\n',
      'rev-list --count nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '0\n',
      'diff --name-only nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '',
      'rev-parse nn-console-v0.2.0^{commit}': 'cccccccccccccccccccccccccccccccccccccccc\n',
      'log -1 --format=%cI nn-console-v0.2.0': '2026-08-01T00:00:00+00:00\n',
      [`rev-list --count nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '0\n',
      [`diff --name-only nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '',
    })
    const subsystems = mod.computeFreshness({ runGit, head: HEAD })
    assert.strictEqual(
      subsystems.skills.commitsSincePin,
      0,
      'zero drift must be reported as 0, not omitted',
    )
    assert.deepStrictEqual(
      subsystems.skills.filesTouched,
      [],
      'zero drift must report an empty filesTouched array',
    )
    assert.ok(
      Object.prototype.hasOwnProperty.call(subsystems, 'skills'),
      'a zero-drift subsystem must not be omitted from the output',
    )
    console.log('✔ (c) zero commits since pin -> commitsSincePin: 0, filesTouched: []')
  }

  // (d) runGit throwing for one subsystem -> that subsystem unresolved, siblings still computed.
  {
    const mod = freshFreshnessModule()
    const runGit = fakeRunGit({
      'tag -l skills-v*': 'skills-v2.0.0\n',
      'tag -l blueprints-v*': 'blueprints-v0.18.0\n',
      'tag -l nn-mcp-v*': 'nn-mcp-v0.9.0\n',
      'tag -l nn-console-v*': 'nn-console-v0.2.0\n',

      'rev-parse skills-v2.0.0^{commit}': '6ad8eb8000000000000000000000000000000000\n',
      'log -1 --format=%cI skills-v2.0.0': new Error('git: unexpected failure'),
      'rev-parse blueprints-v0.18.0^{commit}': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n',
      'log -1 --format=%cI blueprints-v0.18.0': '2026-09-10T00:00:00+00:00\n',
      'rev-list --count blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/': '3\n',
      'diff --name-only blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/':
        'iNNfo/specs/bluepriNNts/business/spec_01.md\n',
      'rev-parse nn-mcp-v0.9.0^{commit}': 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n',
      'log -1 --format=%cI nn-mcp-v0.9.0': '2026-09-01T00:00:00+00:00\n',
      'rev-list --count nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '0\n',
      'diff --name-only nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '',
      'rev-parse nn-console-v0.2.0^{commit}': 'cccccccccccccccccccccccccccccccccccccccc\n',
      'log -1 --format=%cI nn-console-v0.2.0': '2026-08-01T00:00:00+00:00\n',
      [`rev-list --count nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '0\n',
      [`diff --name-only nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '',
    })
    const subsystems = mod.computeFreshness({ runGit, head: HEAD })
    assert.strictEqual(
      subsystems.skills.commitsSincePin,
      null,
      'a mid-computation git failure must unresolve only that subsystem',
    )
    assert.ok(
      subsystems.skills.unresolved,
      'mid-computation failure must carry an unresolved reason',
    )
    assert.strictEqual(
      subsystems.blueprints.commitsSincePin,
      3,
      'sibling subsystems must still be computed',
    )
    console.log(
      '✔ (d) runGit throwing for one subsystem -> that subsystem unresolved, siblings still computed',
    )
  }

  // (e) Output key order stable across runs.
  {
    const mod = freshFreshnessModule()
    const runGit = fakeRunGit({
      'tag -l skills-v*': 'skills-v2.0.0\n',
      'tag -l blueprints-v*': 'blueprints-v0.18.0\n',
      'tag -l nn-mcp-v*': 'nn-mcp-v0.9.0\n',
      'tag -l nn-console-v*': 'nn-console-v0.2.0\n',

      'rev-parse skills-v2.0.0^{commit}': '6ad8eb8000000000000000000000000000000000\n',
      'log -1 --format=%cI skills-v2.0.0': '2026-09-16T08:41:12+00:00\n',
      'rev-list --count skills-v2.0.0..HEAD -- skills/': '9\n',
      'diff --name-only skills-v2.0.0..HEAD -- skills/': '',
      'rev-parse blueprints-v0.18.0^{commit}': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n',
      'log -1 --format=%cI blueprints-v0.18.0': '2026-09-10T00:00:00+00:00\n',
      'rev-list --count blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/': '3\n',
      'diff --name-only blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/': '',
      'rev-parse nn-mcp-v0.9.0^{commit}': 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n',
      'log -1 --format=%cI nn-mcp-v0.9.0': '2026-09-01T00:00:00+00:00\n',
      'rev-list --count nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '0\n',
      'diff --name-only nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '',
      'rev-parse nn-console-v0.2.0^{commit}': 'cccccccccccccccccccccccccccccccccccccccc\n',
      'log -1 --format=%cI nn-console-v0.2.0': '2026-08-01T00:00:00+00:00\n',
      [`rev-list --count nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '0\n',
      [`diff --name-only nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '',
    })
    const first = mod.computeFreshness({ runGit, head: HEAD })
    const second = mod.computeFreshness({ runGit, head: HEAD })
    assert.deepStrictEqual(
      Object.keys(first),
      Object.keys(second),
      'subsystem key order must be stable across runs',
    )
    assert.deepStrictEqual(
      Object.keys(first),
      ['skills', 'blueprints', 'templates', 'nn-mcp', 'nn-console'],
      'subsystem key order must match the declared SUBSYSTEM_PATHS table order',
    )
    console.log('✔ (e) output key order stable across runs')
  }

  // (f) Baseline resolved from newest tag in local git (sorted by semver).
  {
    const mod = freshFreshnessModule()
    const runGit = fakeRunGit({
      // Unsorted tag list with multiple versions
      'tag -l skills-v*': 'skills-v1.0.0\nskills-v2.10.0\nskills-v2.9.0\nskills-v2.0.0\n',
      'tag -l blueprints-v*': 'blueprints-v0.18.0\nblueprints-v0.19.2\n',
      'tag -l nn-mcp-v*': 'nn-mcp-v0.12.0\nnn-mcp-v0.9.0\n',
      'tag -l nn-console-v*': 'nn-console-v0.6.0\nnn-console-v0.2.0\n',

      'rev-parse skills-v2.10.0^{commit}': '6ad8eb8000000000000000000000000000000000\n',
      'log -1 --format=%cI skills-v2.10.0': '2026-09-16T08:41:12+00:00\n',
      'rev-list --count skills-v2.10.0..HEAD -- skills/': '2\n',
      'diff --name-only skills-v2.10.0..HEAD -- skills/': '',

      'rev-parse blueprints-v0.19.2^{commit}': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n',
      'log -1 --format=%cI blueprints-v0.19.2': '2026-09-10T00:00:00+00:00\n',
      'rev-list --count blueprints-v0.19.2..HEAD -- iNNfo/specs/bluepriNNts/': '0\n',
      'diff --name-only blueprints-v0.19.2..HEAD -- iNNfo/specs/bluepriNNts/': '',

      'rev-parse nn-mcp-v0.12.0^{commit}': 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n',
      'log -1 --format=%cI nn-mcp-v0.12.0': '2026-09-01T00:00:00+00:00\n',
      'rev-list --count nn-mcp-v0.12.0..HEAD -- iNNfo/packages/nn-mcp/': '0\n',
      'diff --name-only nn-mcp-v0.12.0..HEAD -- iNNfo/packages/nn-mcp/': '',

      'rev-parse nn-console-v0.6.0^{commit}': 'cccccccccccccccccccccccccccccccccccccccc\n',
      'log -1 --format=%cI nn-console-v0.6.0': '2026-08-01T00:00:00+00:00\n',
      [`rev-list --count nn-console-v0.6.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '0\n',
      [`diff --name-only nn-console-v0.6.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '',
    })
    const subsystems = mod.computeFreshness({ runGit, head: HEAD })
    assert.strictEqual(
      subsystems.skills.pinnedTag,
      'skills-v2.10.0',
      'baseline must be the newest semver tag',
    )
    assert.strictEqual(
      subsystems.skills.commitsSincePin,
      2,
      'drift must be measured from the newest tag',
    )
    assert.strictEqual(
      subsystems.blueprints.pinnedTag,
      'blueprints-v0.19.2',
      'blueprints baseline must be the newest tag',
    )
    console.log('✔ (f) baseline resolved from newest local git tag sorted by semver')
  }

  // Every subsystem entry is self-describing: subsystem name, pinnedTag,
  // pinnedTagDate, commitsSincePin, filesTouched (spec requirement 3).
  {
    const mod = freshFreshnessModule()
    const runGit = fakeRunGit({
      'tag -l skills-v*': 'skills-v2.0.0\n',
      'tag -l blueprints-v*': 'blueprints-v0.18.0\n',
      'tag -l nn-mcp-v*': 'nn-mcp-v0.9.0\n',
      'tag -l nn-console-v*': 'nn-console-v0.2.0\n',

      'rev-parse skills-v2.0.0^{commit}': '6ad8eb8000000000000000000000000000000000\n',
      'log -1 --format=%cI skills-v2.0.0': '2026-09-16T08:41:12+00:00\n',
      'rev-list --count skills-v2.0.0..HEAD -- skills/': '9\n',
      'diff --name-only skills-v2.0.0..HEAD -- skills/':
        'skills/nn-preflight/scripts/preflight-check.js\n',

      'rev-parse blueprints-v0.18.0^{commit}': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n',
      'log -1 --format=%cI blueprints-v0.18.0': '2026-09-10T00:00:00+00:00\n',
      'rev-list --count blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/': '0\n',
      'diff --name-only blueprints-v0.18.0..HEAD -- iNNfo/specs/bluepriNNts/': '',

      'rev-parse nn-mcp-v0.9.0^{commit}': 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\n',
      'log -1 --format=%cI nn-mcp-v0.9.0': '2026-09-01T00:00:00+00:00\n',
      'rev-list --count nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '0\n',
      'diff --name-only nn-mcp-v0.9.0..HEAD -- iNNfo/packages/nn-mcp/': '',

      'rev-parse nn-console-v0.2.0^{commit}': 'cccccccccccccccccccccccccccccccccccccccc\n',
      'log -1 --format=%cI nn-console-v0.2.0': '2026-08-01T00:00:00+00:00\n',
      [`rev-list --count nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '0\n',
      [`diff --name-only nn-console-v0.2.0..HEAD -- iNNfo/specs/bluepriNNts/console/ scripts/export-console.mjs scripts/console-views.mjs ${CONSOLE_EXPORT_MODULES.join(' ')}`]:
        '',
    })
    const subsystems = mod.computeFreshness({ runGit, head: HEAD })
    for (const key of [
      'subsystem',
      'pinnedTag',
      'pinnedTagDate',
      'commitsSincePin',
      'filesTouched',
    ]) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(subsystems.skills, key),
        `resolved subsystem entry must carry ${key}`,
      )
    }
    assert.strictEqual(subsystems.skills.subsystem, 'skills', 'entry must name its own subsystem')
    console.log('✔ resolved subsystem entries are self-describing')
  }

  console.log('All freshness unit tests passed successfully!')
}

main()
