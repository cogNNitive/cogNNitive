import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// One table-driven guard for retired names an agent could plausibly write again.
// Each row says which files to scan, what is forbidden and what is exempt.
// Positive assertions (absent paths, the notice page) are plain `it`s below the table.

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..')
const SELF = 'test/no-retired-references.test.mjs'

const prefixAllow = (entries) => (rel) =>
  entries.some((entry) => (entry.endsWith('/') ? rel.startsWith(entry) : rel === entry))

// --- retired workspace blueprint ---------------------------------------------
// The `workspace` Level-2 bluepriNNt was retired in favour of `domaiNN`: the
// repository ships only the core bluepriNNts, and a domaiNN's root document is
// `domaiNN_NN.md`. Its directory, its spec and any pointer at its distribution URL
// may not come back. Published historical specs (`*_V_x-y-z_NN.md`) and the
// permanent record under openspec/ keep their bytes.
const WORKSPACE_BLUEPRINT_RETIRED = /bluepriNNts\/workspace(_spec_NN\.md|[\/"'])/

// --- preview-URL review path (S6) -------------------------------------------
// Changes are reviewed in the static domain console (a file), never in a hosted
// app or a live-preview URL.
const PREVIEW_FILES = [
  'iNNfo/packages/nn-core/src/changeset/engine/console-regeneration.ts',
  'iNNfo/packages/nn-core/src/changeset/engine/propose-changeset.ts',
  'iNNfo/packages/nn-mcp/src/tools/init-domain.ts',
  'iNNfo/packages/nn-mcp/README.md',
  'scripts/export-console.mjs',
  'scripts/console-export-assets.mjs',
  'scripts/console-export-embeds.mjs',
  'scripts/console-export-files.mjs',
  'scripts/console-export-open.mjs',
  'scripts/console-export-output.mjs',
  'scripts/console-export-page.mjs',
  'scripts/console-export-rebase.mjs',
  'scripts/console-export-runs.mjs',
  'scripts/console-export-scaffold.mjs',
  'scripts/console-export-scan.mjs',
  'scripts/console-export-status.mjs',
  'scripts/console-export-versions.mjs',
  'scripts/console-export-write.mjs',
  'skills/nn-innfo/SKILL.md',
]

// --- retired distribution prefix (nn-prefix-rename cleanup, D12) -------------
// Live distribution file/name stems retired by the `innfo-*` -> `nn-*` cutover.
// Frozen history, the trees the maintainer deferred by scope, and the permanent
// migration/reader code that necessarily names the old strings are allowlisted.
const DISTRIBUTION_RETIRED_RE = /innfo-(core|mcp)\b/
const DISTRIBUTION_RETIRED_PATTERNS = [
  DISTRIBUTION_RETIRED_RE, // the package and distribution names
  /innfo-console\.bundle\.js/, // retired console bundle file name
  /innfo-ui\.css/, // retired console stylesheet
  /@cognnitive\/innfo-/, // retired package scope
  /scripts\/innfo-mcp\./, // retired wrapper scripts
  /innfo-mcp_/, // retired MCP tool prefix
  /innfo-(mcp|console)-v/, // legacy release tag families
  /@innfo-console-v/, // legacy console shell pin
  /innfo\/cdn\/innfo-/, // legacy published CDN files
]
const DISTRIBUTION_ALLOWLIST = [
  'openspec/', // backlog, decisions and plans are the permanent record
  'docs/documentation/content/vocabulary.md', // retired-identifiers table names every old string by design
  'docs/documentation/master.md', // generated concatenation of the DocSite: it inherits the allowlisted vocabulary page verbatim
  '.agents/skills/nn-dev-issue-tracking/references/imported-issues.md', // historical issue titles quoted verbatim
  'test/simulation/', // executable simulation of the shipped contract, never distributed
  'test/_samples_nn/', // sample workspace deferred by scope
  'test/fixtures/', // stamped console exports and simulacro fixtures
  'iNNfo/packages/nn-core/tests/fixtures/', // frozen simulacro and scaffold fixtures
  'iNNfo/specs/', // published blueprints, catalog and the vocabulary dictionary
  'iNNfo/packages/nn-mcp/test/', // test temp-dir prefixes and describe labels
  'scripts/lib/mcp-config-adapter.test.js', // D10 tests
  'scripts/manifest/lib/manifest-rules.js', // legacy-entry rejection (D12)
  'scripts/manifest/lib/entry-version.js', // reader alias for a legacy section id
  'scripts/manifest/lib/entry-version.test.js',
  'scripts/manifest/validate-manifest.test.js',
  'scripts/release/release-keys.js', // legacy CDN glob preserved as read-only history
  'scripts/lib/publish-web-tree.test.js', // asserts legacy CDN files survive a Pages push
  'scripts/lib/docs-facts.test.mjs', // fixtures that use the retired name as arbitrary content
  SELF,
]

/**
 * name      row label
 * patterns  forbidden RegExps
 * files     'tracked' (every git ls-files entry) or an explicit list (must exist)
 * allow     (rel) => true when the file is exempt from this row
 * lines     report file:line for every offending line (default: once per file)
 * plant     a string the row must flag (proves the scanner can go red)
 */
const GUARDS = [
  {
    name: 'preview-URL review path',
    patterns: [
      /PREVIEW_APP_URL|preview_app_url|INNFO_PREVIEW|live[- ]preview|hosted app|cognnitive[.]com[/]innfo[/]app/i,
    ],
    files: PREVIEW_FILES,
    allow: () => false,
    plant: 'open the Hosted App to review',
  },
  {
    // PR 3 of the nn-prefix-rename cutover renamed the MCP server to `nn-mcp`.
    // Blueprint procedures name it in `tool:: [[innfo-mcp]]` and
    // `## NN Tools: innfo-mcp`; those references are write-once, so the rename
    // ships through a blueprint version bump, never an in-place edit. The deferred
    // sample workspace is the remaining entry.
    name: 'retired MCP name in blueprint procedures',
    patterns: [/tool::\s*\[\[innfo-mcp\b/, /##\s*NN Tools:\s*innfo-mcp\b/],
    files: 'tracked',
    allow: prefixAllow([
      'openspec/', // backlog, decisions and plans are the permanent record
      'test/_samples_nn/', // deferred sample workspace
      SELF,
    ]),
    lines: true,
    plant: 'tool:: [[innfo-mcp]]',
  },
  {
    // Cleanup commit (D12): no live file may reintroduce a retired distribution stem.
    name: 'retired distribution prefix',
    patterns: DISTRIBUTION_RETIRED_PATTERNS,
    files: 'tracked',
    allow: prefixAllow(DISTRIBUTION_ALLOWLIST),
    lines: true,
    plant: 'see iNNfo/packages/innfo-mcp/package.json',
  },
  {
    // The `workspace` bluepriNNt is retired in favour of `domaiNN`; nothing may point at
    // its directory or at its distribution URL again.
    name: 'retired workspace blueprint',
    patterns: [WORKSPACE_BLUEPRINT_RETIRED],
    files: 'tracked',
    allow: prefixAllow([
      'openspec/', // backlog, decisions and plans are the permanent record
      '.agents/skills/nn-dev-issue-tracking/references/imported-issues.md', // historical issue titles quoted verbatim
      SELF, // this guard names the path it forbids
    ]),
    lines: true,
    plant:
      'url: https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/workspace_spec_NN.md',
  },
]

function trackedFiles() {
  const out = execFileSync('git', ['ls-files', '-z'], { cwd: repoRoot, maxBuffer: 1 << 28 })
  return out.toString('utf8').split(String.fromCharCode(0)).filter(Boolean)
}

/**
 * The bytes a checkout of this commit holds, whatever the local EOL settings are.
 *
 * Reading the working tree made this guard pass on Windows and fail on CI: an `autocrlf`
 * checkout writes CRLF, so a pattern anchored at `^` no longer matched a line that CI sees
 * as `\n`-terminated, and the same commit reported two different answers. The index blob is
 * the file as every runner receives it.
 */
function readText(rel) {
  const abs = join(repoRoot, rel)
  if (!existsSync(abs)) return null
  let buf
  const blob = indexBlobs().get(rel)
  if (blob !== undefined) {
    buf = blob
  } else {
    try {
      buf = execFileSync('git', ['show', `:${rel}`], { cwd: repoRoot, maxBuffer: 1 << 28 })
    } catch {
      buf = readFileSync(abs) // an untracked path has no index blob; read what is on disk
    }
  }
  return buf.includes(0) ? null : buf.toString('utf8')
}

/**
 * Every index blob in one `git cat-file --batch` pass, keyed by path.
 *
 * Reading them one `git show` at a time spawned ~2,289 processes and made this suite take
 * eighteen minutes; the whole index arrives in under a second. The batch protocol answers
 * `:path` in order, either with `<oid> <type> <size>` plus that many bytes and a newline,
 * or with `<input> missing` when the path has no blob.
 */
let blobCache = null
function indexBlobs() {
  if (blobCache) return blobCache
  const rels = trackedFiles()
  const out = execFileSync('git', ['cat-file', '--batch'], {
    cwd: repoRoot,
    input: rels.map((rel) => `:${rel}`).join('\n') + '\n',
    maxBuffer: 1 << 30,
  })
  const blobs = new Map()
  let at = 0
  for (const rel of rels) {
    const eol = out.indexOf(0x0a, at)
    if (eol === -1) break
    const header = out.toString('utf8', at, eol)
    at = eol + 1
    const match = /^\S+ blob (\d+)$/.exec(header)
    if (!match) continue // `:path missing`, a submodule or a non-blob: fall back per path
    const size = Number(match[1])
    blobs.set(rel, out.subarray(at, at + size))
    at += size + 1 // the blob bytes are followed by the protocol's newline
  }
  blobCache = blobs
  return blobs
}

/** Returns the locations (file or file:line) where `text` matches a row's patterns. */
export function scan(guard, rel, text) {
  if (guard.lines) {
    return text
      .split(/\r?\n/)
      .flatMap((line, i) => (guard.patterns.some((re) => re.test(line)) ? [`${rel}:${i + 1}`] : []))
  }
  const hit = guard.patterns.find((re) => re.test(text))
  return hit ? [`${rel} -> ${hit}`] : []
}

describe('retired names appear nowhere outside their allowlists', () => {
  for (const guard of GUARDS) {
    describe(guard.name, () => {
      it('the scanner can go red: it flags a planted reference', () => {
        assert.equal(scan(guard, 'planted', guard.plant).length > 0, true)
      })

      it('no file outside the allowlist names it', () => {
        const explicit = guard.files !== 'tracked'
        const hits = []
        for (const rel of explicit ? guard.files : trackedFiles()) {
          if (guard.allow(rel)) continue
          const text = readText(rel)
          if (text === null) {
            assert.ok(!explicit, `${rel} must exist`)
            continue
          }
          hits.push(...scan(guard, rel, text))
        }
        assert.deepEqual(hits, [])
      })
    })
  }
})

/**
 * PR 1 of the nn-prefix-rename cutover moved the two package directories and renamed
 * the generated core mirror. `git ls-files` is read directly, so the row goes red the
 * moment one of those paths comes back.
 *
 * Deliberately narrow: the CDN bundle file name and the wrapper scripts still
 * carry an `innfo-*` name on purpose until PR 3 retires them, so this row
 * matches the package directories and the generated mirror, not every
 * `innfo-*` path.
 */
const RETIRED_PATH_STEMS = [
  /(^|\/)iNNfo\/packages\/innfo-(core|mcp)(\/|$)/, // the package directories
  /(^|\/)innfo-core\.generated\.cjs$/, // the generated core mirror
  /(^|\/)scripts\/innfo-mcp\.(sh|ps1|cmd)$/, // pre-cutover wrapper scripts (PR 3)
  /(^|\/)iNNfo\/packages\/nn-mcp\/bin\/innfo-mcp\.bundle\.js$/, // pre-cutover MCP bundle (PR 3)
]

/** @param {string[]} rels @returns {string[]} the paths that still use a retired stem. */
export function retiredPathHits(rels) {
  return rels.filter((rel) => RETIRED_PATH_STEMS.some((re) => re.test(rel)))
}

describe('the renamed package and generated paths stay retired', () => {
  it('the scanner can go red: it flags a planted path', () => {
    for (const planted of [
      'iNNfo/packages/innfo-core/src/index.ts',
      'iNNfo/packages/innfo-mcp/package.json',
      'skills/nn-sources/scripts/lib/innfo-core.generated.cjs',
      'scripts/innfo-mcp.sh',
      'iNNfo/packages/nn-mcp/bin/innfo-mcp.bundle.js',
    ]) {
      assert.deepEqual(retiredPathHits([planted]), [planted], `${planted} must be flagged`)
    }
  })

  it('no tracked path uses them', () => {
    assert.deepEqual(retiredPathHits(trackedFiles()), [])
  })

  it('the MCP-name guard flags live procedures and exempts the deferred samples', () => {
    const guard = GUARDS.find((g) => g.name === 'retired MCP name in blueprint procedures')
    assert.ok(guard, 'the MCP-name guard row must exist')
    assert.deepEqual(
      scan(
        guard,
        'iNNfo/specs/bluepriNNts/visual-catalog/procedures/x_NN.md',
        'tool:: [[innfo-mcp]]',
      ),
      ['iNNfo/specs/bluepriNNts/visual-catalog/procedures/x_NN.md:1'],
    )
    assert.deepEqual(
      scan(
        guard,
        'iNNfo/specs/bluepriNNts/procedures/procedures/x_NN.md',
        '## NN Tools: innfo-mcp Server',
      ),
      ['iNNfo/specs/bluepriNNts/procedures/procedures/x_NN.md:1'],
    )
    assert.equal(guard.allow('test/_samples_nn/procedures/x_NN.md'), true)
    assert.equal(guard.allow('iNNfo/specs/bluepriNNts/procedures/procedures/x_NN.md'), false)
    assert.equal(
      guard.allow(
        'iNNfo/specs/bluepriNNts/sources/procedures/import_and_transcribe_audio_procedures_NN.md',
      ),
      false,
      'a live procedure is judged, never exempted',
    )
  })
})

describe('the retired-app notice page', () => {
  it('every internal link of the notice page resolves to a docs file', () => {
    const html = readFileSync(join(repoRoot, 'docs/innfo/app/index.html'), 'utf8')
    const hrefs = [...html.matchAll(/href="(\/[^"#]*)(#\/([^"]+))?"/g)]
    assert.ok(hrefs.length > 0)
    for (const [, path, , route] of hrefs) {
      if (route) {
        const page = join(repoRoot, 'docs', path, `${route}.md`)
        assert.ok(existsSync(page), `${path}#/${route} has no ${page}`)
      } else if (path.endsWith('/')) {
        assert.ok(
          existsSync(join(repoRoot, 'docs', path, 'index.html')) ||
            existsSync(join(repoRoot, 'docs', path, 'index.md')),
          `${path} missing`,
        )
      } else {
        assert.ok(existsSync(join(repoRoot, 'docs', path)), `${path} missing`)
      }
    }
  })
})

describe('the retired workspace blueprint is gone', () => {
  it('ships no workspace spec, alias or manifest', () => {
    for (const rel of [
      'iNNfo/specs/bluepriNNts/workspace',
      'iNNfo/specs/bluepriNNts/workspace_spec_NN.md',
      'iNNfo/specs/workspace_V_0-2-2_NN.md',
    ]) {
      assert.equal(
        existsSync(join(repoRoot, rel)),
        false,
        `${rel} must be deleted: domaiNN is the container bluepriNNt`,
      )
    }
  })

  it('the guard flags a pointer at the retired distribution URL', () => {
    const guard = GUARDS.find((g) => g.name === 'retired workspace blueprint')
    assert.ok(guard, 'the workspace-blueprint guard row must exist')
    assert.deepEqual(scan(guard, 'x.md', guard.plant), ['x.md:1'])
    assert.equal(guard.allow('openspec/decisions/x.md'), true)
    assert.equal(guard.allow('docs/documentation/content/reference/blueprints.md'), false)
  })
})
