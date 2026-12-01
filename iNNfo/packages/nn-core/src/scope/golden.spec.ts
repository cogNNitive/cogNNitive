import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadElementChain } from './fs-elements.js'
import { findScopeChain } from './fs-chain.js'
import { loadChain } from './fs-layers.js'
import { loadScopeProcedures } from './fs-procedures.js'
import { resolveProcedures } from './procedures.js'
import { resolve } from './resolve.js'
import type { LoadedChain, Resolution } from './resolve.js'
import type { JsonValue } from './types.js'

/**
 * Golden validation on a REDUCED copy of the book domain (tests/fixtures/scope-golden):
 * one root, two shelves, one book each, the two theme settings and a reduced slotted
 * procedure. The same assertions run by hand against a temp copy of the real backup in
 * `scripts/dev/validate-scope-golden.mjs`. CI never reads the real path.
 */
const GOLD = fileURLToPath(new URL('../../tests/fixtures/scope-golden', import.meta.url))
const FLOOR = {
  label: 'scope-golden',
  path: fileURLToPath(
    new URL(
      '../../tests/fixtures/scope-golden-blueprint/defaults/book-defaults_NN.md',
      import.meta.url,
    ),
  ),
}

const VOLUMES = {
  poetry: join(
    GOLD,
    'shelves',
    'poetry',
    'books',
    'dune',
    'dune_TestLab_NN.md',
  ),
  'fiction': join(
    GOLD,
    'shelves',
    'fiction',
    'books',
    'emma',
    'emma_TestLab_NN.md',
  ),
}

function load(path: string) {
  const found = findScopeChain(path)
  if (!found.ok) throw new Error(`no chain for ${path}: ${found.code}`)
  const withFloor = loadChain(found.chain, { floorDoc: FLOOR })
  if (!withFloor.ok) throw new Error(`${withFloor.code}: ${withFloor.detail}`)
  const { loaded, diagnostics } = loadScopeProcedures(found.chain, withFloor.loaded)
  return { chain: found.chain, loaded, loadDiagnostics: diagnostics }
}

function value(loaded: LoadedChain, key: string): Extract<Resolution, { ok: true }> {
  const r = resolve(loaded, key, 'override')
  if (!r.ok) throw new Error(r.code)
  return r
}

describe('chain shape', () => {
  // The volume script declares `scope_elements` instead of `scope: true`, so the volume
  // FOLDER is no longer a scope (L1.4 finding 3); the volume appears as element nodes.
  it.each(Object.entries(VOLUMES))(
    '%s volume: the folder chain is root, shelf (outermost first)',
    (slug, path) => {
      const { chain } = load(path)
      expect(chain.links.map((l) => l.dir)).toEqual(['', `shelves/${slug}`])
      expect(chain.root).toBe(GOLD)
      expect(chain.cutAt).toBeNull()
    },
  )
})

describe('theme and narrator reproduce the values of the shelf today', () => {
  it('poetry resolves modern.md, volume 0.4 and its narrator; the transition comes from the floor', () => {
    const { loaded } = load(VOLUMES.poetry)
    expect(basename(String(value(loaded, 'theme').value))).toBe('modern.md')
    expect(value(loaded, 'theme_volume').value).toBe(0.4)
    expect(value(loaded, 'narrator_id').value).toBe('Narrator03')
    const transition = value(loaded, 'transition')
    expect(transition.value).toBe('none')
    expect(transition.explain.winner).toEqual({
      scope: 'bluepriNNt:scope-golden',
      doc: 'book-defaults_NN.md',
    })
  })

  it('fiction resolves classic.md at volume 0.06, its narrator and its own transition', () => {
    const { loaded } = load(VOLUMES['fiction'])
    expect(basename(String(value(loaded, 'theme').value))).toBe('classic.md')
    expect(value(loaded, 'theme_volume').value).toBe(0.06)
    expect(value(loaded, 'narrator_id').value).toBe('Narrator01')
    expect(value(loaded, 'transition').value).toBe('fade')
  })

  it('names the shelf marker as the supplier of a value declared there', () => {
    const { loaded } = load(VOLUMES['fiction'])
    expect(value(loaded, 'theme').explain.winner).toEqual({
      scope: 'shelves/fiction',
      doc: 'shelves/fiction/fiction_TestLab_NN.md',
    })
    expect(value(loaded, 'theme_volume').explain.overridden.map((o) => [o.scope, o.value])).toEqual(
      [['bluepriNNt:scope-golden', 0.2]],
    )
  })

  it('unions the floor components, the shelf adding none', () => {
    const { loaded } = load(VOLUMES.poetry)
    const r = resolve(loaded, 'components', 'union')
    if (!r.ok) throw new Error(r.code)
    expect(r.value).toEqual([
      { name: 'title', value: 'title' },
      { name: 'lower-third', value: 'lower-third' },
      { name: 'caption', value: 'caption' },
    ])
  })

  it('serializes every explain trace', () => {
    for (const path of Object.values(VOLUMES)) {
      const { loaded } = load(path)
      for (const key of ['theme', 'theme_volume', 'narrator_id', 'transition', 'absent_key']) {
        const r = resolve(loaded, key, 'override')
        expect(JSON.parse(JSON.stringify(r))).toStrictEqual(r)
      }
      const u = resolve(loaded, 'components', 'union')
      expect(JSON.parse(JSON.stringify(u))).toStrictEqual(u)
    }
  })
})

const SCRIPT_DOC = 'shelves/poetry/books/dune/dune_TestLab_NN.md'

function chapter(slug: string) {
  const r = loadElementChain(VOLUMES.poetry, { concept: 'Chapter', slug }, { floorDoc: FLOOR })
  if (!r.ok) throw new Error(`${r.code}: ${r.detail}`)
  return r.loaded
}

describe('element scopes: chapters and books resolve per element, with explain', () => {
  it('the chapter declaring theme_volume 0.06 wins; the shelf 0.4 and the floor 0.2 are overridden', () => {
    const r = value(chapter('02-middle'), 'theme_volume')
    expect(r.value).toBe(0.06)
    expect(r.explain.winner).toEqual({ scope: `${SCRIPT_DOC}#Chapter/02-middle`, doc: SCRIPT_DOC })
    expect(r.explain.overridden.map((o) => [o.scope, o.value])).toEqual([
      ['shelves/poetry', 0.4],
      ['bluepriNNt:scope-golden', 0.2],
    ])
  })

  it('a chapter without theme_volume inherits the shelf 0.4, not the floor', () => {
    const r = value(chapter('03-closing'), 'theme_volume')
    expect(r.value).toBe(0.4)
    expect(r.explain.winner?.scope).toBe('shelves/poetry')
  })

  it('a chapter inherits the theme of the shelf and declares its own transition', () => {
    const intro = chapter('01-intro')
    expect(basename(String(value(intro, 'theme').value))).toBe('modern.md')
    expect(value(intro, 'transition').value).toBe('fade')
    expect(value(intro, 'transition').explain.winner?.scope).toBe(`${SCRIPT_DOC}#Chapter/01-intro`)
  })

  it('the chain of a chapter is root, shelf, Book, Chapter; a Passage is not a node', () => {
    expect(chapter('02-middle').nodes.map((n) => n.id)).toEqual([
      '',
      'shelves/poetry',
      `${SCRIPT_DOC}#Book/dune`,
      `${SCRIPT_DOC}#Chapter/02-middle`,
    ])
  })

  it('the narrator_id of a ## NN Book block of an volume resolves from that element', () => {
    // Under the distributed layout the Book IS the volume's instance model: there is
    // no registry copy of it in the shelf folder (that shape is double storage, S7a).
    const villaDoc =
      'shelves/fiction/books/emma/emma_TestLab_NN.md'
    const r = loadElementChain(
      VOLUMES['fiction'],
      { concept: 'Book', slug: 'emma' },
      { floorDoc: FLOOR },
    )
    if (!r.ok) throw new Error(`${r.code}: ${r.detail}`)
    const voice = value(r.loaded, 'narrator_id')
    expect(voice.value).toBe('Narrator02')
    expect(voice.explain.winner).toEqual({
      scope: `${villaDoc}#Book/emma`,
      doc: villaDoc,
    })
    expect(voice.explain.overridden.map((o) => o.scope)).toEqual(['shelves/fiction'])
  })

  it('the chapter falls back to the shelf narrator_id; the fiction Book still resolves its shelf values', () => {
    expect(value(chapter('02-middle'), 'narrator_id').explain.winner?.scope).toBe('shelves/poetry')
    const villa = loadElementChain(
      VOLUMES['fiction'],
      { concept: 'Book', slug: 'emma' },
      { floorDoc: FLOOR },
    )
    if (!villa.ok) throw new Error(villa.code)
    expect(value(villa.loaded, 'theme_volume').value).toBe(0.06)
  })

  it('every explain over an element chain serializes', () => {
    const l = chapter('02-middle')
    for (const key of ['theme', 'theme_volume', 'narrator_id', 'transition', 'absent_key']) {
      const r = resolve(l, key, 'override')
      expect(JSON.parse(JSON.stringify(r))).toStrictEqual(r)
    }
  })
})

describe('second consumer: element scopes over the tutorias fixture', () => {
  const TUTORIAS = join(
    fileURLToPath(new URL('../../tests/fixtures/programas-golden', import.meta.url)),
    'kNNowledge',
    'tutorias_NN.md',
  )
  const order = (slug: string) => {
    const r = loadElementChain(TUTORIAS, { concept: 'Prestación de Servicios', slug })
    if (!r.ok) throw new Error(`${r.code}: ${r.detail}`)
    return r.loaded
  }
  const programaDoc = 'kNNowledge/tutorias_NN.md'

  it('an omitted contractual price resolves absent with none, never the root 84', () => {
    const r = resolve(order('pedido-001'), 'precio_hora_tutoria', 'none')
    if (!r.ok) throw new Error(r.code)
    expect(r.present).toBe(false)
    expect(r.explain.notInherited).toEqual([
      { scope: '', doc: 'programas_root_scope_NN.md', value: '84' },
    ])
  })

  it('the order that declares its price returns it, the root rate is listed as not inherited', () => {
    const r = resolve(order('pedido-002'), 'precio_hora_tutoria', 'none')
    if (!r.ok) throw new Error(r.code)
    expect(r.value).toBe('90')
    expect(r.explain.overridden).toEqual([])
    expect(r.explain.notInherited?.map((c) => c.value)).toEqual(['84'])
  })

  it('an inheritable key (idioma) comes from the Programa or the root with override', () => {
    const alfa = value(order('pedido-001'), 'idioma')
    expect(alfa.value).toBe('es')
    expect(alfa.explain.winner?.scope).toBe('')
    const beta = value(order('pedido-002'), 'idioma')
    expect(beta.value).toBe('ca')
    expect(beta.explain.winner?.scope).toBe(`${programaDoc}#Programa/programa-beta`)
    expect(beta.explain.overridden.map((o) => [o.scope, o.value])).toEqual([['', 'es']])
  })

  it('the chain of a Prestacion is root, Programa, Prestacion, reached by programa_ref', () => {
    expect(order('pedido-002').nodes.map((n) => n.id)).toEqual([
      '',
      `${programaDoc}#Programa/programa-beta`,
      `${programaDoc}#Prestación de Servicios/pedido-002`,
    ])
  })
})

/** Strips naming noise so two shelf copies of one procedure can be compared: frontmatter, banner, names. */
function normalize(text: string): string {
  return text
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .split('\n')
    .filter((line) => !line.startsWith('> This is an **iNNfo document**'))
    .map((line) =>
      line
        .replace(/Fiction|Poetry/g, '{{shelf_name}}')
        .replace(/fiction|poetry/g, '{{shelf_slug}}')
        .replace(/\bAda\b|\bGrace\b/g, '{{narrator}}')
        .trimEnd(),
    )
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

/** Fills the `{{slot:name}}` markers of a procedure body from the resolved bindings. */
function compose(body: string, bindings: Record<string, { value: JsonValue }>): string {
  return body.replace(/\{\{slot:([a-z_]+)\}\}/g, (_, name: string) => {
    const bound = bindings[name]
    if (!bound || typeof bound.value !== 'string')
      throw new Error(`slot ${name} is not bound to text`)
    return bound.value
  })
}

describe('one slotted draft_chapter_visuals equals both shelf copies', () => {
  const composed = (slug: keyof typeof VOLUMES) => {
    const { loaded, loadDiagnostics } = load(VOLUMES[slug])
    const result = resolveProcedures(loaded)
    const procedure = result.procedures.find((p) => p.def.id === 'draft-chapter-outline')
    if (!procedure) throw new Error('procedure not selected')
    const body = readFileSync(join(GOLD, procedure.def.doc), 'utf-8')
    return {
      text: normalize(compose(body, procedure.bindings)),
      procedure,
      result,
      loadDiagnostics,
    }
  }
  const expected = (slug: string) =>
    normalize(readFileSync(join(GOLD, '_expected', `${slug}.draft-chapter-outline.md`), 'utf-8'))

  it.each(Object.keys(VOLUMES))(
    '%s: composed text equals the existing copy modulo naming noise',
    (slug) => {
      expect(composed(slug as keyof typeof VOLUMES).text).toBe(expected(slug))
    },
  )

  it('both shelf share the single root definition and the composition raises no diagnostic', () => {
    const a = composed('poetry')
    const b = composed('fiction')
    expect(a.procedure.def).toEqual(b.procedure.def)
    expect(a.procedure.def.scope).toBe('')
    expect(a.procedure.def.doc).toBe('procedures/draft-chapter-outline_procedures_NN.md')
    for (const c of [a, b]) {
      expect(c.result.diagnostics).toEqual([])
      expect(c.loadDiagnostics).toEqual([])
    }
  })

  it('the two copies differ only where the fills differ', () => {
    expect(composed('poetry').text).not.toBe(composed('fiction').text)
    expect(Object.keys(composed('poetry').procedure.bindings)).toEqual([
      'narrator_persona',
      'chapter_structure',
      'tools_invocation',
    ])
  })

  it('names the shelf marker as the supplier of each slot', () => {
    const { procedure } = composed('fiction')
    for (const binding of Object.values(procedure.bindings)) {
      expect(binding.from.scope).toBe('shelves/fiction')
    }
  })
})
