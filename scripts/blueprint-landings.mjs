#!/usr/bin/env node
/**
 * Generate the landing pages and the gallery of a bluepriNNt distribution repository.
 *
 *   node scripts/blueprint-landings.mjs --repo <cogNNitive_blueprints checkout>
 *     [--base https://blueprints.cognnitive.com] [--console <showcase console URL>]
 *
 * Writes `<name>/index.html` for every package directory and `index.html` for the gallery.
 * Run by the cogNNitive_blueprints CI after a package version is added (plan F3/F5).
 */
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'

const require = createRequire(import.meta.url)
const { buildLandings } = require('./lib/blueprint-landing.js')

export const DEFAULT_BASE = 'https://blueprints.cognnitive.com'

const { values } = parseArgs({
  options: {
    repo: { type: 'string' },
    base: { type: 'string', default: DEFAULT_BASE },
    console: { type: 'string' },
  },
})

if (!values.repo) {
  console.error(
    'usage: node scripts/blueprint-landings.mjs --repo <dir> [--base <url>] [--console <url>]',
  )
  process.exit(2)
}

const written = buildLandings(resolve(values.repo), {
  base: values.base,
  consoleUrl: values.console,
})
console.log(`blueprint-landings: wrote ${written.length} page(s): ${written.join(', ')}`)
