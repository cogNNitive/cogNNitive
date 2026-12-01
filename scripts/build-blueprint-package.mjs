#!/usr/bin/env node
/**
 * `node scripts/build-blueprint-package.mjs <source-dir> <out-dir>`
 *
 * Builds one independent blueprint package from a blueprint folder and writes the archive the
 * installer reads. It exists because the three steps this needs each have a way to be got wrong
 * silently, and all three were got wrong when the first package was built by hand:
 *
 *   - the entry names. A zip written by a Windows archiver uses `\`, and the installer refuses
 *     it (`unsafe path in archive`) before writing anything. The archive is written by
 *     `zipPackage`, the module's own writer, whose entry names are the package's POSIX paths.
 *   - the manifest. `contents[]` is not decoration: the installer verifies every listed byte and
 *     installs nothing when one differs. It is produced by `writePackageArtifacts`, the same
 *     function the tests use, so the package and its README cannot describe two different trees.
 *   - the sample. A package with no sample fails its own coverage gate, and a sample copied out
 *     of the source domain publishes the author's private data. So the sample is asked for, and
 *     a package that still has none is refused rather than shipped without proof that its
 *     schema is satisfiable.
 *
 * The source folder is never modified: it is copied to a staging directory first.
 */

import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'
import readline from 'node:readline'

const require = createRequire(import.meta.url)
const {
  archiveNameFor,
  checkSampleCoverage,
  describeCoverageProblem,
  digestOfArchive,
  writePackageArtifacts,
  zipPackage,
} = require('./lib/blueprint-package.js')

/** Directories that are build or test fixtures, never authored package content. */
const NOT_AUTHORED = new Set(['library'])

const usage = () => {
  console.error('usage: node scripts/build-blueprint-package.mjs <source-dir> <out-dir>')
  process.exit(2)
}

const [sourceArg, outArg] = process.argv.slice(2)
if (!sourceArg || !outArg) usage()

const sourceDir = resolve(sourceArg)
if (!existsSync(join(sourceDir, 'spec_NN.md'))) {
  console.error(`build-blueprint-package: ${sourceDir} holds no spec_NN.md`)
  process.exit(1)
}
if (!existsSync(join(sourceDir, 'blueprint.json'))) {
  console.error(`build-blueprint-package: ${sourceDir} holds no blueprint.json`)
  process.exit(1)
}

/** The sample documents the package ships, as `{ path, text }`. */
const sampleDocs = (dir) => {
  const samplesDir = join(dir, 'samples')
  if (!existsSync(samplesDir)) return []
  return readdirSync(samplesDir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => ({
      path: `samples/${name}`,
      text: readFileSync(join(samplesDir, name), 'utf-8'),
    }))
}

/** Asks the one question a package cannot answer for itself. An empty answer aborts. */
const ask = (question) => {
  if (!process.stdin.isTTY) return Promise.resolve('')
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((done) =>
    rl.question(question, (answer) => {
      rl.close()
      done(answer.trim())
    }),
  )
}

try {
  const manifest = JSON.parse(readFileSync(join(sourceDir, 'blueprint.json'), 'utf-8'))
  const name = String(manifest.name ?? '').trim()
  const version = String(manifest.version ?? '').trim()
  if (!name || !version) {
    console.error('build-blueprint-package: blueprint.json needs a name and a version')
    process.exit(1)
  }

  const staging = mkdtempSync(join(tmpdir(), `bp-package-${name}-`))
  try {
    cpSync(sourceDir, staging, {
      recursive: true,
      filter: (from) => {
        const rel = from.slice(sourceDir.length + 1)
        return !rel || !NOT_AUTHORED.has(rel.split(sep)[0])
      },
    })

    // The sample: asked for when absent, and refused when the coverage gate cannot pass.
    let samples = sampleDocs(staging)
    if (samples.length === 0) {
      const samplesDir = join(staging, 'samples')
      const answer = await ask(
        'This package ships no sample, and coverage needs one.\n' +
          `Write a sample series under ${samplesDir} (invented content, never a copy of a real\n` +
          'project), then type "ready" here. Anything else aborts: ',
      )
      if (answer.toLowerCase() !== 'ready') {
        console.error(
          'build-blueprint-package: refused - a package needs a sample that is not derived from\n' +
            '  the source domain. Write one under samples/ and run this again.',
        )
        process.exit(1)
      }
      samples = sampleDocs(staging)
    }

    const specText = readFileSync(join(staging, 'spec_NN.md'), 'utf-8')
    const coverage = checkSampleCoverage(specText, samples)
    if (!coverage.ok) {
      console.error('build-blueprint-package: refused - the sample does not cover the schema:')
      for (const problem of coverage.problems.slice(0, 20)) {
        console.error(`  - ${describeCoverageProblem(problem)}`)
      }
      process.exit(1)
    }

    const { manifest: written, readme } = await writePackageArtifacts(staging, {
      exclude: ['library'],
    })
    console.log(
      `manifest: ${written.contents.length} file(s) in contents[], README ${readme.length} bytes`,
    )

    const zipPath = join(resolve(outArg), archiveNameFor(name, version))
    const packed = await zipPackage(staging, zipPath)
    const digest = await digestOfArchive(zipPath)
    console.log(`${basename(zipPath)}: ${packed.files} entries, sha256:${digest}`)
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
} catch (error) {
  console.error(`build-blueprint-package: ${error.message}`)
  process.exit(1)
}
