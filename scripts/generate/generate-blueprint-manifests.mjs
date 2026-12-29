#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..', '..')
const DEFAULT_SPECS_ROOT = path.join(REPO_ROOT, 'iNNfo', 'specs')
const BLUEPRINTS_PATH = path.join('bluepriNNts')

function parseArgs(argv) {
  let specsRoot = DEFAULT_SPECS_ROOT
  let check = false
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--check') check = true
    else if (argv[i] === '--root' && argv[i + 1]) specsRoot = path.resolve(argv[++i])
    else throw new Error(`unknown or incomplete argument: ${argv[i]}`)
  }
  return { specsRoot, check }
}

function frontmatterValue(text, key, filePath) {
  const block = /^---\s*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]
  if (!block) throw new Error(`${filePath}: missing YAML frontmatter`)
  const entries = [...block.matchAll(new RegExp(`^${key}:\\s*(.*?)\\s*$`, 'gm'))]
  if (entries.length !== 1) throw new Error(`${filePath}: expected one ${key} field in frontmatter`)
  const raw = entries[0][1]
  const value = /^"([^"]*)"$/.exec(raw)?.[1] ?? /^'([^']*)'$/.exec(raw)?.[1] ?? raw
  if (!value || value.startsWith('#'))
    throw new Error(`${filePath}: ${key} must be a non-empty scalar`)
  return value
}

function expectedManifest(specsRoot, name) {
  const specPath = path.join(specsRoot, BLUEPRINTS_PATH, name, 'spec_NN.md')
  const source = fs.readFileSync(specPath, 'utf8')
  return `${JSON.stringify(
    {
      name,
      version: frontmatterValue(source, 'blueprint_version', specPath),
      format_version: frontmatterValue(source, 'spec_version', specPath),
      distribution_url: `https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/${name}`,
    },
    null,
    2,
  )}\n`
}

function main() {
  const { specsRoot, check } = parseArgs(process.argv.slice(2))
  const blueprintsRoot = path.join(specsRoot, BLUEPRINTS_PATH)
  const names = fs
    .readdirSync(blueprintsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(blueprintsRoot, name, 'spec_NN.md')))
    .sort()
  const stale = []

  for (const name of names) {
    const manifestPath = path.join(blueprintsRoot, name, 'blueprint.json')
    const expected = expectedManifest(specsRoot, name)
    const actual = fs.existsSync(manifestPath) ? fs.readFileSync(manifestPath, 'utf8') : null
    if (actual === expected) continue
    if (check) stale.push(path.relative(specsRoot, manifestPath).split(path.sep).join('/'))
    else {
      fs.writeFileSync(manifestPath, expected)
      stale.push(path.relative(specsRoot, manifestPath).split(path.sep).join('/'))
    }
  }

  if (check && stale.length > 0) {
    console.error(`stale blueprint manifests:\n${stale.map((p) => `  - ${p}`).join('\n')}`)
    process.exitCode = 1
    return
  }
  console.log(
    stale.length === 0
      ? `blueprint manifests: ${names.length} fresh`
      : `blueprint manifests: generated ${stale.length} (${stale.join(', ')})`,
  )
}

try {
  main()
} catch (error) {
  console.error(`blueprint manifests: ${error.message}`)
  process.exitCode = 1
}
