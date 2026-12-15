import { describe, expect, it } from 'vitest'
import PizZip from 'pizzip'
import { renderTemplate } from '../src/template/render.js'

/**
 * A template is a file, so a renderer that reads it must first see the whole placeholder.
 * Word splits one `{{field}}` across several runs whenever a person edits the file, and a
 * renderer that matches each run alone then only prints an empty value where the field
 * goes and no tag at all: the mistake a template author notices last.
 *
 * These cases are docx-only on purpose: no text format has runs to split.
 */

function docx(paragraphs: string[][]): Uint8Array {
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

/** One paragraph's text as a reader sees it. */
function paragraphText(bytes: Uint8Array): string {
  const xml = new PizZip(bytes).file('word/document.xml')!.asText()
  const body = xml.slice(xml.indexOf('<w:body>'), xml.indexOf('</w:body>'))
  const paragraph = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/.exec(body)![1]!
  const unescape = (t: string) =>
    t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
  return [...paragraph.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)]
    .map((m) => unescape(m[1]!))
    .join('')
}

describe('a docx placeholder is matched however Word split it', () => {
  it('renders a field split over three runs', async () => {
    const template = docx([['Hello {{na', 'me', '}}!']])
    expect(paragraphText(await renderTemplate(template, 'docx', { name: 'rowA' }))).toBe(
      'Hello rowA!',
    )
  })

  it('renders a field split over three runs of a dotted path', async () => {
    const template = docx([['Owner: {{owner.al', 'ias', '}}']])
    expect(
      paragraphText(await renderTemplate(template, 'docx', { owner: { alias: 'rowA' } })),
    ).toBe('Owner: rowA')
  })

  it('keeps a list section alive when its delimiters are split', async () => {
    const template = docx([['{{#rows}}'], ['{', '{label}}'], ['{{/rows}}']])
    const bytes = await renderTemplate(template, 'docx', {
      rows: [{ label: 'rowA' }, { label: 'rowB' }],
    })
    const xml = new PizZip(bytes).file('word/document.xml')!.asText()
    const body = xml.slice(xml.indexOf('<w:body>'), xml.indexOf('</w:body>'))
    const paragraphs = [...body.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)]
      .map((p) =>
        [...p[1]!.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]!).join(''),
      )
      .filter((text) => text !== '')
    expect(paragraphs).toEqual(['rowA', 'rowB'])
  })
})

describe('a docx render is stored deflated', () => {
  it('keeps a render of a large part well under its uncompressed size', async () => {
    // A repetitive part stands for the real document.xml of a long template: stored as is, it
    // would come out at its full size and a template that fits the run's cap would not.
    const filler = 'lorem ipsum dolor sit amet '.repeat(20_000)
    const template = docx([['Hello {{name}}', filler]])
    const rendered = await renderTemplate(template, 'docx', { name: 'rowA' })
    const part = new PizZip(rendered).file('word/document.xml')!
    expect(part.asText().length).toBeGreaterThan(500_000)
    expect(rendered.length).toBeLessThan(part.asText().length / 5)
    expect(paragraphText(rendered)).toContain('Hello rowA')
  })
})
