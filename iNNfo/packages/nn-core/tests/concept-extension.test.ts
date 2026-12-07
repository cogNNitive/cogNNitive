import { describe, it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  CONCEPT_EXTENSION,
  extractBlueprintSchemaFromContent,
  extractMetaschema,
  findCanonicalBlueprint,
  parseKnowledge,
  resolveBlueprintSchema,
  validateBlueprintAgainstMetaschema,
  validateKnowledge,
} from '../src/index.js'
import { validateBlueprint } from '../src/changeset/engine/validate.js'
import { resolveConsoleSchema } from '../src/console/schema-resolution.js'
import type { SpecDocument } from '../src/types/index.js'

const INNFO_V11_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-11-0_NN.md'
const INNFO_V10_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-10-0_NN.md'

const BANDS_SPEC = `---
spec_version: "V_0-11-0"
spec_url: "https://example.test/bands/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-11-0"
  url: "${INNFO_V11_URL}"
title: "Bands"
blueprint_name: "bands"
blueprint_version: "V_0-1-0"
---

> [!NOTE]
> Bands bluepriNNt.

# NN index

* [[Band]]
* [[Album]]

# NN Concept Definition

## NN Concept Definition: Band
slug:: band
icon:: music
type:: list
storage:: distributed
placement:: "bands/{slug}/"

## NN Concept Definition: Album
slug:: album
type:: list

# NN Field Definition

## NN Field Definition: name
slug:: name
concept:: Band
type:: string

## NN Field Definition: formed
slug:: formed
concept:: Band
type:: number
`

const ROCK_BANDS_SPEC = `---
spec_version: "V_0-11-0"
spec_url: "https://example.test/rock-bands/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-11-0"
  url: "${INNFO_V11_URL}"
title: "Rock Bands"
blueprint_name: "rock-bands"
blueprint_version: "V_0-1-0"
includes:
  - name: "bands"
    url: "https://example.test/bands/spec_NN.md"
---

> [!NOTE]
> Rock bands composite bluepriNNt.

# NN Concept Extension

## NN Concept Extension: Band
slug:: band

# NN Field Definition

## NN Field Definition: subgenre
slug:: subgenre
concept:: Band
type:: string

## NN Field Definition: decade
slug:: decade
concept:: Band
type:: number
`

const PUNK_BANDS_SPEC = `---
spec_version: "V_0-11-0"
spec_url: "https://example.test/punk-bands/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-11-0"
  url: "${INNFO_V11_URL}"
title: "Punk Bands"
blueprint_name: "punk-bands"
blueprint_version: "V_0-1-0"
includes:
  - name: "bands"
    url: "https://example.test/bands/spec_NN.md"
---

> [!NOTE]
> Punk bands composite bluepriNNt.

# NN Concept Extension

## NN Concept Extension: Band
slug:: band

# NN Field Definition

## NN Field Definition: diy
slug:: diy
concept:: Band
type:: boolean
`

const METAL_BANDS_SPEC = `---
spec_version: "V_0-11-0"
spec_url: "https://example.test/metal-bands/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-11-0"
  url: "${INNFO_V11_URL}"
title: "Metal Bands"
blueprint_name: "metal-bands"
blueprint_version: "V_0-1-0"
includes:
  - name: "rock-bands"
    url: "https://example.test/rock-bands/spec_NN.md"
---

> [!NOTE]
> Metal bands composite bluepriNNt.

# NN Concept Extension

## NN Concept Extension: Band
slug:: band

# NN Field Definition

## NN Field Definition: tuning
slug:: tuning
concept:: Band
type:: string
`

function makeResolver(entries: Record<string, string>) {
  const byLower = new Map(Object.entries(entries).map(([k, v]) => [k.toLowerCase(), v]))
  return (ref: { name: string; url: string }) => byLower.get(ref.name.toLowerCase()) ?? null
}

function asSpecDoc(rawContent: string): SpecDocument {
  const parsed = parseKnowledge(rawContent)
  return {
    name: String(parsed.frontmatter.blueprint_name ?? parsed.frontmatter.title ?? 'spec'),
    level: 2,
    frontmatter: parsed.frontmatter,
    rawContent,
  }
}

describe('Concept Extension (iNNfo V_0-11-0)', () => {
  it('exports CONCEPT_EXTENSION and resolves iNNfo_V_0-11-0 from canonical registry', () => {
    expect(CONCEPT_EXTENSION).toBe('Concept Extension')
    const entry = findCanonicalBlueprint(INNFO_V11_URL)
    expect(entry).not.toBeNull()
    expect(entry?.version).toBe('V_0-11-0')

    const meta = extractMetaschema(entry!.specContent)!
    expect(meta).toContain('## NN Concept Definition: Concept Extension')
    const asTemplate = ['---', 'level: 2', 'title: Metaschema', '---', '', meta, ''].join('\n')
    const selfDiags = validateBlueprintAgainstMetaschema(asTemplate, entry!.specContent)
    expect(selfDiags.filter((d) => d.severity === 'error')).toEqual([])
  })

  it('Scenario 1: rock-bands extends Band with subgenre and decade and preserves storage/icon', () => {
    const { schema, errors } = resolveBlueprintSchema(
      ROCK_BANDS_SPEC,
      makeResolver({ bands: BANDS_SPEC }),
    )
    expect(errors).toEqual([])
    const band = schema.concepts.find((c) => c.name === 'Band')!
    expect(band).toBeDefined()
    expect(band.icon).toBe('music')
    expect(band.storage).toEqual({ mode: 'distributed', placement: 'bands/{slug}/' })
    expect(band.fields?.map((f) => f.name)).toEqual(['name', 'formed', 'subgenre', 'decade'])
  })

  it('Scenario 2: targeting a Concept outside the includes closure reports EXTENSION_TARGET_UNKNOWN', () => {
    const bad = ROCK_BANDS_SPEC.replace(
      '## NN Concept Extension: Band',
      '## NN Concept Extension: Venue',
    ).replace(/concept:: Band/g, 'concept:: Venue')
    const { errors } = resolveBlueprintSchema(bad, makeResolver({ bands: BANDS_SPEC }))
    expect(
      errors.some(
        (e) =>
          e.severity === 'error' &&
          e.code === 'EXTENSION_TARGET_UNKNOWN' &&
          e.message.includes('Venue'),
      ),
    ).toBe(true)
  })

  it('Scenario 2b: extending a Concept declared locally in the same blueprint reports EXTENSION_TARGET_UNKNOWN', () => {
    const selfExt = `---
level: 2
title: "Self Ext"
parent_spec:
  name: "iNNfo_V_0-11-0"
  url: "${INNFO_V11_URL}"
---

# NN Concept Definition

## NN Concept Definition: Venue
type:: list

# NN Concept Extension

## NN Concept Extension: Venue
slug:: venue

# NN Field Definition

## NN Field Definition: capacity
concept:: Venue
type:: number
`
    const { errors } = resolveBlueprintSchema(selfExt)
    expect(
      errors.some(
        (e) =>
          e.severity === 'error' &&
          e.code === 'EXTENSION_TARGET_UNKNOWN' &&
          e.message.includes('Venue'),
      ),
    ).toBe(true)
  })

  it('Scenario 3: any property other than slug on Concept Extension reports EXTENSION_PROPERTY_FORBIDDEN', () => {
    const withIcon = ROCK_BANDS_SPEC.replace(
      '## NN Concept Extension: Band\nslug:: band',
      '## NN Concept Extension: Band\nslug:: band\nicon:: guitar',
    )
    const { errors } = resolveBlueprintSchema(withIcon, makeResolver({ bands: BANDS_SPEC }))
    const forbidden = errors.find(
      (e) => e.severity === 'error' && e.code === 'EXTENSION_PROPERTY_FORBIDDEN',
    )
    expect(forbidden).toBeDefined()
    expect(forbidden?.message).toContain('Band')
    expect(forbidden?.message).toContain('icon')

    const v11 = findCanonicalBlueprint(INNFO_V11_URL)!.specContent
    const metaDiags = validateBlueprintAgainstMetaschema(withIcon, v11)
    expect(
      metaDiags.some(
        (d) =>
          d.severity === 'error' &&
          d.code === 'EXTENSION_PROPERTY_FORBIDDEN' &&
          d.message.includes('Band') &&
          d.message.includes('icon'),
      ),
    ).toBe(true)
  })

  it('Scenario 4a: redeclaring an upstream field with a different type reports EXTENSION_FIELD_COLLISION naming both sources and offering two resolutions', () => {
    const shadow = ROCK_BANDS_SPEC.replace(
      '## NN Field Definition: subgenre\nslug:: subgenre\nconcept:: Band\ntype:: string',
      '## NN Field Definition: name\nslug:: name\nconcept:: Band\ntype:: markdown_inline',
    )
    const { errors } = resolveBlueprintSchema(shadow, makeResolver({ bands: BANDS_SPEC }))
    const col = errors.find((e) => e.severity === 'error' && e.code === 'EXTENSION_FIELD_COLLISION')
    expect(col).toBeDefined()
    expect(col?.message).toContain('name')
    expect(col?.message).toContain('Bands')
    expect(col?.message).toContain('Rock Bands')
    expect(col?.message.toLowerCase()).toContain('rename')
    expect(col?.message.toLowerCase()).toContain('drop')
  })

  it('Scenario 4b: two composites extending the same field always report EXTENSION_FIELD_COLLISION (even when identical)', () => {
    const punkAlsoSubgenre = PUNK_BANDS_SPEC.replace(
      '## NN Field Definition: diy\nslug:: diy\nconcept:: Band\ntype:: boolean',
      '## NN Field Definition: subgenre\nslug:: subgenre\nconcept:: Band\ntype:: string',
    )
    const festival = `---
level: 2
title: "Festival"
parent_spec:
  name: "iNNfo_V_0-11-0"
  url: "${INNFO_V11_URL}"
includes:
  - name: "rock-bands"
    url: "https://example.test/rock-bands/spec_NN.md"
  - name: "punk-bands"
    url: "https://example.test/punk-bands/spec_NN.md"
---

# NN Concept Definition

## NN Concept Definition: Stage
type:: list
`
    const { errors } = resolveBlueprintSchema(
      festival,
      makeResolver({
        bands: BANDS_SPEC,
        'rock-bands': ROCK_BANDS_SPEC,
        'punk-bands': punkAlsoSubgenre,
      }),
    )
    const col = errors.find((e) => e.severity === 'error' && e.code === 'EXTENSION_FIELD_COLLISION')
    expect(col).toBeDefined()
    expect(col?.message).toContain('subgenre')
    expect(col?.message).toContain('Rock Bands')
    expect(col?.message).toContain('Punk Bands')
  })

  it('Scenario 5: upstream update adding an identical field merges and emits EXTENSION_FIELD_REDUNDANT at info severity', () => {
    const bandsV2 =
      BANDS_SPEC +
      `
## NN Field Definition: decade
slug:: decade
concept:: Band
type:: number
`
    const { schema, errors } = resolveBlueprintSchema(
      ROCK_BANDS_SPEC,
      makeResolver({ bands: bandsV2 }),
    )
    expect(errors.filter((e) => e.severity === 'error')).toEqual([])
    const redundant = errors.find(
      (e) => e.severity === 'info' && e.code === 'EXTENSION_FIELD_REDUNDANT',
    )
    expect(redundant).toBeDefined()
    expect(redundant?.message).toContain('decade')
    expect(redundant?.message).toContain('Rock Bands')
    const band = schema.concepts.find((c) => c.name === 'Band')!
    expect(band.fields?.filter((f) => f.name === 'decade')).toHaveLength(1)
  })

  it('Scenario 5b: upstream update adding a differing decade emits EXTENSION_FIELD_COLLISION with both resolutions', () => {
    const bandsV2 =
      BANDS_SPEC +
      `
## NN Field Definition: decade
slug:: decade
concept:: Band
type:: select
options:: [60s, 70s, 80s]
`
    const { errors } = resolveBlueprintSchema(ROCK_BANDS_SPEC, makeResolver({ bands: bandsV2 }))
    const col = errors.find((e) => e.severity === 'error' && e.code === 'EXTENSION_FIELD_COLLISION')
    expect(col).toBeDefined()
    expect(col?.message).toContain('decade')
    expect(col?.message).toContain('Bands')
    expect(col?.message).toContain('Rock Bands')
    expect((col?.meta as { resolutions?: string[] } | undefined)?.resolutions).toHaveLength(2)
  })

  it('Scenario 6: extensions compose transitively and sibling non-colliding extensions share the same base Concept cleanly', () => {
    const resolver = makeResolver({
      bands: BANDS_SPEC,
      'rock-bands': ROCK_BANDS_SPEC,
      'punk-bands': PUNK_BANDS_SPEC,
    })
    const transitive = resolveBlueprintSchema(METAL_BANDS_SPEC, resolver)
    expect(transitive.errors).toEqual([])
    const metalBand = transitive.schema.concepts.find((c) => c.name === 'Band')!
    expect(metalBand.fields?.map((f) => f.name)).toEqual([
      'name',
      'formed',
      'subgenre',
      'decade',
      'tuning',
    ])

    const festival = `---
level: 2
title: "Festival"
parent_spec:
  name: "iNNfo_V_0-11-0"
  url: "${INNFO_V11_URL}"
includes:
  - name: "rock-bands"
    url: "https://example.test/rock-bands/spec_NN.md"
  - name: "punk-bands"
    url: "https://example.test/punk-bands/spec_NN.md"
---
`
    const sibling = resolveBlueprintSchema(festival, resolver)
    expect(sibling.errors).toEqual([])
    const festBand = sibling.schema.concepts.find((c) => c.name === 'Band')!
    expect(festBand.fields?.map((f) => f.name)).toEqual([
      'name',
      'formed',
      'subgenre',
      'decade',
      'diy',
    ])
  })

  it('Scenario 7 & 8 (Q2): upstream L3 validation ignores unknown extension fields silently (no error, no warning)', () => {
    const model = parseKnowledge(`---
spec_version: "V_0-11-0"
level: 3
parent_spec:
  name: "bands"
  url: "https://example.test/bands/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "The Clash"
---

# NN Band

## NN Band: The Clash
slug:: the-clash
name:: The Clash
formed:: 1976
subgenre:: punk
`)
    const res = validateKnowledge(model, asSpecDoc(BANDS_SPEC), null)
    expect(res.valid).toBe(true)
    expect(res.errors).toEqual([])
    expect(res.warnings.filter((w) => w.message.includes('subgenre'))).toEqual([])

    // Explicit opt-in for nn-update repin-risk inspection still surfaces undeclared properties
    const strictRes = validateKnowledge(model, asSpecDoc(BANDS_SPEC), null, {
      unknownProperty: 'warning',
    })
    expect(strictRes.valid).toBe(true)
    expect(strictRes.warnings.some((w) => w.message.includes('subgenre'))).toBe(true)
  })

  it('Scenario 9 (Q3): extension field with array or * target reports EXTENSION_FIELD_TARGET_AMBIGUOUS', () => {
    const arrTarget = ROCK_BANDS_SPEC.replace('concept:: Band', 'concept:: [Band, Album]')
    const resArr = resolveBlueprintSchema(arrTarget, makeResolver({ bands: BANDS_SPEC }))
    expect(
      resArr.errors.some(
        (e) =>
          e.severity === 'error' &&
          e.code === 'EXTENSION_FIELD_TARGET_AMBIGUOUS' &&
          e.message.includes('subgenre'),
      ),
    ).toBe(true)

    const starTarget = ROCK_BANDS_SPEC.replace('concept:: Band', 'concept:: *')
    const resStar = resolveBlueprintSchema(starTarget, makeResolver({ bands: BANDS_SPEC }))
    expect(
      resStar.errors.some(
        (e) =>
          e.severity === 'error' &&
          e.code === 'EXTENSION_FIELD_TARGET_AMBIGUOUS' &&
          e.message.includes('subgenre'),
      ),
    ).toBe(true)
  })

  it('Scenario 10 (Q1): specializes in frontmatter errors with SPECIALIZES_REMOVED on V_0-11-0+ and stays allowed on V_0-10-0', () => {
    const v11 = findCanonicalBlueprint(INNFO_V11_URL)!.specContent
    const v10 = findCanonicalBlueprint(INNFO_V10_URL)!.specContent

    const bpV11 = `---
level: 2
title: "Legacy Spec"
parent_spec:
  name: "iNNfo_V_0-11-0"
  url: "${INNFO_V11_URL}"
specializes: "bands"
---

# NN Concept Definition

## NN Concept Definition: Venue
type:: list
`
    const diagsV11 = validateBlueprintAgainstMetaschema(bpV11, v11)
    expect(diagsV11.some((d) => d.severity === 'error' && d.code === 'SPECIALIZES_REMOVED')).toBe(
      true,
    )

    const bpV10 = bpV11
      .replace('iNNfo_V_0-11-0', 'iNNfo_V_0-10-0')
      .replace(INNFO_V11_URL, INNFO_V10_URL)
    const diagsV10 = validateBlueprintAgainstMetaschema(bpV10, v10)
    expect(diagsV10.some((d) => d.code === 'SPECIALIZES_REMOVED')).toBe(false)
  })

  it('Scenario 11: validateBlueprint runs end-to-end on disk for valid and invalid Concept Extensions', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nn-ce-'))
    try {
      mkdirSync(join(dir, 'specs', 'bluepriNNts', 'bands'), { recursive: true })
      mkdirSync(join(dir, 'specs', 'bluepriNNts', 'rock-bands'), { recursive: true })
      writeFileSync(
        join(dir, 'specs', 'defiNNition_V_0-1-0_NN.md'),
        findCanonicalBlueprint('defiNNition')!.specContent,
      )
      writeFileSync(
        join(dir, 'specs', 'iNNfo_V_0-11-0_NN.md'),
        findCanonicalBlueprint(INNFO_V11_URL)!.specContent,
      )
      writeFileSync(join(dir, 'specs', 'bluepriNNts', 'bands', 'spec_NN.md'), BANDS_SPEC)
      writeFileSync(join(dir, 'specs', 'bluepriNNts', 'rock-bands', 'spec_NN.md'), ROCK_BANDS_SPEC)

      const ok = await validateBlueprint(dir, undefined, ROCK_BANDS_SPEC)
      expect(ok.errors).toEqual([])
      expect(ok.valid).toBe(true)

      const withIcon = ROCK_BANDS_SPEC.replace(
        '## NN Concept Extension: Band\nslug:: band',
        '## NN Concept Extension: Band\nslug:: band\nicon:: guitar',
      )
      const badIcon = await validateBlueprint(dir, undefined, withIcon)
      expect(badIcon.valid).toBe(false)
      expect(badIcon.errors.filter((e) => e.code === 'EXTENSION_PROPERTY_FORBIDDEN')).toHaveLength(
        1,
      )

      const withSpecializes = ROCK_BANDS_SPEC.replace(
        'blueprint_version: "V_0-1-0"',
        'blueprint_version: "V_0-1-0"\nspecializes: "bands"',
      )
      const badSpec = await validateBlueprint(dir, undefined, withSpecializes)
      expect(badSpec.valid).toBe(false)
      expect(badSpec.errors.some((e) => e.code === 'SPECIALIZES_REMOVED')).toBe(true)

      const noIncludesExt = `---
level: 2
title: "Orphan Ext"
parent_spec:
  name: "iNNfo_V_0-11-0"
  url: "${INNFO_V11_URL}"
---

# NN Concept Extension

## NN Concept Extension: Venue
slug:: venue
`
      const badTarget = await validateBlueprint(dir, undefined, noIncludesExt)
      expect(badTarget.valid).toBe(false)
      expect(badTarget.errors.some((e) => e.code === 'EXTENSION_TARGET_UNKNOWN')).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('extractBlueprintSchemaFromContent surfaces conceptExtensions metadata', () => {
    const schema = extractBlueprintSchemaFromContent(ROCK_BANDS_SPEC)
    expect(schema.conceptExtensions).toHaveLength(1)
    expect(schema.conceptExtensions![0].concept).toBe('Band')
    expect(schema.conceptExtensions![0].fields.map((f) => f.name)).toEqual(['subgenre', 'decade'])
  })

  it('Scenario 4: extended instances keep Band identity, placement, and console schema fields', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nn-ce-console-'))
    try {
      mkdirSync(join(dir, 'specs', 'bluepriNNts', 'bands'), { recursive: true })
      mkdirSync(join(dir, 'specs', 'bluepriNNts', 'rock-bands'), { recursive: true })
      writeFileSync(join(dir, 'specs', 'bluepriNNts', 'bands', 'spec_NN.md'), BANDS_SPEC)
      writeFileSync(join(dir, 'specs', 'bluepriNNts', 'rock-bands', 'spec_NN.md'), ROCK_BANDS_SPEC)

      const resolved = await resolveConsoleSchema({
        rootDir: dir,
        parentName: 'rock-bands',
        parentUrl: 'specs/bluepriNNts/rock-bands/spec_NN.md',
      })
      expect(resolved.schemaSource).toBe('blueprint')
      const band = resolved.schema?.concepts.find((c) => c.name === 'Band')
      expect(band).toBeDefined()
      expect(band?.storage).toEqual({ mode: 'distributed', placement: 'bands/{slug}/' })
      expect(band?.fields?.map((f) => f.name)).toEqual(['name', 'formed', 'subgenre', 'decade'])

      const model = parseKnowledge(`---
spec_version: "V_0-11-0"
level: 3
parent_spec:
  name: "rock-bands"
  url: "specs/bluepriNNts/rock-bands/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "The Clash"
---

# NN Band

## NN Band: The Clash
slug:: the-clash
name:: The Clash
formed:: 1976
subgenre:: punk
decade:: 1970
`)
      const res = validateKnowledge(model, asSpecDoc(ROCK_BANDS_SPEC), null, {
        resolveInclude: makeResolver({ bands: BANDS_SPEC }),
      })
      expect(res.valid).toBe(true)
      expect(res.errors).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
