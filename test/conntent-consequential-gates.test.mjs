import assert from 'node:assert/strict'
import { test } from 'node:test'
import { openSession } from './helpers/nn-mcp-session.mjs'

// A decision gate whose two answers have different consequences is a branch, not a label.
// These four gates used to record their outcome and then walk the same single `next::` no
// matter which answer came back, so answering "not ok" was indistinguishable from "ok".
// Each test drives one gate through the shipped bundle over stdio, the public API only.
const dir = 'bluepriNNts/coNNtent/procedures'
const files = {
  createASeries: `${dir}/create_a_series_procedures_NN.md`,
  defineACharacter: `${dir}/define_a_character_procedures_NN.md`,
  configureCascade: `${dir}/configure_cascade_procedures_NN.md`,
}

const SERIES_CHAIN = [
  'choose-the-series-identity-and-language',
  'choose-the-host-character-and-the-frame',
  'define-the-scene-kinds',
  'write-the-chrome-for-each-language',
  'define-the-presets',
  'choose-the-gates-and-the-budgets',
  'deliver-the-series-proposal',
]
const CHARACTER_CHAIN = [
  'choose-the-character-name-and-level',
  'choose-a-voice-per-language',
  'clone-the-character-voices',
  'choose-the-appearance-defaults',
  'build-the-character-folder',
  'deliver-the-character-proposal',
]
const CASCADE_CHAIN = [
  'choose-the-parameter-and-its-scope',
  'locate-the-scope-document',
  'write-the-value-or-the-preset',
]

/** Drives a fresh run to `gate` by completing every step before it, then starts the gate. */
async function reachGate(session, { procedure, run, chain, gate }) {
  const ok = async (name, args) => {
    const result = await session.call(name, args)
    assert.equal(result.ok, true, JSON.stringify(result))
    return result
  }
  await ok('procedure_start', { procedure, run })
  for (const step of chain) {
    await ok('procedure_record', { run, action: 'start', step })
    await ok('procedure_record', { run, action: 'complete', step })
  }
  await ok('procedure_record', { run, action: 'start', step: gate })
}

const answer = (session, { run, gate, outcome, next }) =>
  session.call('procedure_record', {
    run,
    action: 'complete',
    step: gate,
    outcome,
    ...(next ? { next } : {}),
  })

/**
 * One gate, both answers, through the public API: the outcome picks the step, and the
 * branch it does not own cannot be forced.
 */
function gateTest({ name, from, chain, gate, good, bad, goodNext, badNext }) {
  test(name, { timeout: 120_000 }, async () => {
    const procedures = { [from.split('/').pop()]: from }
    const procedure = `procedures/${from.split('/').pop()}`

    const approved = await openSession({ procedures })
    try {
      await reachGate(approved, { procedure, run: `${gate}-good`, chain, gate })
      const done = await answer(approved, { run: `${gate}-good`, gate, outcome: good })
      assert.equal(done.ok, true, JSON.stringify(done))
      assert.equal(done.state.currentStep, goodNext, `"${good}" moves to its own step`)
    } finally {
      await approved.close()
    }

    const rejected = await openSession({ procedures })
    try {
      await reachGate(rejected, { procedure, run: `${gate}-bad`, chain, gate })
      const done = await answer(rejected, { run: `${gate}-bad`, gate, outcome: bad })
      assert.equal(done.ok, true, JSON.stringify(done))
      assert.equal(done.state.currentStep, badNext, `"${bad}" moves to its own step`)
      assert.equal(
        done.state.steps[goodNext].status,
        'pending',
        'the branch not taken is not walked: it stays pending while still reachable',
      )
      assert.notEqual(
        done.state.steps[goodNext].status,
        'done',
        'and it is certainly not recorded as done',
      )
    } finally {
      await rejected.close()
    }

    const forced = await openSession({ procedures })
    try {
      await reachGate(forced, { procedure, run: `${gate}-forced`, chain, gate })
      const refused = await answer(forced, {
        run: `${gate}-forced`,
        gate,
        outcome: bad,
        next: goodNext,
      })
      assert.equal(refused.code, 'INVALID_TRANSITION', JSON.stringify(refused))
    } finally {
      await forced.close()
    }
  })
}

gateTest({
  name: 'a rejected series proposal reworks it instead of running the dry run',
  from: files.createASeries,
  chain: SERIES_CHAIN,
  gate: 'approve-the-series-proposal',
  good: 'approve',
  bad: 'reject',
  goodNext: 'run-the-dry-run-test-episode',
  badNext: 'deliver-the-series-proposal',
})

gateTest({
  name: 'a rejected character proposal reworks it instead of completing the character',
  from: files.defineACharacter,
  chain: CHARACTER_CHAIN,
  gate: 'approve-the-character-proposal',
  good: 'approve',
  bad: 'reject',
  goodNext: 'complete-the-character',
  badNext: 'deliver-the-character-proposal',
})

gateTest({
  name: 'a rejected cascade change reworks it instead of checking values that were never written',
  from: files.configureCascade,
  chain: CASCADE_CHAIN,
  gate: 'approve-the-cascade-change',
  good: 'approve',
  bad: 'reject',
  goodNext: 'check-the-resolved-values',
  badNext: 'write-the-value-or-the-preset',
})

test(
  'a kept test episode finishes the series run; a discarded one goes back to the proposal',
  { timeout: 120_000 },
  async () => {
    const procedures = { 'create_a_series_procedures_NN.md': files.createASeries }
    const procedure = 'procedures/create_a_series_procedures_NN.md'
    const record = async (session, run, action, args = {}) => {
      const result = await session.call('procedure_record', { run, action, ...args })
      assert.equal(result.ok, true, JSON.stringify(result))
      return result
    }
    /** Walks the series up to the keep-or-discard gate, with its proposal approved. */
    const toTheGate = async (session, run) => {
      await reachGate(session, {
        procedure,
        run,
        chain: SERIES_CHAIN,
        gate: 'approve-the-series-proposal',
      })
      await record(session, run, 'complete', {
        step: 'approve-the-series-proposal',
        outcome: 'approve',
      })
      await record(session, run, 'start', { step: 'run-the-dry-run-test-episode' })
      await record(session, run, 'complete', { step: 'run-the-dry-run-test-episode' })
      await record(session, run, 'start', { step: 'keep-or-discard-the-test-episode' })
    }

    const keep = await openSession({ procedures })
    try {
      await toTheGate(keep, 'keep')
      const done = await answer(keep, {
        run: 'keep',
        gate: 'keep-or-discard-the-test-episode',
        outcome: 'keep',
      })
      assert.equal(done.state.currentStep, 'complete-the-series')
      await record(keep, 'keep', 'start', { step: 'complete-the-series' })
      const end = await record(keep, 'keep', 'complete', { step: 'complete-the-series' })
      assert.equal(end.state.currentStep, null, 'nothing follows a kept episode')
      assert.equal(
        end.state.steps['discard-the-test-episode'].status,
        'off_path',
        'a kept episode never discards',
      )
    } finally {
      await keep.close()
    }

    const discard = await openSession({ procedures })
    try {
      await toTheGate(discard, 'discard')
      const done = await answer(discard, {
        run: 'discard',
        gate: 'keep-or-discard-the-test-episode',
        outcome: 'discard',
      })
      assert.equal(done.state.currentStep, 'discard-the-test-episode')
      await record(discard, 'discard', 'start', { step: 'discard-the-test-episode' })
      const back = await record(discard, 'discard', 'complete', {
        step: 'discard-the-test-episode',
      })
      assert.equal(
        back.state.currentStep,
        'deliver-the-series-proposal',
        'the series goes back to its proposal, never forward',
      )
      assert.notEqual(
        back.state.steps['complete-the-series'].status,
        'done',
        'a discarded episode never completes the series',
      )
    } finally {
      await discard.close()
    }
  },
)
