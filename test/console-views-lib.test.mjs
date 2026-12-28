import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fsp, { mkdtemp, rm, mkdir, writeFile, symlink } from 'node:fs/promises'
import vm from 'node:vm'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import {
  RESERVED_VIEW_IDS,
  VIEW_ID_RE,
  parseSpecName,
  viewRootCandidates,
  discoverViews,
  assertClassicScript,
  escapeScript,
  wrapView,
  wrapViewStyle,
  viewsHeader,
  inlineConsoleAssets,
  allowInlineScripts,
  assertInlinable,
  CONSOLE_SIZE_BUDGET,
  evaluateSizeBudget,
} from '../scripts/console-views.mjs'
import { JSDOM } from 'jsdom'
import { nnConsole, consoleDir } from './helpers/console-boot.mjs'
import { composeRuntimeSource } from '../iNNfo/specs/bluepriNNts/console/runtime/compose.js'
// A namespace import, not named bindings: the parity test below must fail inside the
// test that reads a missing helper, never at link time for the whole file.
import * as exportConsole from '../scripts/export-console.mjs'

const GOOD = "registerView({ title: 'T', icon: 'x', order: 1, kind: 'readonly', mount() {} })\n"

async function put(path, text = GOOD) {
  await mkdir(join(path, '..'), { recursive: true })
  await writeFile(path, text, 'utf8')
}

describe('console-views lib', () => {
  let domain
  let pkgs

  beforeEach(async () => {
    domain = await mkdtemp(join(tmpdir(), 'nn-views-domain-'))
    pkgs = await mkdtemp(join(tmpdir(), 'nn-views-pkgs-'))
  })
  afterEach(async () => {
    await rm(domain, { recursive: true, force: true })
    await rm(pkgs, { recursive: true, force: true })
  })

  const discover = (specNames = []) =>
    discoverViews({ domainRoot: domain, specNames, packagesDir: pkgs })

  describe('unresolvable bluepriNNt packages', () => {
    const collect = async (specNames) => {
      const warnings = []
      await discoverViews({
        domainRoot: domain,
        specNames,
        packagesDir: pkgs,
        onWarning: (w) => warnings.push(w),
      })
      return warnings
    }

    it('warns, naming the spec and the folder searched, when no package for the base can be found', async () => {
      const warnings = await collect(['metrics_V_0-4-1'])
      assert.equal(warnings.length, 1)
      assert.match(warnings[0], /metrics_V_0-4-1/)
      assert.ok(warnings[0].includes(join(pkgs, 'metrics')))
    })

    it('stays silent when the package exists but ships no views', async () => {
      await mkdir(join(pkgs, 'metrics'), { recursive: true })
      assert.deepEqual(await collect(['metrics_V_0-4-1']), [])
    })

    it('stays silent when the domain carries its own copy of the bluepriNNt', async () => {
      await mkdir(join(domain, 'specs', 'bluepriNNts', 'metrics'), { recursive: true })
      assert.deepEqual(await collect(['metrics_V_0-4-1']), [])
    })

    it('stays silent when views were found', async () => {
      await put(join(pkgs, 'metrics', 'assets', 'console-view-timeline.js'))
      assert.deepEqual(await collect(['metrics_V_0-4-1']), [])
    })

    it('does not require an onWarning callback', async () => {
      await discover(['metrics_V_0-4-1'])
    })
  })

  describe('constants', () => {
    const runtimeSource = composeRuntimeSource(consoleDir)
    const accepted = (id) => {
      try {
        nnConsole
          .createViewRegistry()
          .register({ id, title: 't', icon: 'x', order: 1, kind: 'readonly', mount() {} })
        return true
      } catch {
        return false
      }
    }

    it('reserved ids are the same set the runtime declares, in both directions', () => {
      const declared = runtimeSource.match(/var RESERVED_VIEW_IDS = \[([^\]]*)\]/)[1]
      const runtimeReserved = [...declared.matchAll(/'([^']+)'/g)].map((m) => m[1])
      assert.ok(runtimeReserved.length > 0, 'the runtime list was found')
      assert.deepEqual([...RESERVED_VIEW_IDS].sort(), [...runtimeReserved].sort())
      for (const id of RESERVED_VIEW_IDS)
        assert.equal(accepted(id), false, id + ' is refused by the runtime')
    })

    it('the id pattern is the runtime pattern, and both agree on a wide set of probes', () => {
      const declared = runtimeSource.match(/var VIEW_ID_RE = \/(.*)\/\s*$/m)[1]
      assert.equal(VIEW_ID_RE.source, declared)
      const probes = [
        'a',
        'a-b',
        'a-b1',
        '1',
        '0-1',
        'a1-b2-c3',
        'a--b',
        '-a',
        'a-',
        '-',
        '',
        'A',
        'aB',
        'a_b',
        'a b',
        'a.b',
        'a/b',
        'é',
        'aé',
        'a\n',
        'a-b\n',
        ' a',
        'a ',
        'x'.repeat(200),
        'timeline',
        'review',
        'explorer',
        'matrices',
        'Review',
      ]
      for (const id of probes) {
        assert.equal(
          accepted(id),
          VIEW_ID_RE.test(id) && !RESERVED_VIEW_IDS.includes(id),
          JSON.stringify(id),
        )
      }
    })

    it('splits a parent_spec name into base and version', () => {
      assert.deepEqual(parseSpecName('metrics_V_0-4-1'), { base: 'metrics', version: 'V_0-4-1' })
      assert.deepEqual(parseSpecName('metrics'), { base: 'metrics', version: null })
    })
  })

  describe('one spec-name rule for both call sites', () => {
    // View discovery resolves a folder per base, so it keeps the base's case (blueprint
    // folders are not lowercase: TestLab, domaiNN). The core-catalog allowlist in
    // export-console.mjs lowercases the same base. One rule serves both: trim, match the
    // version suffix in any case, take the rest verbatim.
    it('ignores surrounding whitespace and the case of the version suffix', () => {
      assert.deepEqual(parseSpecName(' metrics_V_0-4-1 '), { base: 'metrics', version: 'V_0-4-1' })
      assert.deepEqual(parseSpecName('metrics_v_0-4-1'), { base: 'metrics', version: 'v_0-4-1' })
      assert.deepEqual(parseSpecName('\tmetrics_V_0-4-1\n'), {
        base: 'metrics',
        version: 'V_0-4-1',
      })
      assert.deepEqual(parseSpecName('TestLab_V_0-2-0'), { base: 'TestLab', version: 'V_0-2-0' })
    })

    it('keeps a genuinely different name different, and a non-version suffix in the base', () => {
      assert.equal(parseSpecName('meterics_V_0-4-1').base, 'meterics')
      assert.deepEqual(parseSpecName('metrics_V_0-4'), { base: 'metrics_V_0-4', version: null })
      assert.deepEqual(parseSpecName('metrics2_V_0-4-1'), { base: 'metrics2', version: 'V_0-4-1' })
    })

    it('resolves a padded or suffix-cased parent_spec to the same views folder as the canonical name', async () => {
      await put(join(pkgs, 'metrics', 'assets', 'console-view-timeline.js'))
      assert.deepEqual(
        (await discover(['metrics_V_0-4-1'])).map((v) => v.id),
        ['timeline'],
      )
      assert.deepEqual(
        (await discover([' metrics_V_0-4-1 '])).map((v) => v.id),
        ['timeline'],
      )
      assert.deepEqual(
        (await discover(['metrics_v_0-4-1'])).map((v) => v.id),
        ['timeline'],
      )
      assert.deepEqual(await discover(['meterics_V_0-4-1']), [])
    })

    it('the exporter allowlist key is the view-folder base, lowercased, for every spelling', () => {
      for (const name of [
        'sources_V_0-1-0',
        ' Sources_V_0-1-0 ',
        'SOURCES_V_0-1-0',
        'sources_v_0-1-0',
        'sources',
        'artefacts_V_0-1-0',
        'procedures_V_0-2-0',
        'TestLab_V_0-2-0',
      ]) {
        assert.equal(
          exportConsole.coreBlueprintOf(name),
          parseSpecName(name).base.toLowerCase(),
          JSON.stringify(name),
        )
      }
      assert.equal(exportConsole.coreBlueprintOf(' Sources_V_0-1-0 '), 'sources')
      assert.equal(exportConsole.coreBlueprintOf('artefacts_V_0-1-0'), 'artefacts')
    })
  })

  describe('discovery roots', () => {
    it('lists domain version dir, domain base dir, then the package dir', () => {
      const roots = viewRootCandidates({
        domainRoot: domain,
        specName: 'metrics_V_0-4-1',
        packagesDir: pkgs,
      })
      assert.deepEqual(
        roots.map((r) =>
          r
            .replace(/\\/g, '/')
            .replace(domain.replace(/\\/g, '/'), '<d>')
            .replace(pkgs.replace(/\\/g, '/'), '<p>'),
        ),
        [
          '<d>/specs/bluepriNNts/metrics/V_0-4-1/assets',
          '<d>/specs/bluepriNNts/metrics/assets',
          '<p>/metrics/assets',
        ],
      )
    })

    it('the first existing root wins and roots are never merged', async () => {
      await put(join(pkgs, 'metrics', 'assets', 'console-view-timeline.js'))
      await put(join(pkgs, 'metrics', 'assets', 'console-view-extra.js'))
      await put(
        join(domain, 'specs', 'bluepriNNts', 'metrics', 'assets', 'console-view-timeline.js'),
        GOOD + '// domain copy\n',
      )
      const views = await discover(['metrics_V_0-4-1'])
      assert.deepEqual(
        views.map((v) => v.id),
        ['timeline'],
      )
      assert.match(views[0].code, /domain copy/)
      assert.equal(views[0].source, 'bluepriNNt:metrics/assets/console-view-timeline.js')
      assert.equal(views[0].origin, 'bluepriNNt')
    })

    it('reads each base once even when several models share it', async () => {
      await put(join(pkgs, 'metrics', 'assets', 'console-view-timeline.js'))
      const views = await discover(['metrics_V_0-4-1', 'metrics_V_0-3-0', 'metrics_V_0-4-1'])
      assert.deepEqual(
        views.map((v) => v.id),
        ['timeline'],
      )
    })
  })

  describe('parent_spec base validation', () => {
    for (const name of ['../../x_V_0-1-0', 'a/b_V_0-1-0', 'a\\b', '..', 'a.b_V_0-1-0', 'x y', '']) {
      it('refuses ' + JSON.stringify(name) + ' before building any path', async () => {
        assert.throws(
          () => viewRootCandidates({ domainRoot: domain, specName: name, packagesDir: pkgs }),
          /parent_spec.*not a valid name/,
        )
        await assert.rejects(discover([name]), /parent_spec.*not a valid name/)
      })
    }

    it('does not read views from a traversal target', async () => {
      await put(join(pkgs, '..', 'x-traversal-probe', 'assets', 'console-view-evil.js'))
      try {
        await assert.rejects(discover(['../x-traversal-probe_V_0-1-0']), /parent_spec/)
      } finally {
        await rm(join(pkgs, '..', 'x-traversal-probe'), { recursive: true, force: true })
      }
    })

    it('accepts letters, digits, underscores and hyphens', () => {
      assert.doesNotThrow(() =>
        viewRootCandidates({
          domainRoot: domain,
          specName: 'My_Spec-2_V_0-1-0',
          packagesDir: pkgs,
        }),
      )
    })
  })

  describe('selection among several models', () => {
    const domainViews = (base, version) =>
      join(domain, 'specs', 'bluepriNNts', base, ...(version ? [version] : []), 'assets')
    const pkgViews = (base) => join(pkgs, base, 'assets')

    it('gives the same result for every input order', async () => {
      await put(join(pkgViews('metrics'), 'console-view-timeline.js'))
      const a = await discover(['metrics_V_0-3-0', 'metrics_V_0-4-1', 'other_V_0-1-0'])
      const b = await discover(['other_V_0-1-0', 'metrics_V_0-4-1', 'metrics_V_0-3-0'])
      assert.deepEqual(a, b)
    })

    it('fails naming both models when two versions of one base resolve to different view sets', async () => {
      await put(join(domainViews('metrics', 'V_0-3-0'), 'console-view-old.js'))
      await put(join(domainViews('metrics', 'V_0-4-1'), 'console-view-new.js'))
      const expected = (err) =>
        /metrics_V_0-3-0/.test(err.message) &&
        /metrics_V_0-4-1/.test(err.message) &&
        /different views/.test(err.message)
      await assert.rejects(discover(['metrics_V_0-4-1', 'metrics_V_0-3-0']), expected)
      await assert.rejects(discover(['metrics_V_0-3-0', 'metrics_V_0-4-1']), expected)
    })

    it('fails the same way when one version has its own views and the other uses the package', async () => {
      await put(join(domainViews('metrics', 'V_0-4-1'), 'console-view-new.js'))
      await put(join(pkgViews('metrics'), 'console-view-timeline.js'))
      await assert.rejects(discover(['metrics_V_0-3-0', 'metrics_V_0-4-1']), /different views/)
    })

    it('is fine when only one version resolves to any views', async () => {
      await put(join(domainViews('metrics', 'V_0-4-1'), 'console-view-new.js'))
      assert.deepEqual(
        (await discover(['metrics_V_0-3-0', 'metrics_V_0-4-1'])).map((v) => v.id),
        ['new'],
      )
    })

    it('treats an existing but empty candidate directory as absent', async () => {
      await mkdir(domainViews('metrics', 'V_0-4-1'), { recursive: true })
      await put(join(domainViews('metrics'), 'readme.md'), '# no views here')
      await put(join(pkgViews('metrics'), 'console-view-timeline.js'))
      const views = await discover(['metrics_V_0-4-1'])
      assert.deepEqual(
        views.map((v) => v.id),
        ['timeline'],
      )
      assert.equal(views[0].source, 'bluepriNNt:metrics/assets/console-view-timeline.js')
    })

    it('orders bases by plain code units, not by locale', async () => {
      await put(join(pkgViews('Zeta'), 'console-view-x.js'))
      await put(join(pkgViews('alpha'), 'console-view-x.js'))
      const expected = (err) => err.message.indexOf('Zeta') < err.message.indexOf('alpha')
      await assert.rejects(discover(['alpha_V_0-1-0', 'Zeta_V_0-1-0']), expected)
      await assert.rejects(discover(['Zeta_V_0-1-0', 'alpha_V_0-1-0']), expected)
    })
  })

  describe('discovery by convention', () => {
    it('finds domaiNN custom views sorted by id with source and sha256', async () => {
      await put(join(domain, 'consoles', 'views', 'pipeline.js'))
      await put(join(domain, 'consoles', 'views', 'alpha.js'))
      const views = await discover()
      assert.deepEqual(
        views.map((v) => v.id),
        ['alpha', 'pipeline'],
      )
      assert.equal(views[1].origin, 'domaiNN')
      assert.equal(views[1].source, 'domaiNN:consoles/views/pipeline.js')
      assert.equal(views[1].sha256, createHash('sha256').update(GOOD, 'utf8').digest('hex'))
    })

    it('tolerates missing and empty folders', async () => {
      assert.deepEqual(await discover(['metrics_V_0-4-1']), [])
      await mkdir(join(domain, 'consoles', 'views'), { recursive: true })
      assert.deepEqual(await discover(), [])
    })

    it('ignores non-.js entries, including directories named like views', async () => {
      const dir = join(domain, 'consoles', 'views')
      await put(join(dir, 'notes.md'), '# n')
      await put(join(dir, 'Bad Name.txt'), 'x')
      await put(join(dir, 'mod.mjs'), 'export {}')
      await mkdir(join(dir, 'folder.js'), { recursive: true })
      await put(join(dir, 'ok.js'))
      assert.deepEqual(
        (await discover()).map((v) => v.id),
        ['ok'],
      )
    })
  })

  describe('bluepriNNt packages installed in the domaiNN', () => {
    const install = (base, name) => put(join(domain, 'specs', 'bluepriNNts', base, 'assets', name))

    it('contributes the views of an installed package no model references yet', async () => {
      await install('conntent', 'console-view-pipeline.js')
      const views = await discover(['sources_V_0-1-0'])
      assert.deepEqual(
        views.map((v) => v.id),
        ['pipeline'],
      )
      assert.equal(views[0].origin, 'bluepriNNt')
      assert.equal(views[0].source, 'bluepriNNt:conntent/assets/console-view-pipeline.js')
    })

    it('reads the package once when a model already covers that base', async () => {
      await install('conntent', 'console-view-pipeline.js')
      const views = await discover(['conntent_V_0-35-4', 'sources_V_0-1-0'])
      assert.equal(views.filter((v) => v.id === 'pipeline').length, 1)
    })

    it("keeps the model's own version folder ahead of the installed package", async () => {
      await install('conntent', 'console-view-pipeline.js')
      await put(
        join(
          domain,
          'specs',
          'bluepriNNts',
          'conntent',
          'V_0-35-4',
          'assets',
          'console-view-versioned.js',
        ),
      )
      assert.deepEqual(
        (await discover(['conntent_V_0-35-4'])).map((v) => v.id),
        ['versioned'],
      )
    })

    // hydrate_blueprint writes a package into its write-once version folder
    // (`<base>/V_x-y-z/`), never the flat one, so a just-hydrated package must show its views.
    const hydrate = (base, version, name) =>
      put(join(domain, 'specs', 'bluepriNNts', base, version, 'assets', name))

    it('contributes the views of a hydrated version folder no model references yet', async () => {
      await hydrate('procedures', 'V_0-9-0', 'console-view-procedure.js')
      const views = await discover(['sources_V_0-1-0'])
      assert.deepEqual(
        views.map((v) => v.id),
        ['procedure'],
      )
      assert.equal(views[0].source, 'bluepriNNt:procedures/assets/console-view-procedure.js')
    })

    it('takes the highest hydrated version when several are installed', async () => {
      await hydrate('procedures', 'V_0-9-0', 'console-view-old.js')
      await hydrate('procedures', 'V_0-10-0', 'console-view-new.js')
      assert.deepEqual(
        (await discover([])).map((v) => v.id),
        ['new'],
      )
    })

    it('falls back to the flat assets folder when no version folder ships views', async () => {
      await hydrate('procedures', 'V_0-9-0', 'readme.txt')
      await install('procedures', 'console-view-flat.js')
      assert.deepEqual(
        (await discover([])).map((v) => v.id),
        ['flat'],
      )
    })

    // Issue #1490: the domaiNN's own copy wins over the shared package, which is correct —
    // but it means a stale local copy silently produces a stale console unless hydration
    // refreshes it. This pins the shape of that failure and the fix that resolves it.
    it('serves the domaiNN copy over the package, and the refreshed copy after hydration', async () => {
      const STALE =
        "registerView({ title: 'Stepper', icon: 'x', order: 1, kind: 'readonly', mount() {} })\n"
      const FRESH =
        "registerView({ title: 'Procedures', icon: 'x', order: 1, kind: 'readonly', mount() {} })\n"
      // PMBOK-like: the domaiNN carries the old stepper, the installed package the new view.
      await hydrate('procedures', 'V_0-9-0', 'console-view-procedures.js')
      const stalePath = join(
        domain,
        'specs',
        'bluepriNNts',
        'procedures',
        'V_0-9-0',
        'assets',
        'console-view-procedures.js',
      )
      await writeFile(stalePath, STALE, 'utf8')
      await put(join(pkgs, 'procedures', 'assets', 'console-view-procedures.js'), FRESH)

      const before = await discover(['procedures_V_0-9-0'])
      assert.equal(before.length, 1)
      assert.equal(before[0].code, STALE, 'the domaiNN copy wins, even when it is stale')
      assert.equal(before[0].origin, 'bluepriNNt')

      // Test Lab-like: hydrating under the same version replaces the stale asset.
      await writeFile(stalePath, FRESH, 'utf8')
      const after = await discover(['procedures_V_0-9-0'])
      assert.equal(after[0].code, FRESH)
      assert.notEqual(
        createHash('sha256').update(before[0].code).digest('hex'),
        createHash('sha256').update(after[0].code).digest('hex'),
        'the embedded renderer fingerprint moves with the asset',
      )
    })

    it('warns when an installed assets folder holds no views', async () => {
      await install('conntent', 'timeline.js')
      const warnings = []
      await discoverViews({
        domainRoot: domain,
        specNames: [],
        packagesDir: pkgs,
        onWarning: (w) => warnings.push(w),
      })
      assert.equal(warnings.length, 1)
      assert.match(warnings[0], /console-view-timeline\.js/)
    })
  })

  describe('secondary view ids a file registers', () => {
    // One file may register several views. The runtime registrar binds the file slug and
    // accepts a declared id only when it is that slug or starts with `slug-` (nn-runtime.js
    // `registrar`), so discovery must add no view for any other id: the console would fail
    // at boot on it. The table below is the parity proof, shape by shape.
    const declares = (id) =>
      `registerView({ title: 'T', id: ${JSON.stringify(id)}, icon: 'x', order: 1, kind: 'readonly', mount() {} })\n`
    const runtimeAccepts = (slug, declared) => {
      try {
        nnConsole.createViewRegistry().registrar(slug, 'probe.js')({
          id: declared,
          title: 't',
          icon: 'x',
          order: 1,
          kind: 'readonly',
          mount() {},
        })
        return true
      } catch {
        return false
      }
    }

    const cases = [
      ['timeline', 'the file slug itself', false],
      ['timeline-overview', 'a slug-prefixed id', true],
      ['timeline-2', 'a numeric slug prefix', true],
      ['ghost', 'an id that is neither the slug nor slug-prefixed', false],
      ['timelines', 'a longer id without the hyphen', false],
      ['review', 'a reserved id', false],
    ]

    for (const [declared, label, isExtra] of cases) {
      it(`gives ${isExtra ? 'a second view' : 'no second view'} for ${label}`, async () => {
        await put(join(domain, 'consoles', 'views', 'timeline.js'), declares(declared))
        const views = await discover()
        const extras = views.map((v) => v.id).filter((id) => id !== 'timeline')
        assert.deepEqual(extras, isExtra ? [declared] : [])
        // Parity in the direction that matters: no discovered view id is one the runtime
        // refuses at boot for a declared id on this file.
        for (const extraId of extras)
          assert.ok(runtimeAccepts('timeline', extraId), `the registrar accepts "${extraId}"`)
        assert.equal(
          runtimeAccepts('timeline', declared),
          isExtra || declared === 'timeline',
          'the registrar verdict on the declared id',
        )
        if (isExtra) {
          const extra = views.find((v) => v.id === declared)
          assert.equal(extra.sha256, views[0].sha256)
          assert.equal(extra.code, views[0].code)
          assert.equal(extra.source, 'domaiNN:consoles/views/timeline.js')
        }
      })
    }

    it('ignores an id the file only mentions in a comment or a string', async () => {
      await put(
        join(domain, 'consoles', 'views', 'timeline.js'),
        `// registerView({ id: 'ghost' })\nvar quoted = "registerView({ id: 'ghost-two' })"\nvar cfg = { id: 'untitled' }\n${GOOD}`,
      )
      assert.deepEqual(
        (await discover()).map((v) => v.id),
        ['timeline'],
      )
    })
  })

  describe('view convention warnings', () => {
    // The three mistakes below are silent otherwise: the export succeeds and the views are
    // simply absent or misnamed. Each warning must name the offending path and the one the
    // convention expects, and leave an otherwise valid discovery succeeding.
    const collect = async (specNames = []) => {
      const warnings = []
      const views = await discoverViews({
        domainRoot: domain,
        specNames,
        packagesDir: pkgs,
        onWarning: (w) => warnings.push(w),
      })
      return { views, warnings }
    }

    it('warns, naming the file and the console-view name it needs, when a bluepriNNt assets folder holds only non-view .js', async () => {
      const assets = join(domain, 'specs', 'bluepriNNts', 'metrics', 'assets')
      await put(join(assets, 'timeline.js'))
      await mkdir(join(pkgs, 'metrics'), { recursive: true })
      const { views, warnings } = await collect(['metrics'])
      assert.deepEqual(
        views.map((v) => v.id),
        [],
      )
      assert.equal(warnings.length, 1)
      assert.ok(warnings[0].includes(join(assets, 'timeline.js')), 'names the offending file')
      assert.ok(
        warnings[0].includes(join(assets, 'console-view-timeline.js')),
        'names the expected file',
      )
    })

    it('warns, naming the file and the plain slug it should use, when a domaiNN view keeps the bluepriNNt prefix', async () => {
      const dir = join(domain, 'consoles', 'views')
      await put(join(dir, 'console-view-foo.js'))
      const { views, warnings } = await collect()
      assert.deepEqual(
        views.map((v) => v.id),
        ['console-view-foo'],
        'the export still succeeds with the id it derives',
      )
      assert.equal(warnings.length, 1)
      assert.ok(warnings[0].includes(join(dir, 'console-view-foo.js')), 'names the offending file')
      assert.ok(warnings[0].includes(join(dir, 'foo.js')), 'names the expected file')
    })

    it('warns, naming the empty folder and the one that supplied the views, when a tier falls through', async () => {
      const empty = join(domain, 'specs', 'bluepriNNts', 'metrics', 'assets')
      await mkdir(empty, { recursive: true })
      const used = join(pkgs, 'metrics', 'assets')
      await put(join(used, 'console-view-timeline.js'))
      const { views, warnings } = await collect(['metrics'])
      assert.deepEqual(
        views.map((v) => v.id),
        ['timeline'],
        'the later tier still supplies the views',
      )
      assert.equal(warnings.length, 1)
      assert.ok(warnings[0].includes(empty), 'names the folder that yielded nothing')
      assert.ok(warnings[0].includes(used), 'names the folder that was used instead')
    })

    it('stays silent when the conventions are followed and the first non-empty tier wins', async () => {
      await put(join(pkgs, 'metrics', 'assets', 'console-view-timeline.js'))
      await put(join(domain, 'specs', 'bluepriNNts', 'metrics', 'assets', 'console-view-domain.js'))
      await put(join(domain, 'consoles', 'views', 'pipeline.js'))
      const { views, warnings } = await collect(['metrics'])
      assert.deepEqual(
        views.map((v) => v.id),
        ['domain', 'pipeline'],
      )
      assert.deepEqual(warnings, [])
    })
  })

  describe('nothing is skipped silently', () => {
    // A file symlink needs a privilege on Windows; a junction to a folder does not, and both
    // show up as symbolic links in a directory listing.
    const link = async (target, at) => {
      for (const [to, type] of [
        [target, 'file'],
        [dirname(target), 'junction'],
      ]) {
        try {
          await symlink(to, at, type)
          return true
        } catch {
          // try the next kind
        }
      }
      return false
    }

    it('rejects a symlinked *.js view, naming the file', async (t) => {
      const dir = join(domain, 'consoles', 'views')
      await put(join(domain, 'real', 'timeline.js'))
      await mkdir(dir, { recursive: true })
      if (!(await link(join(domain, 'real', 'timeline.js'), join(dir, 'timeline.js')))) {
        return t.skip('cannot create a symlink or junction here')
      }
      await assert.rejects(
        discover(),
        (err) => /timeline.js/.test(err.message) && /symbolic link/.test(err.message),
      )
    })

    it('rethrows a read error that is not "does not exist" instead of reporting no views', async (t) => {
      const dir = join(domain, 'consoles', 'views')
      await put(join(dir, 'ok.js'))
      const real = fsp.readdir
      t.mock.method(fsp, 'readdir', async (path, ...rest) => {
        if (path === dir)
          throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })
        return real(path, ...rest)
      })
      syncBuiltinESMExports()
      try {
        await assert.rejects(discover(), /EACCES/)
      } finally {
        t.mock.restoreAll()
        syncBuiltinESMExports()
      }
    })

    it('treats a missing folder and a file where a folder should be as no views', async () => {
      await put(join(domain, 'consoles'), 'not a folder')
      assert.deepEqual(await discover(), [])
    })
  })

  describe('view stylesheets (.css)', () => {
    it('discovers sibling .css for a bluepriNNt view and includes its css text', async () => {
      await put(join(pkgs, 'metrics', 'assets', 'console-view-timeline.js'))
      await put(
        join(pkgs, 'metrics', 'assets', 'console-view-timeline.css'),
        '.timeline { color: blue; }',
      )
      const views = await discover(['metrics_V_0-4-1'])
      assert.equal(views.length, 1)
      assert.equal(views[0].id, 'timeline')
      assert.equal(views[0].css, '.timeline { color: blue; }')
    })

    it('discovers sibling .css for a domaiNN view and includes its css text', async () => {
      await put(join(domain, 'consoles', 'views', 'custom.js'))
      await put(join(domain, 'consoles', 'views', 'custom.css'), '.custom { display: flex; }')
      const views = await discover([])
      assert.equal(views.length, 1)
      assert.equal(views[0].id, 'custom')
      assert.equal(views[0].css, '.custom { display: flex; }')
    })

    it('rejects an orphan bluepriNNt view stylesheet with no matching .js', async () => {
      await put(join(pkgs, 'metrics', 'assets', 'console-view-orphan.css'), '.orphan {}')
      await assert.rejects(
        discover(['metrics_V_0-4-1']),
        /console-view-orphan\.css has no matching view/,
      )
    })

    it('rejects an orphan domaiNN view stylesheet with no matching .js', async () => {
      await put(join(domain, 'consoles', 'views', 'orphan.css'), '.orphan {}')
      await assert.rejects(discover([]), /orphan\.css has no matching view/)
    })
  })

  describe('validation', () => {
    it('rejects a file name that is not a slug, naming the file', async () => {
      await put(join(domain, 'consoles', 'views', 'Bad_Name.js'))
      await assert.rejects(
        discover(),
        /Bad_Name.*domaiNN:consoles\/views\/Bad_Name\.js|domaiNN:consoles\/views\/Bad_Name\.js.*Bad_Name/s,
      )
    })

    it('rejects reserved ids', async () => {
      await put(join(domain, 'consoles', 'views', 'review.js'))
      await assert.rejects(discover(), /"review".*reserved/)
    })

    it('rejects a duplicate id across bluepriNNt and domaiNN, naming both sources', async () => {
      await put(join(pkgs, 'metrics', 'assets', 'console-view-timeline.js'))
      await put(join(domain, 'consoles', 'views', 'timeline.js'))
      await assert.rejects(
        discover(['metrics_V_0-4-1']),
        (err) =>
          /duplicate view id "timeline"/.test(err.message) &&
          err.message.includes('bluepriNNt:metrics/assets/console-view-timeline.js') &&
          err.message.includes('domaiNN:consoles/views/timeline.js'),
      )
    })

    it('rejects ES module syntax with a clear error naming the source', async () => {
      await put(
        join(domain, 'consoles', 'views', 'esm.js'),
        "import x from './x.js'\nregisterView({})\n",
      )
      await assert.rejects(discover(), /domaiNN:consoles\/views\/esm\.js.*ES module syntax/s)
      await put(join(domain, 'consoles', 'views', 'esm.js'), 'export const a = 1\n')
      await assert.rejects(discover(), /ES module syntax/)
    })

    it('assertClassicScript accepts dynamic import() and strings that mention import', () => {
      assert.doesNotThrow(() =>
        assertClassicScript("var s = 'import x'; // export y\nimport('./a.js')", 'src'),
      )
    })

    describe('module syntax is found from the tokens, not from the engine message', () => {
      const esm = (code) =>
        assert.throws(() => assertClassicScript(code, 'src'), /^Error: src: ES module syntax/, code)
      const plain = (code) =>
        assert.throws(
          () => assertClassicScript(code, 'src'),
          (e) => /syntax error/.test(e.message) && !/ES module/.test(e.message),
          code,
        )

      it('names import, export, import.meta and top-level await', () => {
        esm("import x from 'y'\nregisterView({})")
        esm("import { a } from 'y'")
        esm("import * as ns from 'y'")
        esm("import 'side-effect'")
        esm('export const a = 1')
        esm('export default function () {}')
        esm('export { a }')
        esm('var u = import.meta.url')
        esm('function f() { return import.meta.url }')
        esm('const v = await fetch("x")')
      })

      it('sees the statement through strings, templates, regexes and comments that hide look-alikes', () => {
        esm("var s = 'import nothing'; // export nothing\nimport x from 'y'")
        esm("var r = /'/\nimport x from 'y'")
        esm("var r = /[/']/g\nimport x from 'y'")
        esm('var t = `a ${ "}" + `b ${1}` } c`\nexport const a = 1')
        esm("/* import x from 'y' */\nexport const a = 1")
      })

      it('does not call a plain syntax error a module because of look-alikes', () => {
        plain("var = ; // import x from 'y'")
        plain("var s = 'export const a'; var = ;")
        plain('var t = `import x from "y"`; var = ;')
        plain('var import = 1')
        plain('var export = 1')
        plain('obj.import = 1; obj.export = 2; var = ;')
        plain("var = ; import('./a.js')")
        plain('function f() { var = ; }\nvar r = /import x from y/')
        plain('var n = (async () => await 1)(); var = ;')
        // A `}` immediately followed by `/` starts a regex literal, not a division, so the
        // rest of that line belongs to the literal and the import on it is invisible to the
        // scanner. The verdict stays "plain": a missed look-alike on code that already failed
        // to compile costs a less precise message, never a wrong accept.
        plain('var a = {} / 2; import x from "y"')
      })

      it('rejects sloppy-only code because views run under "use strict"', () => {
        plain('with (Math) { max(1, 2) }')
        plain('var o = 010')
      })
    })

    it('reports other syntax errors as syntax errors, not as modules', () => {
      assert.throws(
        () => assertClassicScript('var = ;', 'src'),
        (e) =>
          /src/.test(e.message) && /syntax error/i.test(e.message) && !/ES module/.test(e.message),
      )
    })
  })

  describe('wrapping and escaping', () => {
    const view = {
      id: 'pipeline',
      origin: 'domaiNN',
      source: 'domaiNN:consoles/views/pipeline.js',
      code: GOOD,
      sha256: 'ab'.repeat(32),
    }

    it('escapes every </script in any case', () => {
      assert.equal(escapeScript('a</script>b</SCRIPT >c'), String.raw`a\x3C/script>b\x3C/SCRIPT >c`)
    })

    it('escapes <script followed by whitespace, / or > in any case, but not identifiers', () => {
      for (const open of [
        '<script>',
        '<SCRIPT ',
        '<ScRiPt\n',
        '<script\t',
        '<script/',
        '<sCript\r',
      ]) {
        assert.equal(
          /<script[\s/>]/i.test(escapeScript('x ' + open + ' y')),
          false,
          JSON.stringify(open),
        )
      }
      assert.equal(escapeScript('i<script.length && a<scripts'), 'i<script.length && a<scripts')
    })

    it('keeps the string value of what it escapes', () => {
      const src = "'<!-- <script> </script> <ScRiPt/> <\/script'"
      assert.equal(eval(escapeScript(src)), eval(src))
    })

    describe('script data double-escaped state', () => {
      const registrar =
        '<script>window.nnConsole = { viewRegistrar: () => (def) => { window.__view = def } }</script>'
      const parse = async (markup) => {
        const dom = new JSDOM(markup, { runScripts: 'dangerously' })
        await new Promise((ok) => dom.window.addEventListener('load', ok))
        return dom.window
      }
      const page = (inner) =>
        '<!doctype html><html><head></head><body><div id="elements"></div>' +
        registrar +
        inner +
        '<script>window.__after = 1</script><div id="after-div"></div></body></html>'

      for (const code of [
        "// <!-- <script>\nregisterView({ title: 'T' })\n",
        "var s = '<!-- <script>'\nregisterView({ title: s })\n",
        "/* <!-- <SCRIPT x> */\nregisterView({ title: 'T' })\n",
        "var s = '<!-- <ScRiPt/>'\nregisterView({ title: s })\n",
        "var s = '<!--\\n<script\\t>'\nregisterView({ title: 'T' })\n",
        "var r = /<!--\s*<script/u\nregisterView({ title: 'T' })\n",
      ]) {
        it(
          'a view with ' +
            JSON.stringify(code.slice(0, 24)) +
            ' does not swallow the rest of the page',
          async () => {
            const win = await parse(page(wrapView({ ...view, code })))
            assert.ok(win.__view, 'the view itself ran')
            assert.equal(win.__after, 1, 'the following script ran')
            assert.ok(win.document.getElementById('after-div'), 'following markup parsed')
            assert.ok(win.document.getElementById('elements'))
          },
        )
      }

      it('a bundle with the same strings does not swallow the rest of the page', async () => {
        const shell =
          '<head><meta name="viewport" content="x" /><link rel="stylesheet" href="./nn-ui.css" /></head><body>' +
          '<div id="elements"></div>' +
          '<script src="./nn-console.bundle.js"></script>\n<!-- nn:console-shell:start -->\n<!-- nn:console-shell:end -->' +
          '<script>window.__after = 1</script><div id="after-div"></div></body>'
        const bundle = "window.__bundle = '<!-- <script>' + ' </script>'"
        const win = await parse(inlineConsoleAssets(shell, { bundle, css: '', views: [] }))
        assert.equal(win.__bundle, '<!-- <script> </script>')
        assert.equal(win.__after, 1)
        assert.ok(win.document.getElementById('after-div'))
      })

      it('fails clearly when the sequence sits in code, where it cannot be escaped', () => {
        const code = 'var script = 3; var r = 1 <script >2\nregisterView({})\n'
        assert.doesNotThrow(() => assertClassicScript(code, 'src'))
        assert.throws(
          () => wrapView({ ...view, code }),
          /domaiNN:consoles\/views\/pipeline\.js.*cannot be embedded/s,
        )
        const shell = [
          '<head><meta name="viewport" content="x" /><link rel="stylesheet" href="./nn-ui.css" /></head>',
          '<script src="./nn-console.bundle.js"></script>',
          '<!-- nn:console-shell:start --><!-- nn:console-shell:end -->',
        ].join('\n')
        assert.throws(
          () => inlineConsoleAssets(shell, { bundle: code, css: '', views: [] }),
          /console bundle.*cannot be embedded/s,
        )
      })
    })

    it('wraps a view with the registrar for its slug and tags the script', () => {
      const out = wrapView({ ...view, code: "var s = '</script>'\n// tail" })
      assert.match(
        out,
        /^<script data-nn-view="pipeline" data-nn-view-source="domaiNN:consoles\/views\/pipeline\.js">/,
      )
      assert.ok(
        out.includes('nnConsole.viewRegistrar("pipeline", "domaiNN:consoles/views/pipeline.js")'),
      )
      assert.equal(out.match(/<\/script/gi).length, 1, 'only the closing tag survives')
      assert.match(
        out,
        /\/\/ tail\n\}\)\(nnConsole/,
        'a trailing line comment cannot swallow the closing',
      )
    })

    it('escapes attribute values', () => {
      assert.ok(
        wrapView({ ...view, source: 'a"b<c&d' }).includes(
          'data-nn-view-source="a&quot;b&lt;c&amp;d"',
        ),
      )
    })

    it('header lists id, origin, source and a 12 hex digest per view, with -- sanitized', () => {
      const h = viewsHeader([view, { ...view, id: 'x--y', source: 'domaiNN:a--b.js' }])
      assert.match(h, /^<!-- nn-views \(trusted code, full page access\)\n/)
      assert.ok(
        h.includes('pipeline domaiNN domaiNN:consoles/views/pipeline.js sha256:abababababab\n'),
      )
      const body = h.slice(4, -3)
      assert.equal(body.includes('--'), false)
      assert.ok(h.endsWith('\n-->'))
    })

    it('header is empty when there are no views', () => {
      assert.equal(viewsHeader([]), '')
    })
  })

  describe('inlineConsoleAssets', () => {
    const shell = [
      '<head><meta name="viewport" content="x" />',
      '<link rel="stylesheet" href="./nn-ui.css" /></head><body>',
      '<script src="./nn-console.bundle.js"></script>',
      '<!-- nn:console-shell:start -->',
      '<script src="https://cdn.example/x.js"></script>',
      '<script src="https://raw.example/x.js"></script>',
      '<!-- nn:console-shell:end -->',
      '</body>',
    ].join('\n')

    it('replaces every external tag with one inline bundle, inline css, header and views', () => {
      const view = { id: 'p', origin: 'domaiNN', source: 's', code: GOOD, sha256: 'c'.repeat(64) }
      const out = inlineConsoleAssets(shell, {
        bundle: '/*BUNDLE*/ var a = "</script>"',
        css: '.a{}',
        views: [view],
      })
      assert.equal(/<script[^>]*\ssrc=/.test(out), false)
      assert.equal(/<link[^>]*stylesheet/.test(out), false)
      assert.equal(out.split('/*BUNDLE*/').length - 1, 1)
      assert.equal(out.includes('nn:console-shell'), false)
      assert.ok(out.includes('<style>.a{}</style>'))
      assert.ok(out.indexOf('nn-views') > out.indexOf('name="viewport"'))
      assert.ok(
        out.indexOf('/*BUNDLE*/') < out.indexOf('data-nn-view="p"'),
        'views run after the bundle',
      )
    })

    it('inlines a module only once when it registers multiple views, while header documents all ids', () => {
      const view1 = {
        id: 'testlab',
        origin: 'bluepriNNt',
        source: 'pkg/console-view-testlab.js',
        code: GOOD,
        sha256: 'a'.repeat(64),
      }
      const view2 = {
        id: 'testlab-delivery',
        origin: 'bluepriNNt',
        source: 'pkg/console-view-testlab.js',
        code: GOOD,
        sha256: 'a'.repeat(64),
      }
      const out = inlineConsoleAssets(shell, {
        bundle: '/*BUNDLE*/',
        css: '.a{}',
        views: [view1, view2],
      })
      assert.ok(out.includes('testlab bluepriNNt pkg/console-view-testlab.js'))
      assert.ok(out.includes('testlab-delivery bluepriNNt pkg/console-view-testlab.js'))
      const scriptMatches = out.match(/data-nn-view-source="pkg\/console-view-testlab\.js"/g)
      assert.equal(scriptMatches?.length, 1, 'module script is inlined exactly once')
    })

    it('inlines view stylesheets after nn-ui.css and escapes closing style tags', () => {
      const view = {
        id: 'styled',
        origin: 'bluepriNNt',
        source: 'pkg/console-view-styled.js',
        code: GOOD,
        sha256: 'a'.repeat(64),
        css: '.styled { color: red; } /* </style> probe */',
      }
      const out = inlineConsoleAssets(shell, {
        bundle: '/*BUNDLE*/',
        css: '.base{}',
        views: [view],
      })
      assert.ok(
        out.includes(
          '<style>.base{}</style>\n<style data-nn-view="styled" data-nn-view-source="pkg/console-view-styled.js">',
        ),
      )
      assert.ok(out.includes('.styled { color: red; } /* <\\/style> probe */'))
    })

    it('inlines view stylesheet once when a view file registers multiple views', () => {
      const view1 = {
        id: 'v1',
        origin: 'bluepriNNt',
        source: 'pkg/console-view-multi.js',
        code: GOOD,
        sha256: 'a'.repeat(64),
        css: '.multi {}',
      }
      const view2 = {
        id: 'v1-extra',
        origin: 'bluepriNNt',
        source: 'pkg/console-view-multi.js',
        code: GOOD,
        sha256: 'a'.repeat(64),
        css: '.multi {}',
      }
      const out = inlineConsoleAssets(shell, {
        bundle: '/*BUNDLE*/',
        css: '.base{}',
        views: [view1, view2],
      })
      const matches = out.match(/data-nn-view-source="pkg\/console-view-multi\.js"/g)
      assert.equal(matches?.length, 2)
      const styleMatches = out.match(
        /<style[^>]*data-nn-view-source="pkg\/console-view-multi\.js"/g,
      )
      assert.equal(styleMatches?.length, 1)
    })

    it('fails when the shell lacks an expected anchor', () => {
      assert.throws(
        () => inlineConsoleAssets('<html></html>', { bundle: 'b', css: 'c', views: [] }),
        /anchor/,
      )
    })

    it('fails when the shell carries two bundle blocks, instead of replacing only the first', () => {
      const block =
        '<script src="./nn-console.bundle.js"></script>\n<!-- nn:console-shell:start -->\n<!-- nn:console-shell:end -->'
      const twice = shell.replace('</body>', block + '\n</body>')
      const args = { bundle: 'b', css: 'c', views: [] }
      assert.throws(() => assertInlinable(twice, args), /2 bundle script blocks/)
      assert.throws(() => inlineConsoleAssets(twice, args), /2 bundle script blocks/)
    })

    it('fails on a bundle script tag left outside the replaced block', () => {
      const stray = shell.replace(
        '</body>',
        '<script src="https://cdn.example/nn-console.bundle.js"></script>\n</body>',
      )
      assert.throws(
        () => inlineConsoleAssets(stray, { bundle: 'b', css: 'c', views: [] }),
        /outside the shell block/,
      )
    })

    it('assertInlinable throws on a missing bundle or css, and each missing anchor, without output', () => {
      assert.throws(
        () => assertInlinable(shell, { bundle: null, css: 'c', views: [] }),
        /bundle is missing/,
      )
      assert.throws(
        () => assertInlinable(shell, { bundle: 'b', css: undefined, views: [] }),
        /stylesheet is missing/,
      )
      for (const [name, re] of [
        ['stylesheet link', /<link[^>]*>/],
        ['viewport meta', /<meta[^>]*>/],
        ['bundle script tags', /<!-- nn:console-shell:end -->/],
      ]) {
        assert.throws(
          () => assertInlinable(shell.replace(re, ''), { bundle: 'b', css: 'c', views: [] }),
          new RegExp(name),
        )
      }
      assert.doesNotThrow(() => assertInlinable(shell, { bundle: 'b', css: 'c', views: [] }))
    })

    it('compiles the bundle once when the caller checks first and inlines later', () => {
      const bundle = 'var s = "</script>"; /*BUNDLE*/'
      const assets = { bundle, css: 'c', views: [] }
      const countCompiles = (run) => {
        const original = vm.Script
        let count = 0
        vm.Script = class extends original {
          constructor(...args) {
            super(...args)
            if (args[1]?.filename === 'console bundle') count++
          }
        }
        syncBuiltinESMExports()
        try {
          run()
        } finally {
          vm.Script = original
          syncBuiltinESMExports()
        }
        return count
      }
      const prepared = assertInlinable(shell, assets)
      assert.equal(
        countCompiles(() => {
          assertInlinable(shell, assets)
          inlineConsoleAssets(shell, assets)
        }),
        2,
        'raw assets are compiled per call, so this counter sees the work',
      )
      assert.equal(
        countCompiles(() => inlineConsoleAssets(shell, prepared)),
        0,
        'prepared assets are not compiled again',
      )
      assert.equal(
        inlineConsoleAssets(shell, prepared),
        inlineConsoleAssets(shell, assets),
        'same output either way',
      )
    })

    it('is deterministic', () => {
      const a = inlineConsoleAssets(shell, { bundle: 'b', css: 'c', views: [] })
      assert.equal(a, inlineConsoleAssets(shell, { bundle: 'b', css: 'c', views: [] }))
    })
  })
})

describe('allowInlineScripts', () => {
  const sha = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`
  const page = (body) =>
    `<html><head><meta\n http-equiv="Content-Security-Policy"\n content="default-src 'none'; script-src 'self' https://cdn.jsdelivr.net; object-src 'none'"\n/></head><body>${body}</body></html>`
  const policyOf = (html) => /Content-Security-Policy"\s+content="([^"]*)"/.exec(html)[1]

  it('hashes executable inline scripts and leaves JSON islands, external scripts and comments out', () => {
    const html = page(
      '<!-- <script>commented()</script> -->' +
        '<script type="application/json" id="d">{"a":1}</script>' +
        '<script src="https://cdn.jsdelivr.net/x.js"></script>' +
        '<script>\nrun()\n</script>' +
        '<script data-nn-view="v">view()</script>',
    )
    const policy = policyOf(allowInlineScripts(html))
    assert.ok(policy.includes(sha('\nrun()\n')))
    assert.ok(policy.includes(sha('view()')))
    assert.ok(!policy.includes(sha('commented()')))
    assert.ok(!policy.includes(sha('{"a":1}')))
    assert.equal((policy.match(/sha256-/g) ?? []).length, 2)
    assert.match(
      policy,
      /script-src 'self' https:\/\/cdn\.jsdelivr\.net 'sha256-[^;]*; object-src 'none'$/,
    )
  })

  it('hashes with CRLF normalized to LF, as the HTML parser does', () => {
    assert.ok(
      policyOf(allowInlineScripts(page('<script>a()\r\nb()</script>'))).includes(sha('a()\nb()')),
    )
  })

  it('is a no-op without a CSP meta or without inline scripts', () => {
    const bare = '<html><body><script>x()</script></body></html>'
    assert.equal(allowInlineScripts(bare), bare)
    const none = page('<script type="application/json">{}</script>')
    assert.equal(allowInlineScripts(none), none)
  })

  // A page whose only variable is the policy, to exercise the directive the hashes land in.
  const withPolicy = (policy, body) =>
    `<html><head><meta\n http-equiv="Content-Security-Policy"\n content="${policy}"\n/></head><body>${body}</body></html>`
  const directivesOf = (policy) =>
    Object.fromEntries(
      policy
        .split(';')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const [name, ...tokens] = part.split(/\s+/)
          return [name, tokens]
        }),
    )

  it('creates script-src from the default-src sources when the policy declares none', () => {
    const html = withPolicy(
      "default-src 'self' https://cdn.jsdelivr.net; object-src 'none'",
      '<script>run()</script>',
    )
    const out = directivesOf(policyOf(allowInlineScripts(html)))
    assert.deepEqual(
      out['script-src'],
      ["'self'", 'https://cdn.jsdelivr.net', sha('run()')],
      'a new script-src must keep every default-src source, or it narrows the policy',
    )
    assert.deepEqual(
      out['default-src'],
      ["'self'", 'https://cdn.jsdelivr.net'],
      'default-src is untouched',
    )

    // default-src 'none' is only meaningful alone, so it is not carried into the new directive.
    const locked = withPolicy("default-src 'none'; object-src 'none'", '<script>run()</script>')
    assert.deepEqual(directivesOf(policyOf(allowInlineScripts(locked)))['script-src'], [
      sha('run()'),
    ])
  })

  it('adds the hashes to script-src-elem, the directive that governs inline script elements', () => {
    const hash = sha('run()')
    const elemFirst = withPolicy(
      "default-src 'none'; script-src-elem 'self'; script-src 'self' https://cdn.jsdelivr.net",
      '<script>run()</script>',
    )
    const elemFirstOut = directivesOf(policyOf(allowInlineScripts(elemFirst)))
    assert.deepEqual(elemFirstOut['script-src-elem'], ["'self'", hash])
    assert.deepEqual(elemFirstOut['script-src'], ["'self'", 'https://cdn.jsdelivr.net'])

    // script-src first is the order the old unanchored pattern got wrong: it appended to
    // the script-src prefix of the element directive only when script-src-elem came first.
    const scriptFirst = withPolicy(
      "default-src 'none'; script-src 'self' https://cdn.jsdelivr.net; script-src-elem 'self'",
      '<script>run()</script>',
    )
    const scriptFirstOut = directivesOf(policyOf(allowInlineScripts(scriptFirst)))
    assert.deepEqual(
      scriptFirstOut['script-src-elem'],
      ["'self'", hash],
      'the effective directive takes the hashes',
    )
    assert.deepEqual(scriptFirstOut['script-src'], ["'self'", 'https://cdn.jsdelivr.net'])
  })

  it('finds the CSP meta whatever the attribute order or the quotes', () => {
    const forms = [
      `<meta content="default-src 'none'; script-src 'self'" http-equiv="Content-Security-Policy" />`,
      `<meta http-equiv='Content-Security-Policy' content="default-src 'none'; script-src 'self'" />`,
      `<meta\n  content="default-src 'none'; script-src 'self'"\n  http-equiv='content-security-policy'\n/>`,
    ]
    for (const form of forms) {
      const html = `<html><head>${form}</head><body><script>run()</script></body></html>`
      const out = allowInlineScripts(html)
      assert.notEqual(out, html, `the hashes are added for: ${form}`)
      assert.deepEqual(
        directivesOf(/content="([^"]*)"/.exec(out)[1])['script-src'],
        ["'self'", sha('run()')],
        `the policy keeps its content attribute for: ${form}`,
      )
    }
  })

  it('throws instead of narrowing a policy with no script-src and no default-src', () => {
    const html = withPolicy("object-src 'none'; base-uri 'none'", '<script>run()</script>')
    assert.throws(() => allowInlineScripts(html), /Content-Security-Policy[\s\S]*no script-src/)
    // Without hashes to add there is nothing to report: the page stays exactly as it is.
    const inlineFree = withPolicy(
      "object-src 'none'; base-uri 'none'",
      '<script type="application/json">{}</script>',
    )
    assert.equal(allowInlineScripts(inlineFree), inlineFree)
  })

  it('still appends the inlined bundle hash to the shipped shell CSP, changing nothing else', () => {
    const shell = readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8')
    const before = policyOf(shell)
    // The shell ships no static hash any more, so the exporter's single insertion is the
    // whole difference: that is the byte-identity this case pins.
    assert.equal(before.match(/sha256-/g), null, 'the shell carries no hand-written hash')
    const after = policyOf(inlineConsoleAssets(shell, { bundle: 'b()', css: 'a{}', views: [] }))
    assert.equal(
      after,
      before.replace(/(script-src[^;]*)/, (directive) => `${directive} ${sha('\nb()\n')}`),
    )
  })

  it('inlineConsoleAssets authorizes the inlined bundle and views', () => {
    const shell = readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8')
    const out = inlineConsoleAssets(shell, {
      bundle: 'window.nnConsole = {}',
      css: 'a{}',
      views: [],
    })
    assert.ok(policyOf(out).includes(sha('\nwindow.nnConsole = {}\n')))
  })

  it('is idempotent: a second pass over an already-hashed page keeps the same policy', () => {
    const shell = readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8')
    const once = allowInlineScripts(
      inlineConsoleAssets(shell, { bundle: 'b()', css: 'a{}', views: [] }),
    )
    const twice = allowInlineScripts(once)
    assert.equal(twice, once, 'a page already carrying hashes must not grow a second copy')
    const policy = policyOf(twice)
    assert.equal(
      (policy.match(/sha256-/g) ?? []).length,
      1,
      'exactly one hash token, not a duplicate',
    )
  })

  it('replaces stale hashes when the inline scripts change instead of keeping the dead ones', () => {
    const shell = readFileSync(join(consoleDir, 'artifact_shell.html'), 'utf8')
    const old = inlineConsoleAssets(shell, { bundle: 'old()', css: 'a{}', views: [] })
    const swapped = old.replace('\nold()\n', '\nnew()\n')
    assert.ok(swapped.includes('\nnew()\n'), 'the fixture really swapped the inline script body')
    const tokens = policyOf(allowInlineScripts(swapped)).match(/'sha256-[^']+'/g) ?? []
    assert.ok(tokens.includes(sha('\nnew()\n')), 'the new script is authorized')
    assert.ok(!tokens.includes(sha('\nold()\n')), 'the stale hash of the replaced script is gone')
    assert.equal(tokens.length, 1, 'one executable script, one hash')
  })
})

describe('size budget', () => {
  const parts = (total) => ({ bundle: 1_000_000, models: 2_000, views: 3_000, total })

  it('keeps both thresholds in one constant', () => {
    assert.deepEqual({ ...CONSOLE_SIZE_BUDGET }, { warnBytes: 30_000_000, failBytes: 100_000_000 })
  })

  it('is ok at or below the warn threshold', () => {
    assert.equal(evaluateSizeBudget(parts(CONSOLE_SIZE_BUDGET.warnBytes)).status, 'ok')
  })

  it('warns above warnBytes and fails above failBytes, with the three-part breakdown on every outcome', () => {
    const warn = evaluateSizeBudget(parts(CONSOLE_SIZE_BUDGET.warnBytes + 1_000_000))
    assert.equal(warn.status, 'warn')
    const fail = evaluateSizeBudget(parts(CONSOLE_SIZE_BUDGET.failBytes + 1_000_000))
    assert.equal(fail.status, 'fail')
    for (const r of [evaluateSizeBudget(parts(10)), warn, fail]) {
      assert.match(r.breakdown, /bundle 1000000 B/)
      assert.match(r.breakdown, /models 2000 B/)
      assert.match(r.breakdown, /views 3000 B/)
      assert.match(r.breakdown, new RegExp('total ' + r.total + ' B'))
    }
    assert.match(warn.message, new RegExp(`larger than ${CONSOLE_SIZE_BUDGET.warnBytes} B`))
    assert.match(fail.message, new RegExp(`larger than ${CONSOLE_SIZE_BUDGET.failBytes} B`))
    assert.match(fail.message, /bundle 1000000 B/)
  })

  it('is exactly at the thresholds: warn above warnBytes, fail above failBytes', () => {
    assert.equal(evaluateSizeBudget(parts(CONSOLE_SIZE_BUDGET.warnBytes + 1)).status, 'warn')
    assert.equal(evaluateSizeBudget(parts(CONSOLE_SIZE_BUDGET.failBytes)).status, 'warn')
    assert.equal(evaluateSizeBudget(parts(CONSOLE_SIZE_BUDGET.failBytes + 1)).status, 'fail')
  })
})
