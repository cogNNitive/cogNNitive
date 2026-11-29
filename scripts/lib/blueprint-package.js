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
const { readdir, readFile, stat, writeFile } = require('node:fs/promises')
const { join, relative, sep } = require('node:path')

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** Every regular file under `dir`, as forward-slash package-relative paths, sorted. */
async function listFiles(dir) {
  const out = []
  const walk = async (current) => {
    const entries = await readdir(current, { withFileTypes: true })
    for (const entry of entries) {
      const abs = join(current, entry.name)
      if (entry.isDirectory()) await walk(abs)
      else if (entry.isFile()) out.push(relative(dir, abs).split(sep).join('/'))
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

/**
 * The in-package README, rendered from the public projection of the manifest.
 *
 * Refuses a manifest that still carries `origin`: rendering the private block is not possible
 * by oversight, only by passing the wrong object, and that is an error rather than a leak.
 */
function renderReadme(manifest) {
  if (manifest && Object.prototype.hasOwnProperty.call(manifest, 'origin')) {
    throw new Error(
      'renderReadme received a manifest with origin; pass toPublicManifest(manifest) instead',
    )
  }
  const pub = manifest.public ?? {}
  const title = pub.tagline
    ? `# ${manifest.name} ${manifest.version}\n\n${pub.tagline}\n\n`
    : `# ${manifest.name} ${manifest.version}\n\n`
  const install = pub.install
    ? section(
        'Install',
        [
          pub.install,
          '```',
          `nn-mcp install --blueprint-file ${manifest.name}_${manifest.version}.zip`,
          '```',
        ].join('\n'),
      )
    : ''
  const contents = (manifest.contents ?? []).map((c) => `- \`${c.path}\``).join('\n')
  const license = manifest.license
    ? `## License\n\n${manifest.license}${manifest.author?.name ? ` — ${manifest.author.name}` : ''}${manifest.author?.url ? ` (${manifest.author.url})` : ''}\n`
    : ''
  return [
    title,
    section('What it solves', pub.problem),
    section('What it adds', pub.value),
    install,
    section('Usage', pub.usage),
    contents ? `## Contents\n\n${contents}\n\n` : '',
    license,
  ].join('')
}

/** Writes `contents` into the manifest and the rendered README beside it. Idempotent. */
async function writePackageArtifacts(dir, opts = {}) {
  const manifestPath = join(dir, 'blueprint.json')
  const readmePath = join(dir, opts.readmeName ?? 'README.md')
  const manifest = JSON.parse(await readFile(manifestPath, 'utf-8'))
  const contents = await hashPackage(dir, {
    exclude: [
      ...(opts.exclude ?? []),
      'blueprint.json',
      relative(dir, readmePath).split(sep).join('/'),
    ],
  })
  const next = { ...manifest, contents }
  const readme = renderReadme(next)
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
  listFiles,
  hashPackage,
  renderReadme,
  writePackageArtifacts,
  createZip,
  zipPackage,
  sha256,
}
