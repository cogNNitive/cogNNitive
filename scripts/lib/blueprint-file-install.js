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
const { tmpdir } = require('node:os')
const { basename, dirname, join } = require('node:path')
const { createHash } = require('node:crypto')
const { readZip } = require('./zip-read.js')
const {
  digestTree,
  recordProvenance,
  fetchPublishedVersions,
} = require('./blueprint-provenance.js')
const { fetchString, downloadFile } = require('./github-client.js')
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
 * The maintainer's sentence, verbatim. A package fetched from someone's URL is not ours, and
 * the install must say so before the user relies on it. Not a paraphrase: it is asserted
 * character for character by `blueprint-url-install.test.js`.
 */
const URL_INSTALL_NOTICE =
  'this blueprint is NOT official from Cognitive. Cognitive is not liable for blueprints published by third parties.'

/**
 * @param {{ file: string, blueprintsDir: string, source?: 'file'|'url', download?: string }} options
 */
async function installBlueprintFromFile({ file, blueprintsDir, source = 'file', download }) {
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
      source,
    })

    return {
      ok: true,
      name: manifest.name,
      version: manifest.version,
      files: verified.files,
      path: target,
      source,
      download: download || null,
    }
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** A URL install is only ever `http`/`https`: a file already lives on disk. */
function isInstallableUrl(value) {
  if (typeof value !== 'string' || value === '') return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch (_) {
    return false
  }
}

/** The file name an archive URL points at, when it is safe to reuse; `package.zip` otherwise. */
function archiveNameFor(value) {
  let name
  try {
    name = basename(new URL(value).pathname)
  } catch (_) {
    name = ''
  }
  return /^[A-Za-z0-9._-]+\.zip$/i.test(name) ? name : 'package.zip'
}

/**
 * Picks the entry a package address installs: the last one `versions.json` lists.
 *
 * There is no instruction document to read. The publisher's own machine contract is
 * `versions.json`, the same file `status` already reads, and the entry that names the archive
 * is the only thing this path trusts — plus the `digest` beside it, checked below.
 */
function pickLatestVersion(list) {
  if (!Array.isArray(list) || list.length === 0) return null
  // Already normalised by `fetchPublishedVersions`: an entry here either carries a commit or a
  // `sha256:<hex>` digest plus its `file`. This installer only knows what to do with the latter.
  const usable = list.filter(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof item.version === 'string' &&
      item.version.trim() !== '' &&
      typeof item.file === 'string' &&
      item.file.trim() !== '' &&
      /^sha256:[0-9a-f]{64}$/i.test(String(item.digest || '')),
  )
  return usable.length > 0 ? usable[usable.length - 1] : null
}

/**
 * Installs a package published at a URL, through that address's `versions.json`.
 *
 * The resolution is deliberate and narrow: `<base>/versions.json` names the latest version,
 * `file` and `digest`; the archive is fetched, its sha256 is compared with `digest`, and only
 * then is it handed to `installBlueprintFromFile`, which verifies `contents[]` before the
 * same write with the same "name the file that failed" message. Two checks, no third
 * installer, and a scratch copy outside the repository that is removed on every exit path.
 *
 * A base without `versions.json`, or entries nobody can pin, is not a compliant package
 * address: it is refused before any download. A loose archive is not this path — that is
 * `--blueprint-file`.
 *
 * Verification by commit is deliberately absent: it belongs to the curated catalog, and a
 * third party's URL is "at your own risk", never "verified" (S18).
 *
 * @param {{ url: string, blueprintsDir: string, downloadsDir?: string }} options
 * @returns {Promise<
 *   | { ok: true, name: string, version: string, files: number, path: string, source: 'url', download: string, url: string, published_version: string, archive_url: string }
 *   | { ok: false, code: string, detail: string, download?: string, url?: string }
 * >}
 */
async function installBlueprintFromUrl({ url, blueprintsDir, downloadsDir }) {
  if (!isInstallableUrl(url)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_URL',
      detail: 'install from a URL needs an http(s) address, got: ' + String(url),
    }
  }

  const base = url.replace(/\/+$/, '')

  // One reader for every consumer: `fetchPublishedVersions` is what `status` already trusts,
  // so "what counts as a publishable entry" is decided in one place (commit, or digest).
  const fetched = await fetchPublishedVersions(base, { fetchString })
  if (!fetched.ok) {
    // Two causes, two answers: nothing published at all is a wrong address, while an address
    // that lists versions nobody can pin is a non-compliant package.
    const listsVersions = /no entry carries a verifiable commit or digest/.test(fetched.reason)
    return {
      ok: false,
      code: listsVersions ? 'NOT_COMPLIANT' : 'NO_VERSIONS',
      detail: listsVersions
        ? `${base}/versions.json: entries carry no sha256 digest and no commit; a loose ` +
          'archive is installed with --blueprint-file, not from a URL'
        : `${base}/versions.json: a package address must publish it, and it must be readable ` +
          `(${fetched.reason})`,
    }
  }

  const entry = pickLatestVersion(fetched.versions)
  if (!entry) {
    return {
      ok: false,
      code: 'NOT_COMPLIANT',
      detail:
        `${base}/versions.json: no entry declares both a file and a sha256 digest; ` +
        'a loose archive is installed with --blueprint-file, not from a URL',
    }
  }

  const archiveUrl = new URL(entry.file, base + '/').toString()

  // Outside the repository by construction: the OS temp, and its own directory per install.
  const root = downloadsDir || tmpdir()
  mkdirSync(root, { recursive: true })
  const scratch = mkdtempSync(join(root, 'nn-blueprint-url-'))
  const download = join(scratch, archiveNameFor(archiveUrl))
  try {
    try {
      await downloadFile(archiveUrl, download)
    } catch (err) {
      return { ok: false, code: 'DOWNLOAD_FAILED', detail: err.message, download, url }
    }

    // The declared digest is checked here, before the installer sees a byte of it.
    const actual = 'sha256:' + sha256(readFileSync(download))
    if (actual !== String(entry.digest).toLowerCase()) {
      return {
        ok: false,
        code: 'DIGEST_MISMATCH',
        detail:
          `${archiveUrl} (${actual}) does not match the digest ` +
          `versions.json declares for ${entry.version} (${String(entry.digest).toLowerCase()})`,
        download,
        url,
      }
    }

    const result = await installBlueprintFromFile({
      file: download,
      blueprintsDir,
      source: 'url',
      download,
    })
    if (!result.ok) {
      // A refused archive still reports why: the wide `ok` from the file installer would
      // erase `code`/`detail` from this function's contract.
      return {
        ok: false,
        code: String(result.code),
        detail: String(result.detail),
        download,
        url,
      }
    }
    return {
      ok: true,
      name: String(result.name),
      version: String(result.version),
      files: Number(result.files),
      path: String(result.path),
      source: 'url',
      download,
      url,
      published_version: entry.version,
      archive_url: archiveUrl,
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

module.exports = {
  installBlueprintFromFile,
  installBlueprintFromUrl,
  isInstallableUrl,
  pickLatestVersion,
  URL_INSTALL_NOTICE,
}
