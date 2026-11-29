import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const blueprintsRoot = 'iNNfo/specs/bluepriNNts'
const specPath = `${blueprintsRoot}/procedures/spec_NN.md`

/**
 * Blueprints whose procedure prose lands in a later lote: `site` merged after this change was
 * cut, and its sweep stays out of this diff. The PR that sweeps it removes the entry.
 */
const NEXT_LOTE = new Set(['site'])

/** Every shipped procedure document: an `*_NN.md` directly inside a `procedures/` folder. */
function procedureDocuments(root = blueprintsRoot) {
  const out = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (
        entry.isFile() &&
        entry.name.endsWith('_NN.md') &&
        entry.name !== 'spec_NN.md' &&
        dir.split(/[\\/]/).at(-1) === 'procedures' &&
        !NEXT_LOTE.has(full.split(/[\\/]/).at(-3))
      )
        out.push(full)
    }
  }
  walk(root)
  return out.sort()
}

const FIELD = /^([a-z][a-z0-9_]*)::[ \t]*(.*)$/

/**
 * The `Procedure` header block: from `## NN Procedure:` up to the next heading that is not a
 * field line. Fields and body lines are separated so a header can be asserted on both.
 */
function procedureHeader(text) {
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((line) => line.startsWith('## NN Procedure:'))
  if (start === -1) return null
  const body = []
  const fields = {}
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,4} /.test(line) || /^# NN /.test(line)) break
    const field = FIELD.exec(line)
    if (field) fields[field[1]] = field[2].trim()
    else if (line.trim() !== '') body.push(line.trim())
  }
  return { heading: lines[start], fields, body }
}

const documents = procedureDocuments()

test('there are shipped procedure documents to check', () => {
  assert.ok(documents.length >= 30, `found ${documents.length} procedure documents`)
})

test(
  'every procedure header declares a short_name that can be a label',
  { timeout: 30_000 },
  () => {
    const problems = []
    for (const file of documents) {
      const header = procedureHeader(readFileSync(file, 'utf8'))
      if (!header) {
        problems.push(`${file}: no "## NN Procedure:" header`)
        continue
      }
      const short = header.fields.short_name
      if (!short) {
        problems.push(`${file}: no short_name`)
        continue
      }
      const words = short.split(/\s+/).filter(Boolean)
      if (words.length < 2 || words.length > 5)
        problems.push(`${file}: short_name has ${words.length} words: "${short}"`)
      if (short.length > 60) problems.push(`${file}: short_name is ${short.length} chars`)
      if (/[.:;,]$/.test(short)) problems.push(`${file}: short_name ends with punctuation`)
      if (!/^\p{Lu}/u.test(short)) problems.push(`${file}: short_name does not start uppercase`)
    }
    assert.deepEqual(problems, [], `short_name defects:\n${problems.join('\n')}`)
  },
)

test(
  'every procedure header carries the fields the template defines, and a body',
  { timeout: 30_000 },
  () => {
    const problems = []
    for (const file of documents) {
      const header = procedureHeader(readFileSync(file, 'utf8'))
      if (!header) continue
      // The catalog routes by summary: a header without one cannot be listed.
      if (!header.fields.summary) problems.push(`${file}: no summary`)
      // The header documents the procedure: a header that only repeats fields has no body.
      if (header.body.length === 0) problems.push(`${file}: header has no body`)
    }
    assert.deepEqual(problems, [], `header defects:\n${problems.join('\n')}`)
  },
)

test('no procedure states its trigger as a labelled line', { timeout: 30_000 }, () => {
  const problems = []
  for (const file of documents) {
    const text = readFileSync(file, 'utf8')
    if (/^It starts when:/m.test(text)) problems.push(`${file}: "It starts when:" label`)
    if (/^Performed by:/im.test(text)) problems.push(`${file}: "Performed by:" label`)
  }
  assert.deepEqual(problems, [], `retired labels:\n${problems.join('\n')}`)
})

test('the blueprint declares the short_name field and the canonical performer phrase', () => {
  const spec = readFileSync(specPath, 'utf8')
  // The field is mandatory and nothing derives it: that is the whole decision.
  const field = spec.slice(spec.indexOf('## NN Field Definition: short_name'))
  assert.ok(field.startsWith('## NN Field Definition: short_name'), 'short_name is not declared')
  const declaration = field.slice(0, field.indexOf('\n## '))
  assert.match(declaration, /^concept:: Procedure$/m)
  assert.match(declaration, /^type:: string$/m)
  assert.match(declaration, /Mandatory/)
  assert.match(declaration, /Nothing derives it/)

  // The canonical phrase, and the seven defaults that carry the prose rules.
  assert.match(spec, /\*\*Seven defaults\.\*\*/)
  assert.match(spec, /One phrase names the performer/)
  assert.match(spec, /performed by <actor>/)
  // The header states its trigger as a sentence, which is what the test above enforces.
  assert.match(spec, /never as a labelled line/)
})
