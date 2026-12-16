import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateBlueprintAgainstMetaschema } from '../../src/index.js'
import { findCanonicalBlueprint } from '../../src/schema/canonical-registry.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../../..')
const specPath = join(root, 'iNNfo', 'specs', 'bluepriNNts', 'users', 'spec_NN.md')

describe('users core bluepriNNt', () => {
  it('validates against the iNNfo version it pins with no diagnostic', () => {
    const content = readFileSync(specPath, 'utf8')
    const l1 = readFileSync(join(root, 'iNNfo', 'specs', 'iNNfo_V_0-9-0_NN.md'), 'utf8')
    expect(content).toContain('name: "iNNfo_V_0-9-0"')
    expect(validateBlueprintAgainstMetaschema(content, l1)).toEqual([])
  })

  it('resolves offline from the canonical registry by name and by URL', () => {
    expect(findCanonicalBlueprint('users')?.name).toBe('users')
    expect(
      findCanonicalBlueprint(
        'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/users/spec_NN.md',
      )?.specContent,
    ).toBe(readFileSync(specPath, 'utf8'))
  })
})
