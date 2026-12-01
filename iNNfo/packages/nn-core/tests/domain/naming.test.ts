import { describe, it, expect } from 'vitest'
import { checkInstanceName, instanceFileName, roleOf } from '../../src/naming/contract'

describe('instance model file name (nn-naming-contract)', () => {
  it('derives the stem from the folder slug, never from the parent', () => {
    const file = instanceFileName('dune', 'TestLab')
    expect(file).toBe('dune_TestLab_NN.md')
    expect(file).not.toContain('fiction')
  })

  it('does not repeat the suffix when the slug already ends with the bluepriNNt name', () => {
    expect(instanceFileName('TestLab', 'TestLab')).toBe('TestLab_NN.md')
    expect(instanceFileName('my_TestLab', 'TestLab')).toBe('my_TestLab_NN.md')
  })

  it('accepts equal stems in different folders', () => {
    const a = 'shelves/fiction/books/intro/intro_TestLab_NN.md'
    const b = 'shelves/poetry/books/intro/intro_TestLab_NN.md'
    expect(checkInstanceName(a, 'intro', 'TestLab')).toBeNull()
    expect(checkInstanceName(b, 'intro', 'TestLab')).toBeNull()
  })

  it('names the expected file when the stem derives from another slug', () => {
    const path = 'shelves/s/books/dune/intro_TestLab_NN.md'
    expect(checkInstanceName(path, 'dune', 'TestLab')).toEqual({
      expected: 'dune_TestLab_NN.md',
    })
  })

  it('compares the bluepriNNt suffix case-insensitively', () => {
    expect(checkInstanceName('a/intro_TESTLAB_NN.md', 'intro', 'TestLab')).toBeNull()
  })

  it('gives the same role to the same bytes at two paths (placement is not role)', () => {
    const compact = roleOf({
      path: 'kNNowledge/intro_TestLab_NN.md',
      parentSpecName: 'TestLab_V_0-15-0',
    })
    const instance = roleOf({
      path: 'shelves/x/books/intro/intro_TestLab_NN.md',
      parentSpecName: 'TestLab_V_0-15-0',
    })
    expect(compact).toBe('knowledge')
    expect(instance).toBe('knowledge')
  })
})
