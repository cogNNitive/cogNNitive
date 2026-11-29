'use strict'

/**
 * Installs a blueprint package delivered as one file.
 *
 * The archive is read into memory, its manifest is validated and every declared byte is
 * verified against the hash the manifest carries, all before anything is written to the
 * blueprints directory. A package that fails verification installs nothing: the staging tree
 * is discarded, so a tampered archive cannot half-land.
 *
 * Verification is nn-core's verifyPackageContents, reused rather than reimplemented: one
 * definition of "the bytes match the manifest" for the installer and the builder alike.
 */

const {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} = require('node:fs')
const { dirname, join } = require('node:path')
const { readZip } = require('./zip-read.js')
const { digestTree, recordProvenance } = require('./blueprint-provenance.js')
const {
  validatePackageManifest,
  verifyPackageContents,
} = require('./package-verifier.generated.cjs')

const describeProblems = (problems) =>
  problems
    .slice(0, 5)
    .map((p) => p.path + ' (' + p.reason + ')')
    .join(', ')

/**
 * @param {{ file: string, blueprintsDir: string }} options
 */
async function installBlueprintFromFile({ file, blueprintsDir }) {
  let entries
  try {
    entries = readZip(readFileSync(file))
  } catch (err) {
    return { ok: false, code: 'NOT_A_PACKAGE', detail: err.message }
  }

  const manifestEntry = entries.find((e) => e.path === 'blueprint.json')
  if (!manifestEntry) {
    return { ok: false, code: 'NO_MANIFEST', detail: 'the archive carries no blueprint.json' }
  }

  let parsed
  try {
    parsed = JSON.parse(manifestEntry.data.toString('utf-8'))
  } catch (err) {
    return { ok: false, code: 'INVALID_MANIFEST', detail: 'blueprint.json: ' + err.message }
  }

  const validated = validatePackageManifest(parsed)
  if (!validated.ok) {
    return { ok: false, code: 'INVALID_MANIFEST', detail: validated.errors.join('; ') }
  }
  const manifest = validated.manifest

  mkdirSync(blueprintsDir, { recursive: true })
  // Staging lives beside the destination: a rename across devices would fail, and a partial
  // copy is exactly what verification exists to prevent.
  const staging = mkdtempSync(join(blueprintsDir, '.staging-'))
  try {
    for (const entry of entries) {
      const dest = join(staging, entry.path)
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, entry.data)
    }

    const verified = await verifyPackageContents(staging, manifest)
    if (!verified.ok) {
      return {
        ok: false,
        code: 'CONTENT_MISMATCH',
        detail: describeProblems(verified.problems),
      }
    }

    const target = join(blueprintsDir, manifest.name)
    const backup = target + '.bak-' + Date.now()
    const replacing = existsSync(target)
    if (replacing) renameSync(target, backup)
    try {
      renameSync(staging, target)
    } catch (err) {
      if (replacing) renameSync(backup, target)
      throw err
    }
    if (replacing) rmSync(backup, { recursive: true, force: true })

    recordProvenance(blueprintsDir, manifest.name, {
      version: manifest.version,
      tag: null,
      commit: null,
      distribution_url: null,
      digests: digestTree(target),
      source: 'file',
    })

    return {
      ok: true,
      name: manifest.name,
      version: manifest.version,
      files: verified.files,
      path: target,
    }
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

module.exports = { installBlueprintFromFile }
