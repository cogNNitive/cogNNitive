// @vitest-environment node
//
// SCS S1.3: canonical `#<address>` deep links open the addressed knowledge unit
// directly in Navigator, preserving active search parameters after `?`. An
// unknown address reports cleanly, and a view-scoped console ignores it.
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  createConsoleEnv,
  consoleDir,
  encodeModelSlot,
  decodedModelText,
  MODEL_SLOT_RE,
} from './helpers/console-review-env'

const env = createConsoleEnv()
const shellPath = join(consoleDir, 'artifact_shell.html')

const sampleSchema = { concepts: [{ name: 'ParanormalThreat' }, { name: 'Vehicle' }] }

function buildModel(extraMeta: Record<string, unknown> = {}) {
  return {
    meta: {
      modelId: 'ghostbusters-model',
      title: 'GhostbustersModel',
      modelVersion: 'V_0-2-1',
      sha256: 'aa'.repeat(32),
      ...extraMeta,
    },
    elements: [
      { id: 'threat-slimer', concept: 'ParanormalThreat', name: 'Slimer', hash: 'h1', fields: {} },
      { id: 'vehicle-ecto-1', concept: 'Vehicle', name: 'Ecto-1', hash: 'h2', fields: {} },
    ],
    matrices: [],
  }
}

function renderShell(model: unknown = buildModel()): void {
  const html = readFileSync(shellPath, 'utf8')
    .replace(
      /(<script type="application\/json" id="nn-schema">)[\s\S]*?(<\/script>)/,
      `$1${JSON.stringify(sampleSchema)}$2`,
    )
    .replace(MODEL_SLOT_RE, `$1${encodeModelSlot(model)}$2`)
    .replace(
      /(<script type="application\/json" id="nn-config">)[\s\S]*?(<\/script>)/,
      '$1{"needs":["feedback-export","concept-rail","fulltext-search"]}$2',
    )
    .replace(/<script\b[^>]*\bsrc=[^>]*><\/script>/g, '')
  env.setup(html)
}

let controllers: any[] = []

function boot() {
  const mods = env.loadConsole()
  const res = mods.Console.boot(env.document, { modelText: decodedModelText(env.document) })
  if (res && res.controller) controllers.push(res.controller)
  return mods
}

function searchBox(): HTMLInputElement {
  return env.document.getElementById('nn-search') as HTMLInputElement
}

describe('console deep links (#<address>)', () => {
  beforeEach(() => {
    controllers = []
    env.setup(readFileSync(shellPath, 'utf8'))
    env.localStorage.clear()
  })

  afterEach(() => {
    controllers.forEach((c) => c && c.destroy && c.destroy())
    controllers = []
    env.teardown()
  })

  it('opens the linked element in Navigator on boot', () => {
    renderShell()
    env.window.history.replaceState(null, '', '#ghostbusters-model@vehicle-ecto-1')
    boot()
    expect((env.document as any).__nnConsoleState.tabs.current()).toBe('navigator')
    const card = env.document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
    expect(card).not.toBeNull()
    expect(card!.getAttribute('data-element-id')).toBe('vehicle-ecto-1')
    expect(card!.querySelector('.nn-card-path')?.textContent).toBe(
      'ghostbusters-model@vehicle-ecto-1',
    )
    expect(env.window.location.hash).toBe('#ghostbusters-model@vehicle-ecto-1')
  })

  it('preserves active search filters passed after ? when navigating to #<address>', () => {
    renderShell()
    boot()
    searchBox().value = 'concept:ParanormalThreat'
    searchBox().dispatchEvent(new env.window.Event('input', { bubbles: true }))

    env.window.history.replaceState(
      null,
      '',
      '#ghostbusters-model@vehicle-ecto-1?q=concept:ParanormalThreat',
    )
    env.window.dispatchEvent(new env.window.Event('hashchange'))

    expect(searchBox().value).toBe('concept:ParanormalThreat')
    expect((env.document as any).__nnConsoleState.tabs.current()).toBe('navigator')
    const card = env.document.querySelector('#nn-tab-navigator [data-nn-component="element-card"]')
    expect(card).not.toBeNull()
    expect(card!.getAttribute('data-element-id')).toBe('vehicle-ecto-1')
  })

  it('reports cleanly for an unknown address', () => {
    renderShell()
    env.window.history.replaceState(null, '', '#ghostbusters-model@does-not-exist')
    expect(() => boot()).not.toThrow()
    expect((env.document as any).__nnConsoleState.tabs.current()).toBe('navigator')
    expect(env.document.querySelector('#nn-tab-navigator')?.textContent).toMatch(
      /Element not found/,
    )
  })

  it('is a no-op in a view-scoped console', () => {
    renderShell(buildModel({ consoleScope: { view: 'timeline', label: 'Timeline' } }))
    env.window.history.replaceState(null, '', '#ghostbusters-model@vehicle-ecto-1')
    expect(() => boot()).not.toThrow()
  })
})
