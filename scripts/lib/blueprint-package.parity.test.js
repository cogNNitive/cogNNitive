'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')

const { validateSampleCoverage } = require('@cognnitive/nn-core')
const { checkSampleCoverage } = require('./blueprint-package.js')
const { validateSampleCoverage: mirroredCoverage } = require('./sample-coverage.mirror.js')

/**
 * Parity: the packaged builder ships a copy of nn-core's coverage rule because a package carries
 * no nn-core to import, and a second implementation is only safe while something proves the two
 * agree. Each fixture is written twice on purpose — as markdown, which is all the builder gets,
 * and as the typed `SampleSchema`/`SampleElement` nn-core takes.
 *
 * Two things are pinned here:
 * - the repository build path (`checkSampleCoverage`) parses a package into exactly the shapes
 *   the engine judges, so delegating to nn-core changes no verdict;
 * - the shipped mirror (`sample-coverage.mirror.js`, inlined into the generated
 *   `build-package.cjs`) reaches the same verdict as the engine, problem for problem and in the
 *   same order.
 *
 * Changing the rule in `iNNfo/packages/nn-core/src/validator/sampleCoverage.ts` breaks this test
 * until the mirror follows. That is the point.
 */

const MARKDOWN_SPEC = [
  '---',
  'level: 2',
  'validation:',
  '  conditional_fields:',
  '    published: [release_note]',
  '---',
  '',
  '## NN Concept Definition: Band',
  'type:: text',
  '',
  '## NN Concept Definition: Album',
  'type:: text',
  '',
  '## NN Field Definition: band_name',
  'concept:: Band',
  'type:: string',
  '',
  '## NN Field Definition: album_status',
  'concept:: Album',
  'type:: select',
  'options:: [draft, published]',
  '',
  '## NN Field Definition: release_note',
  'concept:: Album',
  'type:: string',
  '',
].join('\n')

const TYPED_SCHEMA = {
  concepts: [
    { name: 'Band', selects: {}, requiredFields: [] },
    {
      name: 'Album',
      selects: { album_status: ['draft', 'published'] },
      requiredFields: ['release_note'],
    },
  ],
}

const album = (index, extra = {}) => ({
  concept: 'Album',
  fields: { album_status: 'draft', ...extra },
})

const element = (concept, fields) => ({ concept, fields })

const fixtures = [
  {
    name: 'a fully covered sample set',
    samples: [
      '# NN Band\n\n## NN Band: One\nband_name:: One\n',
      '# NN Album\n\n## NN Album: A\nalbum_status:: draft\n\n## NN Album: B\nalbum_status:: published\nrelease_note:: out now\n',
    ],
    elements: [
      element('Band', { band_name: 'One' }),
      element('Album', { album_status: 'draft' }),
      element('Album', { album_status: 'published', release_note: 'out now' }),
    ],
  },
  {
    name: 'a concept with no element',
    samples: ['# NN Band\n\n## NN Band: One\nband_name:: One\n'],
    elements: [element('Band', { band_name: 'One' })],
  },
  {
    name: 'a missing select option and a missing conditional field, reported in the same order',
    samples: [
      '# NN Band\n\n## NN Band: One\nband_name:: One\n\n# NN Album\n\n## NN Album: A\nalbum_status:: draft\n',
    ],
    elements: [element('Band', { band_name: 'One' }), album(1)],
  },
  {
    name: 'an element whose concept the specification does not declare',
    samples: ['# NN Promoter\n\n## NN Promoter: Someone\nslug:: someone\n'],
    elements: [element('Promoter', { slug: 'someone' })],
  },
  {
    name: 'an empty sample set',
    samples: [],
    elements: [],
  },
]

for (const fixture of fixtures) {
  test(`parity with nn-core: ${fixture.name}`, () => {
    const expected = validateSampleCoverage(TYPED_SCHEMA, fixture.elements)

    // The repository build path parses markdown into the engine's shapes; the verdict is the
    // engine's, so any divergence is a parsing bug, not a second rule.
    const fromRepo = checkSampleCoverage(
      MARKDOWN_SPEC,
      fixture.samples.map((text, index) => ({ path: `samples/${index}_NN.md`, text })),
    )
    assert.deepEqual(fromRepo, expected)

    // The copy the package ships, fed the same typed input, must not drift from the engine.
    assert.deepEqual(mirroredCoverage(TYPED_SCHEMA, fixture.elements), expected)
  })
}

test('parity guard: the two implementations are actually reachable', () => {
  // A silent skip would turn this file into a green light that measures nothing.
  assert.equal(typeof validateSampleCoverage, 'function')
  assert.equal(typeof checkSampleCoverage, 'function')
  assert.equal(typeof mirroredCoverage, 'function')
})
