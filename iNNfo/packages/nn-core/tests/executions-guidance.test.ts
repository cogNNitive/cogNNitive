import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseKnowledge, validateKnowledge } from '../src/index.js'

// UP-19: every domaiNN installs `executions`, so a guidance gap in it is a warning on every
// clean domain, forever. The engine-owned bluepriNNt documents its own Concepts.
const EXECUTIONS = readFileSync(
  fileURLToPath(new URL('../../../specs/bluepriNNts/executions/spec_NN.md', import.meta.url)),
  'utf8',
)

const MODEL = [
  '---',
  'level: 3',
  'title: "Run"',
  'knowledge_version: "V_0-1-0"',
  'parent_spec:',
  '  name: "executions"',
  '  url: "https://example.com/executions/spec_NN.md"',
  '---',
  '',
].join('\n')

describe('executions bluepriNNt guidance', () => {
  it('documents every one of its Concepts, so a clean domain emits no guidance warning', () => {
    const result = validateKnowledge(
      parseKnowledge(MODEL),
      parseKnowledge(EXECUTIONS) as never,
      null,
    )
    const warning = result.warnings.find((w) => w.code === 'PARENT_CONCEPT_GUIDANCE_INCOMPLETE')
    expect(warning?.message).toBeUndefined()
  })
})
