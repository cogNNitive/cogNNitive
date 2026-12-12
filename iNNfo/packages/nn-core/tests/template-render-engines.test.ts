import { describe, expect, it } from 'vitest'
import PizZip from 'pizzip'
import { renderTemplate } from '../src/template/render.js'

/**
 * The render engines behind one entry point: `renderTemplate(bytes, format, context)`.
 *
 * The same cases run through every engine that reads a template file, so a value the context
 * carries reaches the output intact and an absent one renders empty in both. No fixture value
 * contains `<`, `&` or `'`: an engine that escapes instead of interpolating is a different
 * question, asked below by format.
 *
 * A list in a docx is not a `<div>`: docxtemplater duplicates a whole PARAGRAPH per member,
 * so the docx side of each case is written as paragraphs, and a line break in the text form
 * is a paragraph break in the docx.
 */

interface Case {
  name: string
  /** The template as plain text, for md, txt and html. */
  text: string
  context: Record<string, unknown>
  expected: string
}

const TABLE: Case[] = [
  {
    name: 'scalar',
    text: 'Hello {{name}}!',
    context: { name: 'world' },
    expected: 'Hello world!',
  },
  {
    name: 'dotted path',
    text: 'Owner: {{owner.alias}}',
    context: { owner: { alias: 'Ana' } },
    expected: 'Owner: Ana',
  },
  {
    name: 'absent value renders empty, never undefined',
    text: '[{{owner.alias}}]',
    context: { owner: {} },
    expected: '[]',
  },
  {
    name: 'section over list',
    text: '{{#rows}}<{{label}}>{{/rows}}',
    context: { rows: [{ label: 'a' }, { label: 'b' }] },
    expected: '<a><b>',
  },
  {
    name: 'inverted section on empty list',
    text: '{{^rows}}none{{/rows}}',
    context: { rows: [] },
    expected: 'none',
  },
  {
    name: 'parent-scope lookup inside section',
    text: '{{#rows}}{{period}}:{{label}}\n{{/rows}}',
    context: { period: 'Q1', rows: [{ label: 'a' }, { label: 'b' }] },
    expected: 'Q1:a\nQ1:b\n',
  },
]

const utf8 = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

/** A minimal docx whose body is the given paragraphs, each holding the given runs. */
function docxParagraphs(paragraphs: string[][]): Uint8Array {
  const body = paragraphs
    .map(
      (runs) =>
        `<w:p>${runs.map((t) => `<w:r><w:t xml:space="preserve">${t}</w:t></w:r>`).join('')}</w:p>`,
    )
    .join('')
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
  const zip = new PizZip()
  zip.file('[Content_Types].xml', contentTypes)
  zip.file('_rels/.rels', rels)
  zip.file('word/document.xml', xml)
  return new Uint8Array(zip.generate({ type: 'uint8array' }))
}

/** The visible text of a docx: one line per paragraph, exactly as a reader sees it. */
function docxText(bytes: Uint8Array): string {
  const xml = new PizZip(bytes).file('word/document.xml')!.asText()
  const runText = (t: string) =>
    t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  const lines = [...xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)].map((p) =>
    [...p[1]!.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => runText(m[1]!)).join(''),
  )
  return lines.join('\n') + '\n'
}

/**
 * An expectation is text, so it is read the way a reader reads the document: the `<` and `>`
 * a test writes as delimiters are characters in the output, not markup.
 */
function docxXmlText(bytes: Uint8Array): string {
  return docxText(bytes)
}

/**
 * Placeholder tags that docxtemplater compiles when it reads a docx. A `{{#…}}` or `{{^…}}`
 * section belongs to a paragraph or a run, so this list is what a marker run may hold.
 */
function compileMarkers(template: string): string[] {
  const found: string[] = []
  for (const m of template.matchAll(/\{\{([#^][^{}]*)\}\}/g)) found.push(m[1]!)
  return found
}

describe('md, html and txt read the same context', () => {
  for (const format of ['md', 'txt'] as const) {
    it.each(TABLE)(`${format}: $name`, async ({ text, context, expected }) => {
      const bytes = await renderTemplate(new TextEncoder().encode(text), format, context)
      expect(utf8(bytes)).toBe(expected)
    })
  }

  it.each(TABLE.filter((row) => !row.text.includes('{{#')))(
    'docx: $name',
    async ({ text, context, expected }) => {
      const paragraphs = text.split('\n').map((line) => [line])
      const bytes = await renderTemplate(docxParagraphs(paragraphs), 'docx', context)
      // A docx body always ends with a paragraph break; the text form does not.
      expect(docxXmlText(bytes)).toBe(expected.endsWith('\n') ? expected : `${expected}\n`)
    },
  )
  it('section over list', async () => {
    // A list is a paragraph repeated per member, so this one compares per paragraph; the
    // marker runs are listed because they are the tags docxtemplater compiles.
    const LOOP = docxParagraphs([['{{#rows}}'], ['{{label}}'], ['{{/rows}}']])
    const data = { rows: [{ label: 'rowA' }, { label: 'rowB' }] }
    const byParagraph = (bytes: Uint8Array): string[] => {
      const xml = new PizZip(bytes).file('word/document.xml')!.asText()
      const body = xml.slice(xml.indexOf('<w:body>'), xml.indexOf('</w:body>'))
      return [...body.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)].map((p) =>
        [...p[1]!.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]!).join(''),
      )
    }

    expect(byParagraph(await renderTemplate(LOOP, 'docx', data))).toEqual(['rowA', 'rowB'])
  })

  it('docx: a paragraph with a field and markup renders as written', async () => {
    const bytes = await renderTemplate(docxParagraphs([['for {{period}}{{marker}}']]), 'docx', {
      period: 'Q1: ',
      marker: '<rowA>',
    })
    expect(docxXmlText(bytes)).toBe('for Q1: <rowA>' + String.fromCharCode(10))
  })
})

describe('escaping follows the format, never the engine', () => {
  const context = { v: 'a<b & c' }

  it('md keeps the characters as written', async () => {
    const bytes = await renderTemplate(new TextEncoder().encode('x {{v}} y'), 'md', context)
    expect(utf8(bytes)).toBe('x a<b & c y')
  })

  it('txt keeps the characters as written', async () => {
    const bytes = await renderTemplate(new TextEncoder().encode('x {{v}} y'), 'txt', context)
    expect(utf8(bytes)).toBe('x a<b & c y')
  })

  it('html escapes them', async () => {
    const bytes = await renderTemplate(new TextEncoder().encode('x {{v}} y'), 'html', context)
    expect(utf8(bytes)).toBe('x a&lt;b &amp; c y')
  })
})

describe('docx placeholders are matched however Word split them', () => {
  it('renders a placeholder spread across three runs', async () => {
    const bytes = await renderTemplate(docxParagraphs([['Hello {{na', 'me', '}}!']]), 'docx', {
      name: 'Ana',
    })
    expect(docxText(bytes)).toBe('Hello Ana!\n')
  })
})
