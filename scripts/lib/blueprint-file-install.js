'use strict'

/**
 * Installs a blueprint package delivered as one archive: a local file, a third party's package
 * address (`--blueprint-url`), or a digest-pinned channel entry.
 *
 * The archive is read into memory, its manifest is validated and every declared byte is
 * verified against the hash the manifest carries, all before anything is written to the
 * blueprints directory. A package that fails verification installs nothing: the staging tree
 * is discarded, so a tampered archive cannot half-land.
 *
 * Verification is nn-core's verifyPackageContents, reused rather than reimplemented: one
 * definition of "the bytes match the manifest" for the installer and the builder alike.
 *
 * Three rules sit around that verification:
 *
 *   - Origin. A unit already on disk is replaced only by an install from the same origin (same
 *     `source`, same address). Anything else — an official install, an untracked copy, another
 *     publisher's package of the same name — is refused with `WOULD_REPLACE` unless the caller
 *     passes `replace` (`--replace` on the CLI).
 *   - Name. A channel resolves a unit by name; the package it serves must declare that name,
 *     or nothing is installed (`NAME_MISMATCH`).
 *   - README. `README.md` is a render of the manifest that no hash covers, so it is installed
 *     only when `contents[]` lists (and therefore verifies) it. Unlisted, its bytes are dropped.
 */

const {
  existsSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  statSync,
  readFileSync,
  writeFileSync,
} = require('node:fs')
const { tmpdir } = require('node:os')
const { dirname, join } = require('node:path')
const { createHash } = require('node:crypto')
const { readZip, MAX_ARCHIVE_BYTES } = require('./zip-read.js')
const {
  digestTree,
  recordProvenance,
  readProvenance,
  resolvePublished,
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

const README = 'README.md'

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** What is on disk now, for a refusal message. */
function describeRecord(record) {
  if (!record) return 'a unit with no recorded provenance'
  if (record.source === 'file') return 'a unit installed from a file'
  if (record.source === 'url') return `a unit installed from ${record.distribution_url || 'a URL'}`
  if (record.source === 'channel') return `a unit installed from ${record.distribution_url}`
  return `the catalog install of this unit (${record.tag || record.distribution_url || 'no tag'})`
}

/** True when the recorded unit came from exactly this origin: same source, same address. */
function sameOrigin(record, source, distributionUrl) {
  return (
    Boolean(record) &&
    (record.source || null) === source &&
    (record.distribution_url || null) === (distributionUrl || null)
  )
}

/**
 * Installs one package from its archive bytes.
 *
 * `checkCompatible(name, stagingDir)` runs after verification and before the rename, so an
 * incompatible package writes nothing; it throws to refuse. `afterPlace(name, installedDir)`
 * runs after the rename and before provenance is recorded (it projects embedded skills); when it
 * throws, the previous unit is restored and nothing is recorded.
 *
 * @param {Buffer} bytes
 * @param {{
 *   blueprintsDir: string,
 *   source: 'file'|'url'|'channel',
 *   distributionUrl?: string|null,
 *   archiveDigest?: string|null,
 *   expectedName?: string|null,
 *   replace?: boolean,
 *   checkCompatible?: (name: string, dir: string) => void,
 *   afterPlace?: (name: string, dir: string) => Promise<{ projected?: string[] }|void>|{ projected?: string[] }|void,
 * }} options
 */
async function installPackageBytes(bytes, options) {
  const { blueprintsDir, source } = options
  const distributionUrl = options.distributionUrl || null

  let entries
  try {
    entries = readZip(bytes)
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

  if (options.expectedName && manifest.name !== options.expectedName) {
    return {
      ok: false,
      code: 'NAME_MISMATCH',
      detail:
        `asked for ${JSON.stringify(options.expectedName)}, but the package's blueprint.json ` +
        `declares ${JSON.stringify(manifest.name)}; nothing was installed`,
    }
  }

  const target = join(blueprintsDir, manifest.name)
  if (existsSync(target) && !options.replace) {
    const prior = readProvenance(blueprintsDir, manifest.name)
    const record = prior.ok ? prior.entry : null
    if (!sameOrigin(record, source, distributionUrl)) {
      return {
        ok: false,
        code: 'WOULD_REPLACE',
        detail:
          `${target} holds ${describeRecord(record)}; installing ${manifest.name} from ` +
          `${source === 'file' ? 'a file' : distributionUrl} would replace it. ` +
          'Pass --replace to confirm.',
      }
    }
  }

  const listed = new Set((manifest.contents || []).map((c) => c.path))

  mkdirSync(blueprintsDir, { recursive: true })
  // Staging lives beside the destination: a rename across devices would fail, and a partial
  // copy is exactly what verification exists to prevent.
  const staging = mkdtempSync(join(blueprintsDir, '.staging-'))
  try {
    for (const entry of entries) {
      // An unlisted README is bytes nothing vouches for: it is not installed.
      if (entry.path === README && !listed.has(README)) continue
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

    if (options.checkCompatible) {
      try {
        options.checkCompatible(manifest.name, staging)
      } catch (err) {
        return {
          ok: false,
          code: 'INCOMPATIBLE',
          detail: err instanceof Error ? err.message : String(err),
        }
      }
    }

    const backup = target + '.bak-' + Date.now()
    const replacing = existsSync(target)
    if (replacing) renameSync(target, backup)
    try {
      renameSync(staging, target)
    } catch (err) {
      if (replacing) renameSync(backup, target)
      throw err
    }

    let placed = null
    try {
      if (options.afterPlace) placed = await options.afterPlace(manifest.name, target)
    } catch (err) {
      rmSync(target, { recursive: true, force: true })
      if (replacing) renameSync(backup, target)
      throw err
    }
    if (replacing) rmSync(backup, { recursive: true, force: true })

    recordProvenance(blueprintsDir, manifest.name, {
      version: manifest.version,
      tag: null,
      commit: null,
      distribution_url: distributionUrl,
      digests: digestTree(target),
      source,
      archive_digest: options.archiveDigest || null,
    })

    return {
      ok: true,
      name: manifest.name,
      version: manifest.version,
      files: verified.files,
      path: target,
      source,
      projected: (placed && Array.isArray(placed.projected) && placed.projected) || [],
    }
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

/**
 * Installs one package from a local archive. The offline door: no address, no update source.
 *
 * @param {{ file: string, blueprintsDir: string, replace?: boolean, checkCompatible?: (name: string, dir: string) => void, afterPlace?: (name: string, dir: string) => any }} options
 */
async function installBlueprintFromFile({
  file,
  blueprintsDir,
  replace,
  checkCompatible,
  afterPlace,
}) {
  let bytes
  try {
    const size = statSync(file).size
    if (size > MAX_ARCHIVE_BYTES) {
      throw new Error(`archive is ${size} bytes, over the ${MAX_ARCHIVE_BYTES}-byte limit`)
    }
    bytes = readFileSync(file)
  } catch (err) {
    return { ok: false, code: 'NOT_A_PACKAGE', detail: err.message }
  }
  return installPackageBytes(bytes, {
    blueprintsDir,
    source: 'file',
    distributionUrl: null,
    replace,
    checkCompatible,
    afterPlace,
  })
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * A package address is `https`. Plain `http` is accepted only on a loopback host (a publisher
 * testing locally): over the network, whoever sits in the middle would choose `versions.json`,
 * and with it the digest every later check trusts.
 */
function isInstallableUrl(value) {
  if (typeof value !== 'string' || value === '') return false
  try {
    const parsed = new URL(value)
    if (parsed.protocol === 'https:') return true
    return parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname)
  } catch (_) {
    return false
  }
}

/** A `versions.json` entry this path can install: pinned by digest, naming its archive. */
function isDigestEntry(entry) {
  return (
    Boolean(entry) &&
    !entry.commit &&
    /^sha256:[0-9a-f]{64}$/i.test(String(entry.digest || '')) &&
    typeof entry.file === 'string' &&
    entry.file.trim() !== ''
  )
}

/**
 * Installs a package published at a URL, through that address's `versions.json`.
 *
 * The version installed is the one `resolvePublished` selects — the highest version whose
 * archive hashes to its declared `digest` — the same rule `status` and the channel resolver
 * use, so what a user is shown is what lands. The verified bytes are installed as they are;
 * nothing is downloaded twice. A channel install that already resolved the unit passes its hit
 * as `resolved` and nothing is fetched at all.
 *
 * A base without `versions.json`, or with no digest-pinned entry, is not a compliant package
 * address: it is refused before any archive download. Verification by commit is deliberately
 * absent: it belongs to the curated catalog, and a third party's URL is "at your own risk",
 * never "verified" (S18).
 *
 * @param {{
 *   url: string,
 *   blueprintsDir: string,
 *   downloadsDir?: string,
 *   source?: 'url'|'channel',
 *   expectedName?: string|null,
 *   replace?: boolean,
 *   resolved?: { entry: any, archive: Buffer, archiveUrl?: string|null, download?: string|null },
 *   checkCompatible?: (name: string, dir: string) => void,
 *   afterPlace?: (name: string, dir: string) => any,
 * }} options
 * @returns {Promise<
 *   | { ok: true, name: string, version: string, files: number, path: string, source: string, projected: string[], download: string|null, url: string, published_version: string, archive_url: string|null }
 *   | { ok: false, code: string, detail: string, download?: string|null, url?: string }
 * >}
 */
async function installBlueprintFromUrl(options) {
  const { url, blueprintsDir, downloadsDir } = options
  const source = options.source || 'url'
  if (!isInstallableUrl(url)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_URL',
      detail:
        'install from a URL needs an https address (plain http only on localhost), got: ' +
        String(url),
    }
  }

  const base = url.replace(/\/+$/, '')

  let hit = options.resolved
  if (!hit) {
    // Outside the repository by construction: the OS temp, and its own directory per install.
    const published = await resolvePublished(
      { distributionUrl: base, name: options.expectedName || '' },
      { fetchString, downloadFile, scratchRoot: downloadsDir || tmpdir() },
      { accept: isDigestEntry },
    )
    if (!published.ok) {
      const firstRejected = published.rejected && published.rejected[0]
      if (firstRejected) {
        return {
          ok: false,
          code: firstRejected.code || 'DOWNLOAD_FAILED',
          detail: `${firstRejected.reason} (versions.json entry ${firstRejected.version})`,
          download: firstRejected.download || null,
          url,
        }
      }
      // Two causes, two answers: nothing published at all is a wrong address, while an address
      // that lists versions nobody can pin by digest is a non-compliant package.
      const listsVersions =
        /no entry carries a verifiable commit or digest|lists no parsable version/.test(
          String(published.reason),
        )
      return {
        ok: false,
        code: listsVersions ? 'NOT_COMPLIANT' : 'NO_VERSIONS',
        detail: listsVersions
          ? `${base}/versions.json: no entry declares both a file and a sha256 digest; a loose ` +
            'archive is installed with --blueprint-file, not from a URL'
          : `${base}/versions.json: a package address must publish it, and it must be readable ` +
            `(${published.reason})`,
        url,
      }
    }
    hit = {
      entry: published.entry,
      archive: /** @type {Buffer} */ (published.archive),
      archiveUrl: published.archiveUrl,
      download: published.download,
    }
  }

  // The bytes are hashed once more here, whoever verified them: a caller-supplied `resolved`
  // must still be the archive its entry declares.
  const archiveDigest = 'sha256:' + sha256(hit.archive || Buffer.alloc(0))
  if (!hit.archive || archiveDigest !== String(hit.entry.digest).toLowerCase()) {
    return {
      ok: false,
      code: 'DIGEST_MISMATCH',
      detail:
        `${hit.archiveUrl || base} (${archiveDigest}) does not match the digest ` +
        `versions.json declares for ${hit.entry.version} (${String(hit.entry.digest).toLowerCase()})`,
      download: hit.download || null,
      url,
    }
  }

  const result = await installPackageBytes(hit.archive, {
    blueprintsDir,
    source,
    distributionUrl: base,
    archiveDigest,
    expectedName: options.expectedName || null,
    replace: options.replace,
    checkCompatible: options.checkCompatible,
    afterPlace: options.afterPlace,
  })
  if (!result.ok) {
    return {
      ok: false,
      code: String(result.code),
      detail: String(result.detail),
      download: hit.download || null,
      url,
    }
  }
  return {
    ok: true,
    name: String(result.name),
    version: String(result.version),
    files: Number(result.files),
    path: String(result.path),
    source,
    projected: result.projected || [],
    download: hit.download || null,
    url,
    published_version: hit.entry.version,
    archive_url: hit.archiveUrl || null,
  }
}

module.exports = {
  installBlueprintFromFile,
  installBlueprintFromUrl,
  installPackageBytes,
  isInstallableUrl,
  URL_INSTALL_NOTICE,
}
