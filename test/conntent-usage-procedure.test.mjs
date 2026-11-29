import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { openSession } from './helpers/nn-mcp-session.mjs'

const dir = 'bluepriNNts/coNNtent/procedures'
const usage = `${dir}/usage_procedures_NN.md`

/** The six workflows the usage guide calls, each a procedure document of its own. */
const workflows = {
  'set-up-the-domain': 'Set up the Domain',
  'define-a-frame': 'Define a Frame',
  'define-a-character': 'Define a Character',
  'create-a-series': 'Create a Series',
  'plan-an-episode': 'Plan an Episode',
  'produce-an-episode': 'Produce an Episode',
}

/** A procedure's document is its id with underscores: `create-a-series` -> `create_a_series_procedures_NN.md`. */
const fileOf = (id) => `${id.replaceAll('-', '_')}_procedures_NN.md`

const procedures = Object.fromEntries([
  ['usage_procedures_NN.md', usage],
  ...Object.keys(workflows).map((id) => [fileOf(id), `${dir}/${fileOf(id)}`]),
])

test(
  'only Produce an Episode declares the one slot its engine commands fill',
  { timeout: 120_000 },
  async () => {
    const session = await openSession({ procedures })
    try {
      // Scoped listing: bound to the server domain root, so no `domain` argument.
      const listing = await session.call('list_blueprint_procedures', {
        domain: undefined,
        path: '.',
      })
      assert.equal(listing.ok, true, JSON.stringify(listing))
      const byId = Object.fromEntries(listing.procedures.map((p) => [p.id, p]))
      for (const entry of listing.procedures) assert.deepEqual(entry.warnings, [], entry.id)
      // `{episode}` is the only value a run knows before it starts: Produce an Episode's engine
      // commands carry it. Voice names, samples and languages are chosen inside the run, once
      // per language, so they are never run parameters.
      assert.deepEqual(
        byId['produce-an-episode'].slots.map(({ name, kind, required }) => ({
          name,
          kind,
          required,
        })),
        [{ name: 'episode', kind: 'value', required: false }],
      )
      for (const id of Object.keys(workflows).filter((id) => id !== 'produce-an-episode'))
        assert.deepEqual(byId[id].slots, [], `${id} declares a slot`)
    } finally {
      await session.close()
    }
  },
)

test(
  'the usage guide and each of its six workflows start on their own',
  { timeout: 180_000 },
  async () => {
    const session = await openSession({ procedures })
    try {
      // The guide is one procedure: six steps, each calling one workflow document.
      const guide = await session.call('procedure_start', { procedure: 'usage' })
      assert.equal(guide.ok, true, JSON.stringify(guide))
      const guideState = await session.call('procedure_state', { run: guide.run })
      assert.equal(Object.keys(guideState.state.steps).length, 6)

      // A sub-procedure is a document, never `usage@<slug>`.
      const old = await session.call('procedure_start', { procedure: 'usage@create-a-series' })
      assert.equal(old.code, 'PROCEDURE_NOT_FOUND', JSON.stringify(old))

      // Only Produce an Episode runs on an episode the person names before it starts.
      const missing = await session.call('procedure_start', { procedure: 'produce-an-episode' })
      assert.equal(missing.code, 'MISSING_REQUIRED_SLOT', JSON.stringify(missing))
      assert.deepEqual(missing.missing, ['episode'])

      const stepsOf = {}
      for (const id of Object.keys(workflows)) {
        const params = id === 'produce-an-episode' ? { episode: 'series/s1/episodes/e1' } : {}
        const started = await session.call('procedure_start', { procedure: id, params })
        assert.equal(started.ok, true, `${id}: ${JSON.stringify(started)}`)
        assert.match(started.run, new RegExp(`^${id}-`))
        const state = await session.call('procedure_state', { run: started.run })
        assert.equal(state.ok, true, `${id}: ${JSON.stringify(state)}`)
        stepsOf[id] = Object.keys(state.state.steps)
        assert.ok(stepsOf[id].length > 1, `${id} has no steps of its own`)
      }
      // A run holds its own workflow only: no step of a sibling leaks into it.
      const seen = new Map()
      for (const [id, steps] of Object.entries(stepsOf))
        for (const step of steps) {
          assert.equal(seen.get(step) ?? id, id, `${step} is in ${seen.get(step)} and ${id}`)
          seen.set(step, id)
        }
    } finally {
      await session.close()
    }
  },
)

test('coNNtent usage guidance is readable UTF-8', async () => {
  const text = await readFile(new URL(`../iNNfo/specs/${usage}`, import.meta.url), 'utf8')
  // A double-encoded em dash (`â€”`) is what a cp1252 round trip leaves behind.
  assert.ok(!text.includes('â€'), 'mojibake in the usage guidance')
  assert.match(text, /^Covers the walk from an empty folder to a delivered episode/m)
  // The guide still states that delivery is not a procedure of its own.
  assert.match(text, /delivery is the automatic last stage of Produce an Episode/)
})
