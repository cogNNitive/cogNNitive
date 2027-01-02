#!/usr/bin/env node

/**
 * scripts/generate/generate-canonical-registry.mjs
 *
 * Regenerates the embedded `*_SPEC_CONTENT` string constants in
 * `iNNfo/packages/nn-core/src/schema/canonical-registry.ts` from their
 * on-disk spec files, so the offline fallback mirrors the canonical specs
 * byte-for-byte.
 *
 * Each entry's `version` follows its spec, and its `aliases` are reduced to its own name (a
 * bluepriNNt) or spec file stem (a meta-spec) plus its current URL. Entry names are preserved.
 *
 * Usage:
 *   node scripts/generate/generate-canonical-registry.mjs [--check]
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { artifactStaleLine } from '../lib/artifact-staleness.js'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..')
const REGISTRY = path.join(
  REPO_ROOT,
  'iNNfo',
  'packages',
  'nn-core',
  'src',
  'schema',
  'canonical-registry.ts',
)

const SPEC_ROOT = path.join(REPO_ROOT, 'iNNfo', 'specs')
const SPEC_BASE_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/'

/** const name -> on-disk spec path (relative to iNNfo/specs). */
const MAP = {
  DEFINNITION_SPEC_CONTENT: 'defiNNition_V_0-1-0_NN.md',
  INNFO_V_0_5_0_SPEC_CONTENT: 'iNNfo_V_0-5-0_NN.md',
  INNFO_V_0_6_0_SPEC_CONTENT: 'iNNfo_V_0-6-0_NN.md',
  INNFO_V_0_7_0_SPEC_CONTENT: 'iNNfo_V_0-7-0_NN.md',
  INNFO_V_0_8_0_SPEC_CONTENT: 'iNNfo_V_0-8-0_NN.md',
  INNFO_V_0_9_0_SPEC_CONTENT: 'iNNfo_V_0-9-0_NN.md',
  INNFO_V_0_10_0_SPEC_CONTENT: 'iNNfo_V_0-10-0_NN.md',
  INNFO_V_0_11_0_SPEC_CONTENT: 'iNNfo_V_0-11-0_NN.md',
  INNFO_V_0_12_0_SPEC_CONTENT: 'iNNfo_V_0-12-0_NN.md',
  DOMAINN_SPEC_CONTENT: 'bluepriNNts/domaiNN/spec_NN.md',
  BLANK_SPEC_CONTENT: 'bluepriNNts/blank/spec_NN.md',
  PROCEDURES_SPEC_CONTENT: 'bluepriNNts/procedures/spec_NN.md',
  RUNS_SPEC_CONTENT: 'bluepriNNts/runs/spec_NN.md',
  USERS_SPEC_CONTENT: 'bluepriNNts/users/spec_NN.md',
  SOURCES_SPEC_CONTENT: 'bluepriNNts/sources/spec_NN.md',
  ARTIFACTS_SPEC_CONTENT: 'bluepriNNts/artifacts/spec_NN.md',
  SIDECAR_SPEC_CONTENT: 'bluepriNNts/sidecar/spec_NN.md',
  CHANGES_SPEC_CONTENT: 'bluepriNNts/changes/spec_NN.md',
}

/**
 * Finds the end index (exclusive) of a JS string/template literal starting at
 * `start` (which must point at the opening quote/backtick).
 */
function literalEnd(src, start) {
  const quote = src[start]
  let i = start + 1
  while (i < src.length) {
    const ch = src[i]
    if (ch === '\\') {
      i += 2
      continue
    }
    if (ch === quote) return i + 1
    i += 1
  }
  throw new Error(`Unterminated literal starting at ${start}`)
}

function escapeString(content) {
  return JSON.stringify(content)
}

function main() {
  const check = process.argv.includes('--check')
  const src = fs.readFileSync(REGISTRY, 'utf-8')
  let updated = src
  const changed = []

  for (const [name, rel] of Object.entries(MAP)) {
    const diskPath = path.join(SPEC_ROOT, rel)
    if (!fs.existsSync(diskPath)) {
      console.error(`generate-canonical-registry: missing spec ${diskPath}`)
      process.exit(2)
    }
    const content = fs.readFileSync(diskPath, 'utf-8').replace(/\r\n/g, '\n')

    const marker = `const ${name} = `
    const at = updated.indexOf(marker)
    if (at === -1) {
      console.error(`generate-canonical-registry: const ${name} not found`)
      process.exit(2)
    }
    const litStart = at + marker.length
    const litEnd = literalEnd(updated, litStart)
    const replacement = escapeString(content)
    if (updated.slice(litStart, litEnd) !== replacement) {
      changed.push(name)
      updated = updated.slice(0, litStart) + replacement + updated.slice(litEnd)
    }

    const usedAt = updated.indexOf(`specContent: ${name},`)
    if (usedAt !== -1) {
      const aliasesAt = updated.lastIndexOf('aliases: [', usedAt)
      const nameAt = updated.lastIndexOf("name: '", aliasesAt) + "name: '".length
      const own = rel.startsWith('bluepriNNts/')
        ? updated.slice(nameAt, updated.indexOf("'", nameAt))
        : rel.replace(/\.md$/, '')
      const aliases = `aliases: [\n      '${own}',\n      '${SPEC_BASE_URL}${rel}',\n    ]`
      const aliasesEnd = updated.indexOf(']', aliasesAt) + 1
      if (updated.slice(aliasesAt, aliasesEnd) !== aliases) {
        changed.push(`${name} (aliases)`)
        updated = updated.slice(0, aliasesAt) + aliases + updated.slice(aliasesEnd)
      }
    }

    // The entry's `version` is the embedded blueprint's own `blueprint_version` (level-2 specs only).
    const frontmatter = /^---\n([\s\S]*?)\n---/.exec(content)?.[1] ?? ''
    const declared = /^blueprint_version:\s*"?([^"\r\n]+)"?/m.exec(frontmatter)?.[1]
    const entryAt = declared ? updated.indexOf(`specContent: ${name},`) : -1
    if (entryAt !== -1) {
      const versionAt = updated.lastIndexOf("version: '", entryAt)
      const valueAt = versionAt + "version: '".length
      const valueEnd = updated.indexOf("'", valueAt)
      if (versionAt !== -1 && updated.slice(valueAt, valueEnd) !== declared) {
        changed.push(`${name} (version)`)
        updated = updated.slice(0, valueAt) + declared + updated.slice(valueEnd)
      }
    }
  }

  if (updated === src) {
    console.log(
      `generate-canonical-registry: OK — all mirrors up to date (${Object.keys(MAP).length} specs).`,
    )
    return
  }

  if (check) {
    console.error(
      `generate-canonical-registry: DRIFT — ${changed.join(', ')}. Re-run without --check.`,
    )
    console.error(artifactStaleLine(path.relative(REPO_ROOT, REGISTRY).split(path.sep).join('/')))
    process.exit(1)
  }

  fs.writeFileSync(REGISTRY, updated, 'utf-8')
  console.log(
    `generate-canonical-registry: updated ${changed.length} mirror(s): ${changed.join(', ')}`,
  )
}

main()
