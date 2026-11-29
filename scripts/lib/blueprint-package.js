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

/** The publishable projection: everything a reader may see, and no `origin`. */
function toPublicManifest(manifest) {
  const { origin: _origin, ...rest } = manifest
  return rest
}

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
          `nn-mcp install --blueprint-file ${pub.name}_${pub.version}.zip`,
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

/* ── sample coverage ────────────────────────────────────────────── */

const MARKER = /^([a-z][a-z0-9_]*)::\s*(.*)$/
const CONCEPT_HEADING = /^## NN Concept Definition:\s*(.+?)\s*$/
const FIELD_HEADING = /^## NN Field Definition:\s*(.+?)\s*$/
const ELEMENT_HEADING = /^## NN ([^:]+):\s*(.+?)\s*$/

const listOf = (raw) =>
  raw
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)

/**
 * `validation.conditional_fields` from the specification frontmatter: the OR groups of fields a
 * package declares required when a given option is chosen. It is a package-local convention and
 * not schema, so a package that declares none is not held to it.
 */
function parseConditionalFields(specText) {
  const out = {}
  let inBlock = false
  for (const line of String(specText ?? '').split(/\r?\n/)) {
    if (/^\s*conditional_fields:\s*$/.test(line)) {
      inBlock = true
      continue
    }
    if (!inBlock) continue
    const entry = /^\s+([A-Za-z0-9_-]+):\s*\[([^\]]*)\]/.exec(line)
    if (!entry) break
    out[entry[1]] = entry[2]
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
  }
  return out
}

/**
 * The concepts and fields a Level 2 specification declares, read from its double-colon blocks.
 * A spreading matrix or a prose table is not a declaration, so it is not read here: only what
 * the engine would accept as schema counts as shape.
 *
 * @param {string} specText
 * @returns {{ concepts: Array<{ name: string }>, fields: Array<{ slug: string, concept?: string, type?: string, options?: string[] }> }}
 */
function parseSpecification(specText) {
  /** @type {Array<{ name: string }>} */
  const concepts = []
  /** @type {Array<{ slug: string, concept?: string, type?: string, options?: string[] }>} */
  const fields = []
  /** @type {{ slug: string, concept?: string, type?: string, options?: string[] } | null} */
  let field = null

  for (const line of String(specText ?? '').split(/\r?\n/)) {
    const concept = CONCEPT_HEADING.exec(line)
    if (concept) {
      concepts.push({ name: concept[1] })
      field = null
      continue
    }
    const heading = FIELD_HEADING.exec(line)
    if (heading) {
      field = { slug: heading[1] }
      fields.push(field)
      continue
    }
    if (/^#{1,6}\s/.test(line)) {
      field = null
      continue
    }
    if (!field) continue
    const marker = MARKER.exec(line)
    if (!marker) continue
    const [, key, raw] = marker
    if (key === 'concept') field.concept = raw.trim()
    else if (key === 'type') field.type = raw.trim()
    else if (key === 'options') field.options = listOf(raw)
  }
  return { concepts, fields }
}

/** One element per `## NN <Concept>: <Title>` block, shaped as nn-core's `SampleElement`. */
function parseSampleElements(text) {
  const elements = []
  let current = null
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const heading = ELEMENT_HEADING.exec(line)
    if (heading) {
      const concept = heading[1].trim()
      current = /Definition$/.test(concept) ? null : { concept, fields: {} }
      if (current) elements.push(current)
      continue
    }
    if (/^#{1,6}\s/.test(line)) {
      current = null
      continue
    }
    if (!current) continue
    const marker = MARKER.exec(line)
    if (marker) current.fields[marker[1]] = marker[2].trim()
  }
  return elements
}

/**
 * The `SampleSchema` nn-core's validator takes, built from the package's own specification: one
 * entry per concept, the `select` fields it declares and the conditional fields it opted into.
 */
function toSampleSchema(specText) {
  const { concepts, fields } = parseSpecification(specText)
  const conditional = new Set(Object.values(parseConditionalFields(specText)).flat())
  return {
    concepts: concepts.map((concept) => {
      const declared = fields.filter((field) => field.concept === concept.name)
      const selects = {}
      for (const field of declared) {
        if (field.type === 'select') selects[field.slug] = field.options ?? []
      }
      return {
        name: concept.name,
        selects,
        requiredFields: declared.filter((field) => conditional.has(field.slug)).map((f) => f.slug),
      }
    }),
  }
}

const valuesOf = (value) => (value === undefined ? [] : Array.isArray(value) ? [...value] : [value])

/**
 * The coverage rule itself: identical to `validateSampleCoverage` in
 * `iNNfo/packages/nn-core/src/validator/sampleCoverage.ts`, which is the source of truth. A
 * package carries no nn-core to import, so the rule is restated here and
 * `blueprint-package.parity.test.js` feeds both implementations the same fixtures and fails on
 * any divergence. Change one, change the other.
 */
function validateCoverage(schema, samples) {
  const problems = []
  const declared = new Map(schema.concepts.map((concept) => [concept.name, concept]))

  const byConcept = new Map()
  for (const element of samples) {
    if (!declared.has(element.concept)) {
      problems.push({ kind: 'unknown-concept', concept: element.concept })
      continue
    }
    const list = byConcept.get(element.concept) ?? []
    list.push(element)
    byConcept.set(element.concept, list)
  }

  for (const concept of schema.concepts) {
    const elements = byConcept.get(concept.name) ?? []
    if (elements.length === 0) {
      problems.push({ kind: 'missing-concept', concept: concept.name })
      continue
    }
    for (const [field, options] of Object.entries(concept.selects ?? {})) {
      const seen = new Set(elements.flatMap((element) => valuesOf(element.fields[field])))
      for (const option of options) {
        if (!seen.has(option)) {
          problems.push({ kind: 'missing-option', concept: concept.name, field, option })
        }
      }
    }
    for (const field of concept.requiredFields ?? []) {
      const exercised = elements.some((element) =>
        valuesOf(element.fields[field]).some((value) => String(value).trim() !== ''),
      )
      if (!exercised) {
        problems.push({ kind: 'missing-required-field', concept: concept.name, field })
      }
    }
  }

  return problems.length > 0 ? { ok: false, problems } : { ok: true }
}

/** Coverage of one package, from its specification text and its sample documents. */
function checkSampleCoverage(specText, samples = []) {
  return validateCoverage(
    toSampleSchema(specText),
    samples.flatMap((sample) => parseSampleElements(sample.text)),
  )
}

/** One sentence per coverage problem, in the order the rule reported them. */
function describeCoverageProblem(problem) {
  if (problem.kind === 'missing-concept') {
    return `samples: concept '${problem.concept}' has no sample element`
  }
  if (problem.kind === 'unknown-concept') {
    return `samples: concept '${problem.concept}' is not declared by the specification`
  }
  if (problem.kind === 'missing-option') {
    return `samples: field '${problem.field}' option '${problem.option}' never appears`
  }
  return `samples: conditional field '${problem.field}' of concept '${problem.concept}' is never exercised`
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
  checkSampleCoverage,
  describeCoverageProblem,
  listFiles,
  hashPackage,
  toPublicManifest,
  renderReadme,
  writePackageArtifacts,
  createZip,
  zipPackage,
  sha256,
}
