import { describe, it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findCanonicalBlueprint } from '../../src/index.js'
import { validateBlueprint } from '../../src/changeset/engine/validate.js'

const INNFO_V11_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-11-0_NN.md'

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

describe('validate_blueprint — Concept Extension & specializes removal (iNNfo V_0-11-0)', () => {
  it('validates a composite Concept Extension and reports forbidden properties, specializes removal, and empty-closure targets', async () => {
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
})
