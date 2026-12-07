'use strict'

/**
 * The deterministic half of packaging a bluepriNNt as an independent unit.
 *
 * The procedure decides *what* the package contains; this module decides *how the bytes are
 * produced*: it hashes every shipped file, renders the public README from the manifest's
 * `public` block, and writes a ZIP. Nothing here reads the manifest's `origin`, and
 * `renderReadme` refuses a manifest that carries one, so the source domain cannot reach a
 * published byte through this path.
 *
 * The ZIP is store-only and dependency-free on purpose: the package is text, the archive is
 * an envelope, and a fixed timestamp makes two runs over the same tree byte-identical, which
 * is what `--check` compares.
 */

const { createHash } = require('node:crypto')
const { readdir, readFile, stat, writeFile, mkdir } = require('node:fs/promises')
const { join, relative, sep } = require('node:path')

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** Stable, locale-independent ordering, so a rewrite never reorders what was already written. */
const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)

/**
 * Folders that are never part of a package, at any depth: installed dependencies (an installer
 * resolves a skill's own `package.json` after install), version control and tool caches. A
 * skill's `node_modules` alone took one archive from 4.5 MB past the installer's size limit.
 */
const NOT_SHIPPED_DIRS = new Set([
  'node_modules',
  '.git',
  '.cache',
  '.turbo',
  '.parcel-cache',
  '__pycache__',
  '.pytest_cache',
])

/** True when a package-relative path (either separator) lies inside a folder never shipped. */
function isNotShipped(relPath) {
  return String(relPath)
    .split(/[\\/]/)
    .some((segment) => NOT_SHIPPED_DIRS.has(segment))
}

/** Every regular file under `dir`, as forward-slash package-relative paths, sorted. */
async function listFiles(dir) {
  const out = []
  const walk = async (current) => {
    const entries = await readdir(current, { withFileTypes: true })
    for (const entry of entries) {
      const abs = join(current, entry.name)
      if (entry.isDirectory()) {
        if (!NOT_SHIPPED_DIRS.has(entry.name)) await walk(abs)
      } else if (entry.isFile()) out.push(relative(dir, abs).split(sep).join('/'))
    }
  }
  await walk(dir)
  return out.sort()
}

/**
 * The `contents` block: every shipped file with the hash of its bytes.
 * `exclude` names files that live beside the package but are not shipped (the archive itself).
 */
async function hashPackage(dir, opts = {}) {
  const exclude = new Set(opts.exclude ?? [])
  const files = (await listFiles(dir)).filter((f) => !exclude.has(f))
  const contents = []
  for (const path of files) {
    contents.push({ path, sha256: sha256(await readFile(join(dir, path))) })
  }
  return contents
}

const section = (title, body) => (body ? `## ${title}\n\n${body}\n\n` : '')

/** The publishable projection: everything a reader may see, and no `origin`. */
function toPublicManifest(manifest) {
  const { origin: _origin, ...rest } = manifest
  return rest
}

/**
 * The command that installs the archive this README ships beside. install --blueprint-file is a
 * subcommand of the skills manager, not of nn-mcp: nn-mcp is an MCP server with no install.
 * The path is the one skills/nn-skills-lifecycle/SKILL.md gives for an installed machine.
 */
const INSTALL_COMMAND = 'node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js'

/**
 * The in-package README, rendered from the public projection of the manifest.
 *
 * `origin` is dropped before anything is written: the source domain cannot reach a published
 * byte through this function, whether the caller passed the raw manifest or its projection.
 */
function renderReadme(manifest) {
  const pub = toPublicManifest(manifest)
  const copy = pub.public ?? {}
  const title = copy.tagline
    ? `# ${pub.name} ${pub.version}\n\n${copy.tagline}\n\n`
    : `# ${pub.name} ${pub.version}\n\n`
  const install = copy.install
    ? section(
        'Install',
        [
          copy.install,
          '```',
          `${INSTALL_COMMAND} install --blueprint-file ${archiveNameFor(pub.name, pub.version)}`,
          '```',
        ].join('\n'),
      )
    : ''
  const contents = (pub.contents ?? []).map((c) => `- \`${c.path}\``).join('\n')
  const license = pub.license
    ? `## License\n\n${pub.license}${pub.author?.name ? ` — ${pub.author.name}` : ''}${pub.author?.url ? ` (${pub.author.url})` : ''}\n`
    : ''
  return [
    title,
    section('What it solves', copy.problem),
    section('What it adds', copy.value),
    install,
    section('Usage', copy.usage),
    contents ? `## Contents\n\n${contents}\n\n` : '',
    license,
  ].join('')
}

/* ── published tree ─────────────────────────────────────────────── */

/** The one machine file of a published package tree. */
const PUBLISHED_VERSIONS_FILE = 'versions.json'

/** `V_<x>-<y>-<z>` — the only version shape a package declares. */
const VERSION_PATTERN = /^V_(\d+)-(\d+)-(\d+)$/

/**
 * Lowercase slug for archive filenames and package ids. Install folders and `blueprint.json`
 * preserve the bluepriNNt's declared casing (`TestLab`, `domaiNN`, ...); only the archive name
 * and package id are slugified.
 */
function packageSlug(name) {
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * The archive a version ships as. It is the same name `zipPackage` writes, so the tree and the
 * packager cannot disagree about what a `versions.json` entry points at.
 */
function archiveNameFor(name, version) {
  return `${packageSlug(name)}_${version}.zip`
}

/**
 * The published tree: `<base>/versions.json` plus the archives beside it.
 *
 * A package's structure is already defined by the blueprint it is written against, so a publisher
 * who is compliant has nothing left to say. An agent therefore reads one file — this one — and
 * the installer resolves the rest; there is no per-publisher instruction document.
 *
 * `digest` replaces the git `commit` a repository-published blueprint pins: a publisher on a
 * static host has no commit to name, so the pin is the content itself. A version that cannot
 * declare the sha256 of its archive cannot be curated, and is refused here rather than published
 * and rejected later by whoever reads it.
 *
 * The index names its package (`name`), so a reader and `generate` can tell one package's index
 * from another's. An entry that already records its `file` keeps it: a published archive is never
 * renamed after the fact.
 *
 * @param {{ name: string, versions: Array<{ version: string, digest: string, file?: string }> }} tree
 * @returns {{ files: Record<string, string> }} `[relative path]: exact file body`
 */
function renderPublishedTree(tree) {
  const name = String(tree?.name ?? '').trim()
  if (!name) throw new Error('published tree: needs the package name')

  const listed = Array.isArray(tree?.versions) ? tree.versions : []
  const versions = listed.map((entry, index) => {
    const version = String(entry?.version ?? '').trim()
    const where = `published tree: versions[${index}]`
    if (!VERSION_PATTERN.test(version)) {
      throw new Error(`${where}: version ${JSON.stringify(version)} is not V_<x>-<y>-<z>`)
    }
    const raw = String(entry?.digest ?? '')
      .trim()
      .replace(/^sha256:/i, '')
    if (!/^[0-9a-f]{64}$/i.test(raw)) {
      throw new Error(
        `${where} (${version}): needs digest "sha256:<64 hex>", got ${JSON.stringify(entry?.digest ?? null)}. ` +
          'A package that declares no digest cannot be curated.',
      )
    }
    const recorded = typeof entry?.file === 'string' ? entry.file.trim() : ''
    const file = recorded || archiveNameFor(name, version)
    return { version, file, digest: `sha256:${raw.toLowerCase()}` }
  })

  // Oldest first, because the list is the history of the base. Position decides nothing: every
  // reader selects the highest version whose digest verifies (#1147), so a reversed list would
  // still install the newest archive. The order is kept as documentation, not as a contract.
  const ordered = [...versions].sort((a, b) => {
    const left = VERSION_PATTERN.exec(a.version).slice(1).map(Number)
    const right = VERSION_PATTERN.exec(b.version).slice(1).map(Number)
    for (let i = 0; i < 3; i += 1) {
      if (left[i] !== right[i]) return left[i] - right[i]
    }
    return 0
  })

  return {
    files: {
      [PUBLISHED_VERSIONS_FILE]: `${JSON.stringify({ name, versions: ordered }, null, 2)}\n`,
    },
  }
}

/**
 * The digest a built archive publishes: the sha256 of the zip's own bytes, which is what a
 * consumer pins. Hashing the archive (not the tree) is what makes one file verify one install.
 *
 * @param {string} zipPath
 * @returns {Promise<string>} 64 lowercase hex characters
 */
async function digestOfArchive(zipPath) {
  return sha256(await readFile(zipPath))
}

/** Writes `contents` into the manifest and the rendered README beside it. Idempotent. */
async function writePackageArtifacts(dir, opts = {}) {
  const manifestPath = join(dir, 'blueprint.json')
  const readmePath = join(dir, opts.readmeName ?? 'README.md')
  const manifest = JSON.parse(await readFile(manifestPath, 'utf-8'))
  const authored = await hashPackage(dir, {
    exclude: [
      ...(opts.exclude ?? []),
      'blueprint.json',
      relative(dir, readmePath).split(sep).join('/'),
    ],
  })
  // README.md is listed so an installer installs it: it copies a README only when contents[]
  // vouches for its bytes. The render reads the listed paths, never their hashes, so the README is
  // rendered first and its own digest filled in after, with no fixed point to chase.
  const paths = [...authored, { path: 'README.md', sha256: '' }].sort(byPath)
  const readme = renderReadme({ ...manifest, contents: paths })
  const readmeDigest = sha256(Buffer.from(readme, 'utf-8'))
  const contents = paths.map((entry) =>
    entry.sha256 === '' ? { path: entry.path, sha256: readmeDigest } : entry,
  )
  const next = { ...manifest, contents }
  await writeFile(manifestPath, `${JSON.stringify(next, null, 2)}\n`, 'utf-8')
  await writeFile(readmePath, readme, 'utf-8')
  return { manifest: next, readme }
}

/* ── store-only ZIP ─────────────────────────────────────────────── */

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[i] = c
  }
  return table
})()

function crc32(buf) {
  let c = -1
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}

// 1980-01-01 00:00:00, the earliest DOS date: two runs cannot differ by a timestamp.
const DOS_DATE = 0x0021
const DOS_TIME = 0x0000

/** A store-only ZIP (method 0) over `[{ path, data }]`, deterministic byte for byte. */
function createZip(entries) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.path, 'utf-8')
    const data = entry.data
    const crc = crc32(data)
    const local = Buffer.alloc(30 + name.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4) // version needed
    local.writeUInt16LE(0, 6) // flags
    local.writeUInt16LE(0, 8) // method: store
    local.writeUInt16LE(DOS_TIME, 10)
    local.writeUInt16LE(DOS_DATE, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28) // extra length
    name.copy(local, 30)
    locals.push(local, data)

    const central = Buffer.alloc(46 + name.length)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4) // version made by
    central.writeUInt16LE(20, 6) // version needed
    central.writeUInt16LE(0, 8) // flags
    central.writeUInt16LE(0, 10) // method
    central.writeUInt16LE(DOS_TIME, 12)
    central.writeUInt16LE(DOS_DATE, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt16LE(0, 30) // extra
    central.writeUInt16LE(0, 32) // comment
    central.writeUInt16LE(0, 34) // disk
    central.writeUInt16LE(0, 36) // internal attrs
    central.writeUInt32LE(0, 38) // external attrs
    central.writeUInt32LE(offset, 42)
    name.copy(central, 46)
    centrals.push(central)

    offset += local.length + data.length
  }
  const directory = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)
  return Buffer.concat([...locals, directory, end])
}

/** Writes `<name>_<version>.zip` beside the package, from every file the package ships. */
async function zipPackage(dir, outFile, opts = {}) {
  const exclude = new Set(opts.exclude ?? [])
  const files = (await listFiles(dir)).filter((f) => !exclude.has(f))
  const entries = []
  for (const path of files) {
    entries.push({ path, data: await readFile(join(dir, path)) })
  }
  const zip = createZip(entries)
  await writeFile(outFile, zip)
  return { outFile, files: files.length, bytes: zip.length }
}

module.exports = {
  INSTALL_COMMAND,
  listFiles,
  isNotShipped,
  hashPackage,
  toPublicManifest,
  renderReadme,
  renderPublishedTree,
  digestOfArchive,
  packageSlug,
  archiveNameFor,
  writePackageArtifacts,
  createZip,
  zipPackage,
  sha256,
}
