#!/usr/bin/env node

/**
 * scripts/sync-samples.test.mjs
 *
 * Unit tests for scripts/sync-samples.mjs.
 */

import assert from 'node:assert'
import { syncSamples, SAMPLE_MAPPINGS } from './sync-samples.mjs'

async function runTests() {
  console.log('Running sync-samples unit tests...')

  // Test 1: Live repository check passes with zero drift
  {
    const res = syncSamples({ check: true })
    assert.strictEqual(
      res.ok,
      true,
      `Expected zero drift on live repo, got errors: ${res.errors.join(', ')}`,
    )
    console.log('✔ Live repository check passes with zero drift')
  }

  // Test 2: Mapping definitions are complete and non-empty
  {
    assert.ok(
      SAMPLE_MAPPINGS.length >= 1,
      'Expected at least 1 canonical core template sample mapping',
    )
    for (const m of SAMPLE_MAPPINGS) {
      assert.ok(m.source.endsWith('_NN.md'), `Source ${m.source} should end with _NN.md`)
      assert.ok(m.target.includes('samples'), `Target ${m.target} should be in a samples directory`)
    }
    console.log('✔ All sample mappings are valid')
  }

  console.log('\nAll sync-samples unit tests passed! 🎉')
}

runTests().catch((err) => {
  console.error(err)
  process.exit(1)
})
