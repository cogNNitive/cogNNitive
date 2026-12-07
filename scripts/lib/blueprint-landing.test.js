'use strict'

const { test, describe } = require('node:test')
const assert = require('node:assert/strict')
const {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
} = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

const {
  renderLanding,
  renderGallery,
  renderUseManifest,
  buildLandings,
  sortVersions,
} = require('./blueprint-landing.js')

const BASE = 'https://blueprints.cognnitive.com'
const CONSOLE =
  'https://blueprints.cognnitive.com/showcase/brightwater-cooperative_NN/domaiNN_console.html'

const manifest = {
  name: 'innovation',
  version: 'V_0-4-2',
  format_version: 'V_0-5-0',
  public: {
    tagline: 'Score ideas <fast> & fairly.',
    problem: 'Ideas pile up with no common score.',
    value: 'One pipeline from idea to experiment.',
    install: 'Install it with the skills manager:',
    usage: 'Start with the usage procedure.',
  },
  origin: { domain: 'private-authoring-domain' },
}
const versions = {
  name: 'innovation',
  versions: [
    { version: 'V_0-4-1', file: 'innovation_V_0-4-1.zip', digest: 'sha256:' + 'a'.repeat(64) },
    { version: 'V_0-4-2', file: 'innovation_V_0-4-2.zip', digest: 'sha256:' + 'b'.repeat(64) },
  ],
}

describe('renderLanding', () => {
  const html = renderLanding({
    manifest,
    versions,
    base: BASE,
    consoleUrl: CONSOLE,
    tier: 'curated',
  })

  test('shows the agent phrase with the package address', () => {
    assert.ok(html.includes(`I want to use ${BASE}/innovation`))
  })

  test('a curated package installs by name, through the official channel', () => {
    assert.match(html, /skills-manager\.js install --blueprint innovation</)
    assert.ok(!html.includes('--blueprint-url'))
  })

  test('an uncurated package installs by its address', () => {
    const uncurated = renderLanding({ manifest, versions, base: BASE, tier: 'uncurated' })
    assert.match(
      uncurated,
      /skills-manager\.js install --blueprint-url https:\/\/blueprints\.cognnitive\.com\/innovation/,
    )
  })

  test('lists every version with its digest, newest first', () => {
    const newer = html.indexOf('V_0-4-2</td>')
    const older = html.indexOf('V_0-4-1</td>')
    assert.ok(newer > 0 && older > newer, 'both versions listed, newest first')
    assert.ok(html.includes('sha256:' + 'a'.repeat(64)))
    assert.ok(html.includes('sha256:' + 'b'.repeat(64)))
    assert.ok(html.includes('href="innovation_V_0-4-1.zip"'))
  })

  test('links to the showcase console filtered to the bluepriNNt', () => {
    assert.ok(html.includes(`href="${CONSOLE}#explorer&amp;q=innovation"`))
  })

  test('shows the newest version in the index as current, even when the manifest is older', () => {
    const stale = renderLanding({
      manifest: { ...manifest, version: 'V_0-4-1' },
      versions,
      base: BASE,
      tier: 'curated',
    })
    assert.ok(stale.includes('<code>V_0-4-2</code>'))
  })

  test('shows the trust tier badge', () => {
    assert.match(html, /class="tier tier-curated"[^>]*>Curated</)
  })

  test('renders the public copy escaped and never the origin', () => {
    assert.ok(html.includes('Score ideas &lt;fast&gt; &amp; fairly.'))
    assert.ok(html.includes('Ideas pile up with no common score.'))
    assert.ok(html.includes('One pipeline from idea to experiment.'))
    assert.ok(html.includes('Start with the usage procedure.'))
    assert.ok(!html.includes('private-authoring-domain'))
  })

  test('falls back to the catalog description when the manifest has no public copy', () => {
    const bare = renderLanding({
      manifest: { name: 'metrics', version: 'V_0-3-0', format_version: 'V_0-5-0' },
      versions: {
        versions: [
          { version: 'V_0-3-0', file: 'metrics_V_0-3-0.zip', digest: 'sha256:' + 'c'.repeat(64) },
        ],
      },
      base: BASE,
      tier: 'uncurated',
      description: 'Metrics App',
    })
    assert.ok(bare.includes('Metrics App'))
    assert.ok(bare.includes(`I want to use ${BASE}/metrics`))
    assert.match(bare, /class="tier tier-uncurated"[^>]*>Uncurated</)
    assert.ok(!bare.includes('domaiNN_console.html'), 'no console link without a console URL')
  })
})

describe('renderGallery', () => {
  test('links every package to its landing with its tagline and current version', () => {
    const html = renderGallery({
      base: BASE,
      packages: [
        { name: 'analysis', version: 'V_0-4-2', tagline: 'Test the assumptions.', tier: 'curated' },
        { name: 'innovation', version: 'V_0-4-2', tagline: 'Score ideas.', tier: 'curated' },
      ],
    })
    assert.ok(html.includes('href="analysis/"'))
    assert.ok(html.includes('href="innovation/"'))
    assert.ok(html.includes('Test the assumptions.'))
    assert.ok(html.includes('V_0-4-2'))
  })
})

describe('buildLandings', () => {
  test('writes one landing per package directory and the gallery, from the repository files', () => {
    const repo = mkdtempSync(join(tmpdir(), 'bp-landing-'))
    try {
      mkdirSync(join(repo, 'innovation'))
      writeFileSync(join(repo, 'innovation', 'blueprint.json'), JSON.stringify(manifest))
      writeFileSync(join(repo, 'innovation', 'versions.json'), JSON.stringify(versions))
      mkdirSync(join(repo, 'metrics'))
      writeFileSync(
        join(repo, 'metrics', 'blueprint.json'),
        JSON.stringify({ name: 'metrics', version: 'V_0-3-0', format_version: 'V_0-5-0' }),
      )
      writeFileSync(
        join(repo, 'metrics', 'versions.json'),
        JSON.stringify({
          versions: [
            { version: 'V_0-3-0', file: 'metrics_V_0-3-0.zip', digest: 'sha256:' + 'c'.repeat(64) },
          ],
        }),
      )
      mkdirSync(join(repo, 'loose-example'))
      writeFileSync(join(repo, 'loose-example', 'spec_NN.md'), '# not a package\n')
      writeFileSync(
        join(repo, 'catalog.json'),
        JSON.stringify({
          packages: [
            { name: 'innovation', description: 'Innovation App' },
            { name: 'metrics', description: 'Metrics App' },
          ],
        }),
      )

      const written = buildLandings(repo, { base: BASE, consoleUrl: CONSOLE })

      assert.deepEqual(written.sort(), [
        'index.html',
        'innovation/index.html',
        'innovation/use.md',
        'metrics/index.html',
        'metrics/use.md',
      ])
      assert.ok(
        readFileSync(join(repo, 'innovation', 'use.md'), 'utf8').includes(
          'install --blueprint innovation',
        ),
      )
      assert.ok(!existsSync(join(repo, 'loose-example', 'use.md')))
      const landing = readFileSync(join(repo, 'innovation', 'index.html'), 'utf8')
      assert.ok(landing.includes(`I want to use ${BASE}/innovation`))
      assert.match(landing, /tier-curated/)
      assert.ok(readFileSync(join(repo, 'metrics', 'index.html'), 'utf8').includes('Metrics App'))
      assert.ok(!existsSync(join(repo, 'loose-example', 'index.html')))
      const gallery = readFileSync(join(repo, 'index.html'), 'utf8')
      assert.ok(gallery.includes('href="innovation/"') && gallery.includes('href="metrics/"'))
      assert.ok(!gallery.includes('loose-example'))
    } finally {
      rmSync(repo, { recursive: true, force: true })
    }
  })

  test('a package missing from catalog.json is uncurated', () => {
    const repo = mkdtempSync(join(tmpdir(), 'bp-landing-'))
    try {
      mkdirSync(join(repo, 'innovation'))
      writeFileSync(join(repo, 'innovation', 'blueprint.json'), JSON.stringify(manifest))
      writeFileSync(join(repo, 'innovation', 'versions.json'), JSON.stringify(versions))
      writeFileSync(join(repo, 'catalog.json'), JSON.stringify({ packages: [] }))
      buildLandings(repo, { base: BASE })
      assert.match(readFileSync(join(repo, 'innovation', 'index.html'), 'utf8'), /tier-uncurated/)
    } finally {
      rmSync(repo, { recursive: true, force: true })
    }
  })
})

describe('renderUseManifest', () => {
  const md = renderUseManifest({
    manifest,
    versions,
    base: BASE,
    consoleUrl: CONSOLE,
    tier: 'curated',
  })
  const step = (n) => md.split('\n').find((l) => l.startsWith(`${n}. `)) ?? ''

  test('names the bluepriNNt, its address and its current version', () => {
    assert.ok(md.startsWith('# Use the innovation bluepriNNt'))
    assert.ok(md.includes(`${BASE}/innovation`))
    assert.ok(md.includes('V_0-4-2'))
  })

  test('step 1 checks the cogNNitive installation with skills-manager status', () => {
    assert.match(step(1), /skills-manager\.js status/)
  })

  test('step 2 follows https://cognnitive.com/use when cogNNitive is missing', () => {
    assert.ok(step(2).includes('https://cognnitive.com/use'))
  })

  test('step 3 installs a curated package by name, through the official channel', () => {
    assert.ok(step(3).includes('install --blueprint innovation'))
    assert.ok(!step(3).includes('--blueprint-url'))
  })

  test('step 3 installs an uncurated package by its address', () => {
    const uncurated = renderUseManifest({ manifest, versions, base: BASE, tier: 'uncurated' })
    const line = uncurated.split('\n').find((l) => l.startsWith('3. ')) ?? ''
    assert.ok(line.includes(`install --blueprint-url ${BASE}/innovation`))
  })

  test('step 4 asks for a new or an existing domaiNN', () => {
    assert.match(step(4), /new or an existing domaiNN/i)
    assert.ok(step(4).includes('init_domain'))
  })

  test('step 5 hydrates the bluepriNNt into the domaiNN', () => {
    assert.ok(step(5).includes('hydrate_blueprint'))
    assert.ok(step(5).includes('"innovation"'))
  })

  test('step 6 opens the console', () => {
    assert.match(step(6), /console/i)
  })

  test('carries the public copy and never the origin', () => {
    assert.ok(md.includes('Score ideas <fast> & fairly.'))
    assert.ok(md.includes('Start with the usage procedure.'))
    assert.ok(!md.includes('private-authoring-domain'))
  })
})

describe('sortVersions', () => {
  test('orders newest first by numeric parts, not lexically', () => {
    const entries = [{ version: 'V_0-5-3' }, { version: 'V_0-37-8' }, { version: 'V_0-37-10' }]
    assert.deepEqual(
      sortVersions(entries).map((e) => e.version),
      ['V_0-37-10', 'V_0-37-8', 'V_0-5-3'],
    )
  })
})
