import { describe, it, expect } from 'vitest'
import { buildDomainIndex } from '../../src/domain/index'
import type { DomainModelInput, StorageDeclarationsResolver } from '../../src/domain/types'
import { blueprintNameOf } from '../../src/naming/contract'
import type { ConceptStorage } from '../../src/schema/storage'

/**
 * The lifecycle field is the one the bluepriNNt declares, whatever its name: a domaiNN
 * whose root concept stores its value in `state` must be as terminal-aware as one that
 * stores it in `status`. Before this, every reader looked for the literal `status`, so a
 * set of closed procedure executions was invisible to the version checks.
 */

const RUN_TRANSITIONS = {
  '': ['open'],
  open: ['paused', 'completed', 'failed', 'cancelled'],
  paused: ['open', 'completed', 'failed', 'cancelled'],
  completed: [],
  failed: [],
  cancelled: [],
}

/** One distributed concept whose lifecycle field is called `state`. */
const RUNS: ReadonlyMap<string, ConceptStorage> = new Map<string, ConceptStorage>([
  [
    'Run',
    {
      mode: 'distributed',
      placement: 'executions/{slug}/',
      lifecycleField: 'state',
      lifecycleTransitions: RUN_TRANSITIONS,
    },
  ],
  // A nested concept with its own lifecycle under a different name: only the model's
  // ROOT concept decides the model's life, never a child row.
  [
    'Step',
    {
      mode: 'compact',
      lifecycleField: 'gate',
      lifecycleTransitions: { '': ['pending'], pending: ['done'], done: [] },
    },
  ],
])

const resolver: StorageDeclarationsResolver = ({ name }) =>
  blueprintNameOf(name).toLowerCase() === 'runs' ? RUNS : new Map()

const run = (slug: string, state: string): DomainModelInput => ({
  path: `executions/${slug}/${slug}_runs_NN.md`,
  frontmatter: { level: 3, parent_spec: { name: 'runs_V_0-1-0' } },
  elements: [
    { concept: 'Step', slug: 'solo' },
    { concept: 'Run', slug },
  ],
  statuses: { 'run.state': state, 'step.gate': 'pending' },
})

describe('the lifecycle field is declared, not named (lifecycle-field)', () => {
  it('reports a root value on a field that is not called status', () => {
    const index = buildDomainIndex([run('a', 'completed')], resolver)
    expect(index.byId('a')?.lifecycle).toEqual({
      field: 'state',
      value: 'completed',
      terminal: true,
    })
  })

  it('treats a value with outgoing edges as working, not terminal', () => {
    const index = buildDomainIndex([run('b', 'open')], resolver)
    expect(index.byId('b')?.lifecycle).toEqual({ field: 'state', value: 'open', terminal: false })
  })

  it('treats an unknown value as unknown, never terminal', () => {
    const index = buildDomainIndex([run('c', 'archived')], resolver)
    expect(index.byId('c')?.lifecycle).toEqual({
      field: 'state',
      value: 'archived',
      terminal: false,
    })
  })

  it('treats a missing value as unknown, never terminal', () => {
    const index = buildDomainIndex(
      [
        {
          path: 'executions/f/f_runs_NN.md',
          frontmatter: { level: 3, parent_spec: { name: 'runs_V_0-1-0' } },
          elements: [{ concept: 'Run', slug: 'f' }],
        },
      ],
      resolver,
    )
    expect(index.byId('f')?.lifecycle).toEqual({
      field: 'state',
      value: undefined,
      terminal: false,
    })
  })

  it('reads the model root, never a nested row that also declares a lifecycle', () => {
    const index = buildDomainIndex([run('e', 'failed')], resolver)
    // The nested Step row is pending; the model is still terminal because its ROOT is.
    expect(index.byId('e')?.lifecycle?.value).toBe('failed')
    expect(index.byId('e')?.lifecycle?.terminal).toBe(true)
  })

  it('keeps a compact model that declares no lifecycle at all lifecycle-free', () => {
    const index = buildDomainIndex(
      [
        {
          path: 'kNNowledge/plain_NN.md',
          frontmatter: { level: 3, parent_spec: { name: 'plain_V_0-1-0' } },
          elements: [{ concept: 'Anything', slug: 'x' }],
        },
      ],
      () => new Map(),
    )
    expect(index.byId('plain')?.lifecycle).toBeUndefined()
  })
})
