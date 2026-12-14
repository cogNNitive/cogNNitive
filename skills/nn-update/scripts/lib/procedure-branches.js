'use strict'

/**
 * skills/nn-update/scripts/lib/procedure-branches.js
 *
 * Rewrites a procedure document from the retired `condition::` line to the replacements the
 * procedures bluepriNNt now has:
 *
 *   condition:: outcome == bind         -> the step that branches to this one labels the edge:
 *                                          next:: [bind → @slug-of-this, ...]
 *   condition:: [[report]] validated    -> input:: @report on this step
 *   condition:: <any prose>             -> a `Precondition: <prose>.` sentence in the step body
 *
 * The edit is line-level: every other byte of the document stays as written, line endings
 * included, and a second run finds nothing to change.
 */

const STEP_HEADING = /^(#{2,6}) NN Step:[ \t]*(.*?)[ \t]*$/
const ANY_NN_HEADING = /^#{1,6} NN /
const FIELD_LINE = /^([A-Za-z_][\w-]*)::[ \t]*(.*?)[ \t]*$/
const OUTCOME = /^outcome\s*==\s*["']?([\w-]+)["']?$/
const ARTIFACT = /^(?:\[\[([^\]]+)\]\]|@([\w-]+))\s+validated$/
const ARROW = /→|->/
/** One reference in a `next::` value: a wikilink, an @address or bare text. */
const ITEM = /\[\[[^\]]*\]\]|@[^\s,\]]+|[^\s,[\]][^,[\]]*/g

const slugify = (name) =>
  name
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()

/** The reference an item names, without wikilink or @ decoration. */
const refOf = (item) =>
  item
    .replace(/^\[\[|\]\]$/g, '')
    .replace(/^@/, '')
    .trim()

/**
 * @param {string} text
 * @returns {{
 *   text: string,
 *   outcomes: Array<{ from: string, to: string, token: string }>,
 *   preconditions: Array<{ step: string, artifact: string }>,
 *   prose: Array<{ step: string, text: string }>,
 *   unresolved: Array<{ step: string, condition: string, reason: string }>
 * }}
 */
function migrateProcedureText(text) {
  const lines = text.split('\n')
  const eol = (i) => (lines[i].endsWith('\r') ? '\r' : '')
  const bare = (i) => lines[i].replace(/\r$/, '')

  // Steps: heading line, block end, slug, name and the field lines worth rewriting.
  const steps = []
  let inFence = false
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(```|~~~)/.test(bare(i))) inFence = !inFence
    if (inFence) continue
    const m = STEP_HEADING.exec(bare(i))
    if (!m) continue
    let end = i + 1
    while (end < lines.length && !ANY_NN_HEADING.test(bare(end))) end++
    const step = {
      heading: i,
      end,
      name: m[2],
      slug: undefined,
      condition: undefined,
      next: undefined,
      input: undefined,
      lastField: i,
    }
    // The field block: `key:: value` lines right under the heading (blank lines and HTML
    // comments may precede the first one). The first other line starts the body.
    let started = false
    for (let j = i + 1; j < end; j++) {
      const f = FIELD_LINE.exec(bare(j))
      if (!f) {
        if (!started && (bare(j).trim() === '' || /^\s*<!--.*-->\s*$/.test(bare(j)))) continue
        break
      }
      started = true
      if (f[1] !== 'condition') step.lastField = j
      if (f[1] === 'slug') step.slug = f[2]
      else if (f[1] === 'condition') step.condition = { line: j, value: f[2] }
      else if (f[1] === 'next') step.next = { line: j, value: f[2] }
      else if (f[1] === 'input') step.input = { line: j, value: f[2] }
    }
    step.slug = step.slug ?? slugify(step.name)
    steps.push(step)
    i = end - 1
  }

  const result = { outcomes: [], preconditions: [], prose: [], unresolved: [] }
  const bySlug = new Map(steps.map((s) => [s.slug, s]))
  const resolve = (ref) =>
    bySlug.get(ref) ?? steps.find((s) => s.name.toLowerCase() === ref.toLowerCase())

  // Edits are collected by line and applied bottom-up, so earlier line numbers stay valid.
  const replace = new Map() // line -> replacement text (without eol) or null to delete
  const insertAfter = new Map() // line -> string[]
  const nextRewrite = new Map() // source step slug -> { items, labels: Map(item index -> token) }

  const sourcesOf = (target) =>
    steps.filter((s) => s.next && itemsOf(s.next.value).some((it) => resolve(refOf(it)) === target))
  const itemsOf = (value) => (value.match(ITEM) ?? []).map((s) => s.trim()).filter(Boolean)

  for (const step of steps) {
    if (!step.condition) continue
    const value = step.condition.value
    const outcome = OUTCOME.exec(value)
    const artifact = ARTIFACT.exec(value)
    if (outcome) {
      const sources = sourcesOf(step)
      if (sources.length === 0) {
        result.unresolved.push({ step: step.slug, condition: value, reason: 'no-source' })
      } else {
        for (const source of sources) {
          if (ARROW.test(source.next.value)) {
            result.unresolved.push({
              step: step.slug,
              condition: value,
              reason: 'source-already-labelled',
            })
            continue
          }
          const entry = nextRewrite.get(source.slug) ?? {
            source,
            items: itemsOf(source.next.value),
            labels: new Map(),
          }
          const idx = entry.items.findIndex((it) => resolve(refOf(it)) === step)
          entry.labels.set(idx, outcome[1])
          nextRewrite.set(source.slug, entry)
          result.outcomes.push({ from: source.slug, to: step.slug, token: outcome[1] })
        }
      }
      replace.set(step.condition.line, null)
    } else if (artifact) {
      const ref = (artifact[1] ?? artifact[2]).trim()
      const address = `@${ref}`
      if (step.input) {
        const existing = itemsOf(step.input.value)
        if (!existing.some((it) => refOf(it) === ref)) {
          replace.set(step.input.line, `input:: ${step.input.value}, ${address}`)
        }
        replace.set(step.condition.line, null)
      } else {
        replace.set(step.condition.line, `input:: ${address}`)
      }
      result.preconditions.push({ step: step.slug, artifact: ref })
    } else {
      const sentence = value.endsWith('.') ? value : `${value}.`
      replace.set(step.condition.line, null)
      insertAfter.set(step.lastField, ['', `Precondition: ${sentence}`])
      result.prose.push({ step: step.slug, text: value })
    }
  }

  for (const entry of nextRewrite.values()) {
    const rendered = entry.items.map((it, i) =>
      entry.labels.has(i) ? `${entry.labels.get(i)} → ${it}` : it,
    )
    replace.set(entry.source.next.line, `next:: [${rendered.join(', ')}]`)
  }

  const out = []
  for (let i = 0; i < lines.length; i++) {
    if (replace.has(i)) {
      const r = replace.get(i)
      if (r !== null) out.push(r + eol(i))
    } else out.push(lines[i])
    const extra = insertAfter.get(i)
    if (extra) for (const line of extra) out.push(line + eol(i))
  }
  return { text: out.join('\n'), ...result }
}

module.exports = { migrateProcedureText }
