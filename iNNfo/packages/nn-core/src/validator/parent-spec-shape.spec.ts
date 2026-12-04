import { describe, it, expect } from 'vitest'
import { validateFormatContent } from './content.js'

function run(name: string, declared?: string) {
  const fm = [
    'level: 3',
    'parent_spec:',
    `  name: "${name}"`,
    '  url: "https://example.com/spec_NN.md"',
    'knowledge_version: "V_0-1-0"',
    ...(declared ? [`blueprint_version: "${declared}"`] : []),
    'title: "Probe"',
  ].join('\n')
  return validateFormatContent(`---\n${fm}\n---\n\n# NN index\n`, 'probe_NN.md')
}

const has = (report: ReturnType<typeof run>, id: string) =>
  report.checks.some((c) => c.id === id)

describe('parent_spec.name shape (iNNfo V_0-10-0)', () => {
  it('reports the canonical bare name as an informational check', () => {
    const r = run('procedures')
    expect(has(r, 'fm-parent-spec-bare-name')).toBe(true)
    expect(r.checks.find((c) => c.id === 'fm-parent-spec-bare-name')?.severity).toBe('info')
  })

  it('still warns when a versioned name disagrees with blueprint_version', () => {
    const r = run('procedures_V_0-9-0', 'V_0-10-0')
    const check = r.checks.find((c) => c.id === 'fm-blueprint-version-matches-parent')
    expect(check?.passed).toBe(false)
  })

  it('accepts a versioned name that agrees with blueprint_version (legacy tolerated)', () => {
    const r = run('procedures_V_0-9-0', 'V_0-9-0')
    expect(r.checks.find((c) => c.id === 'fm-blueprint-version-matches-parent')?.passed).toBe(true)
    expect(has(r, 'fm-parent-spec-bare-name')).toBe(false)
  })
})
