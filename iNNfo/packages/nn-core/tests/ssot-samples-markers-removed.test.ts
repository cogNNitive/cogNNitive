import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const REPO_ROOT = path.resolve(__dirname, '../../../..')
const SHIPPED_SAMPLES = [
  path.join(REPO_ROOT, 'test', '_samples_nn', 'kNNowledge', 'Ghostbusters_procedures_NN.md'),
  path.join(
    REPO_ROOT,
    'test',
    'fixtures',
    'testlab',
    'kNNowledge',
    'TestLab_coverage_TestLab_NN.md',
  ),
]

describe('Shipped sample and TestLab fixtures hold no removed markers', () => {
  it('asserts none of the shipped samples declare an item-markers matrix', () => {
    for (const samplePath of SHIPPED_SAMPLES) {
      const content = fs.readFileSync(samplePath, 'utf8')
      expect(content).not.toMatch(/# NN matrices:\s*item-markers matrix/i)
    }
  })

  it('asserts none of the shipped samples mention removed evaluative marker names', () => {
    for (const samplePath of SHIPPED_SAMPLES) {
      const content = fs.readFileSync(samplePath, 'utf8')
      expect(content).not.toMatch(/(?:importance|completion|certainty|rating)::\s*/)
      expect(content).not.toMatch(/(?:is_variable|is_formula|is_derived)::\s*/)
    }
  })
})
