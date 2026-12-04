import { describe, it, expect } from 'vitest'
import { validateFormatContent } from '../src/validator/content'

/**
 * `blueprint_version` must agree with the version token `parent_spec.name` carries.
 *
 * Measured on 4 126 level-3 models across the maintainer's workspaces: `parent_spec.name`
 * and `parent_spec.url` never disagree (0 of 4 120), while `blueprint_version` contradicts
 * the name in 130 models and is absent in 1 990. The worst case is `procedures`, where 84
 * models carry `V_0-32-6` or `V_0-37-2` — versions that belong to `coNNtent`, not to
 * `procedures` at all. The resolvers read `parent_spec.name`, so the stale field is inert
 * today; it is a trap for the next reader, and that is what this check surfaces.
 */
const doc = (fields: string): string =>
  ['---', 'level: 3', 'knowledge_version: "V_0-1-0"', fields, '---', '', '# NN Book', ''].join('\n')

const check = (fields: string) =>
  validateFormatContent(doc(fields), 'book_TestLab_NN.md').checks.find(
    (c) => c.id === 'fm-blueprint-version-matches-parent',
  )

describe('blueprint_version agrees with parent_spec.name', () => {
  it('passes when both carry the same version token', () => {
    const found = check(
      [
        'parent_spec:',
        '  name: "TestLab_V_0-14-1"',
        '  url: "specs/bluepriNNts/TestLab/spec_NN.md"',
        'blueprint_version: "V_0-14-1"',
      ].join('\n'),
    )
    expect(found?.passed).toBe(true)
  })

  it('passes when blueprint_version is absent: silence is not disagreement', () => {
    const found = check(
      [
        'parent_spec:',
        '  name: "TestLab_V_0-14-1"',
        '  url: "specs/bluepriNNts/TestLab/spec_NN.md"',
      ].join('\n'),
    )
    expect(found?.passed).toBe(true)
    expect(found?.severity).toBe('warning')
  })

  it('warns when blueprint_version names a different version', () => {
    const found = check(
      [
        'parent_spec:',
        '  name: "procedures_V_0-9-0"',
        '  url: "specs/bluepriNNts/procedures/spec_NN.md"',
        'blueprint_version: "V_0-32-6"',
      ].join('\n'),
    )
    expect(found?.passed).toBe(false)
    // A warning, never an error: the resolvers read parent_spec.name, so the model still
    // works. The finding names both values and the one to keep.
    expect(found?.severity).toBe('warning')
    expect(found?.message).toContain('V_0-32-6')
    expect(found?.message).toContain('V_0-9-0')
  })

  it('does not judge an unversioned parent_spec.name', () => {
    const found = check(
      [
        'parent_spec:',
        '  name: "TestLab"',
        '  url: "specs/bluepriNNts/TestLab/spec_NN.md"',
        'blueprint_version: "V_0-14-1"',
      ].join('\n'),
    )
    expect(found?.passed).toBe(true)
  })

  it('says nothing on a level-2 document', () => {
    const level2 = [
      '---',
      'level: 2',
      'blueprint_version: "V_0-9-0"',
      '---',
      '',
      '# NN x',
      '',
    ].join('\n')
    const found = validateFormatContent(level2, 'procedures_NN.md').checks.find(
      (c) => c.id === 'fm-blueprint-version-matches-parent',
    )
    expect(found).toBeUndefined()
  })
})
