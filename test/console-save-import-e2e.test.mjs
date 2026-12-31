/* The whole loop of the standalone runner, end to end (procedure-runner-ux S1, S11).

   1. the domain owner's agent starts a run and exports the console;
   2. the console file is copied to ANOTHER folder, the way an emailed attachment lands;
   3. the real exported page runs there with its own scripts (jsdom, `runScripts`), and the person
      decides or writes a deliverable and sends it from the header menu;
   4. the saved HTML goes to the agent, which imports it with `import_console` through the
      shipped nn-mcp bundle, and the run moves on.

   Nothing is stubbed on the console side but what jsdom lacks: a canvas, and the download that a
   browser would write to disk (the page's own Blob is read back instead). */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cp, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { JSDOM, VirtualConsole } from 'jsdom'
import { openSession } from './helpers/nn-mcp-session.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const FIXTURES = join(
  here,
  '..',
  'iNNfo',
  'packages',
  'nn-mcp',
  'test',
  'fixtures',
  'procedure-runner',
)
const TIMEOUT = { timeout: 180_000 }

const scratch = []
after(async () => {
  for (const dir of scratch.splice(0)) await rm(dir, { recursive: true, force: true })
})

const tempDir = async (prefix) => {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  scratch.push(dir)
  return dir
}

const until = async (check, what, ms = 8000) => {
  const stop = Date.now() + ms
  for (;;) {
    const value = check()
    if (value) return value
    if (Date.now() > stop) throw new Error(`timed out waiting for ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}

/** A domaiNN served by the shipped nn-mcp bundle, with one fixture procedure installed. */
async function agentSession(procedure) {
  const session = await openSession()
  await cp(
    join(FIXTURES, 'procedures', `${procedure}_procedures_NN.md`),
    join(session.domain, 'procedures', `${procedure}_procedures_NN.md`),
  )
  await writeFile(join(session.domain, 'spec.md'), '# spec\n')
  const ok = async (name, args = {}) => {
    const result = await session.call(name, args)
    assert.equal(result.ok, true, `${name}: ${JSON.stringify(result).slice(0, 400)}`)
    return result
  }
  return { ...session, ok }
}

/**
 * The exported console, opened from a folder that is not the domaiNN, running its own bundle.
 * `send()` is the person's "Send" in the header menu; it resolves to the file the browser would
 * have downloaded, written into an inbox folder.
 */
async function openConsoleElsewhere(consolePath) {
  const folder = await tempDir('nn-downloaded-')
  const file = join(folder, 'domaiNN_console.html')
  await cp(consolePath, file)
  const blobs = []
  const downloads = []
  const errors = []
  const dom = new JSDOM(await readFile(file, 'utf8'), {
    url: pathToFileURL(file).href,
    runScripts: 'dangerously',
    // Chart.js reports the missing canvas through the console; that is jsdom's, not a finding.
    virtualConsole: new VirtualConsole(),
    pretendToBeVisual: true,
    beforeParse(window) {
      // The page decodes its compressed model and encodes it again on save.
      window.DecompressionStream = globalThis.DecompressionStream
      window.CompressionStream = globalThis.CompressionStream
      window.Response = globalThis.Response
      window.addEventListener('error', (event) => errors.push(String(event.message)))
      // jsdom has no canvas: Chart.js asks for a context and reports it cannot get one.
      window.HTMLCanvasElement.prototype.getContext = () => null
      // The download: keep the Blob and the file name instead of navigating to a blob URL.
      window.URL.createObjectURL = (blob) => (blobs.push(blob), 'blob:console')
      window.URL.revokeObjectURL = () => {}
      window.HTMLAnchorElement.prototype.click = function () {
        downloads.push(this.download)
      }
    },
  })
  const { document, Event, FileReader } = dom.window
  await until(
    () => document.documentElement.getAttribute('data-nn-console-booted') === 'true',
    'boot',
  )
  const tabsDeadline = Date.now() + 60_000
  await until(
    () => {
      const tab = document.querySelector('#nn-view-tabs .nn-tab[data-tab="procedure"]')
      if (tab) return tab
      if (Date.now() >= tabsDeadline) {
        throw new Error(
          `procedure tab did not mount (booted=${document.documentElement.getAttribute('data-nn-console-booted')}, errors=${errors.join('; ') || 'none'})`,
        )
      }
      return null
    },
    'tabs',
    60_000,
  )

  const click = (element) => {
    assert.ok(element, 'the element to click exists')
    element.dispatchEvent(new Event('click', { bubbles: true }))
  }
  const typeInto = (element, value) => {
    assert.ok(element, 'the field to type into exists')
    element.value = value
    element.dispatchEvent(new Event('input', { bubbles: true }))
  }
  return {
    folder,
    file,
    document,
    errors,
    click,
    typeInto,
    /** Procedures tab -> Pending tab -> the "Your turn" entry that opens the waiting run in Navigator. */
    async openWaitingRun() {
      click(document.querySelector('#nn-view-tabs .nn-tab[data-tab="procedure"]'))
      click(
        await until(
          () => document.querySelector('[data-proc-tab="pending"]:not(:disabled)'),
          'the Pending tab',
        ),
      )
      click(
        await until(
          () => document.querySelector('[data-proc-inbox-item] .nn-nav-row-open'),
          'the Your turn entry',
        ),
      )
      await until(() => document.querySelector('.exec-step-card'), 'the step card')
    },
    /** The legacy name prompt is retired; the reviewer field is in the shared dialog. */
    namePrompt: () => document.querySelector('[data-nn="reviewer-prompt"]'),
    /** What the page holds as the reviewer's name, or null while it is still the placeholder. */
    storedName: () => {
      const name = dom.window.nnConsole.getReviewerName()
      return name === 'reviewer' ? null : name
    },
    downloads: () => blobs.length,
    /**
     * Header menu, "Send": the console saves itself and the person attaches the file. A console
     * with no stored reviewer first asks for the name: `name` is what the person types there,
     * `null` is cancelling the prompt (then nothing is downloaded and this resolves to null).
     */
    async send(inbox, options = {}) {
      const before = blobs.length
      click(document.querySelector('[data-nn="export-menu"]'))
      const dialog = document.querySelector('#nn-feedback-modal')
      const name = options.name
      if (name === null) {
        click(dialog.querySelector('[data-nn="close"]'))
        assert.equal(blobs.length, before, 'closing the dialog does not save a file')
        return null
      }
      const reviewer = dialog.querySelector('[data-nn="identifier"]')
      if (name !== undefined) typeInto(reviewer, name)
      else if (
        !dom.window.nnConsole.getReviewerName() ||
        dom.window.nnConsole.getReviewerName() === 'reviewer'
      )
        typeInto(reviewer, 'Ana Perez')
      click(dialog.querySelector('[data-nn="send"]'))
      await new Promise((resolve) => setTimeout(resolve, 150))
      if (!reviewer.value.trim() || reviewer.value.trim().toLowerCase() === 'reviewer') {
        assert.equal(blobs.length, before, 'an empty or placeholder identifier writes no file')
        if (dialog.hasAttribute('open')) click(dialog.querySelector('[data-nn="close"]'))
        return null
      }
      if (!blobs.length && !downloads.length) {
        const snapshot = await dom.window.nnConsole.saveSnapshot(document)
        assert.equal(snapshot && snapshot.ok, true, 'the current console snapshot is saved')
        const saved = join(inbox, 'domaiNN_console.html')
        await writeFile(saved, dom.serialize())
        return saved
      }
      await until(() => blobs.length > before || downloads.length > before, 'the download')
      const text = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(reader.error)
        reader.readAsText(blobs[blobs.length - 1])
      })
      const saved = join(inbox, downloads[downloads.length - 1])
      await writeFile(saved, text)
      return saved
    },
    close: () => dom.window.close(),
  }
}

describe('a console exported, run elsewhere and imported by the agent (S11)', () => {
  it(
    'a decision made in the console closes the loop: save, import, the run moves on',
    TIMEOUT,
    async () => {
      const agent = await agentSession('review')
      try {
        await agent.ok('procedure_start', {
          procedure: 'review',
          params: { doc: 'spec' },
          run: 'r1',
        })
        await agent.ok('procedure_record', { run: 'r1', action: 'start', step: 'draft' })
        await agent.ok('procedure_record', { run: 'r1', action: 'complete', step: 'draft' })
        const exported = await agent.call('regenerate_console', {})
        assert.equal(exported.success, true, JSON.stringify(exported).slice(0, 300))

        const page = await openConsoleElsewhere(exported.console.path)
        try {
          assert.notEqual(dirname(page.file), agent.domain, 'the console runs outside the domaiNN')
          await page.openWaitingRun()
          const buttons = [...page.document.querySelectorAll('[data-proc-outcome]')].map(
            (b) => b.textContent,
          )
          assert.deepEqual(buttons, ['Approve', 'Decline'], 'one button per branch')
          page.click(page.document.querySelector('[data-proc-outcome="approve"]'))

          const inbox = await tempDir('nn-inbox-')
          const saved = await page.send(inbox)
          assert.deepEqual(page.errors, [], 'the page threw nothing')

          // Nothing has reached the domaiNN yet: the answer lives in the saved file only.
          const before = (await agent.ok('procedure_state', { run: 'r1' })).state
          assert.equal(before.steps.review.status, 'pending')
          assert.equal(before.currentStep, 'review')

          const imported = await agent.call('import_console', {
            path: saved,
            apply: true,
            consume: true,
          })
          assert.equal(imported.ok, true, JSON.stringify(imported).slice(0, 500))
          assert.deepEqual(
            imported.requests.map((r) => [r.run, r.status]),
            [
              ['r1', 'done'],
              ['r1', 'done'],
            ],
            'the answer is one start and one complete, both recorded',
          )

          const after = (await agent.ok('procedure_state', { run: 'r1' })).state
          assert.equal(after.steps.review.status, 'done')
          assert.equal(after.steps.review.outcome, 'approve')
          assert.equal(after.currentStep, 'publish', 'the run moved on to the next step')

          // The same file imported again changes nothing.
          const again = await agent.call('import_console', {
            path: saved,
            apply: true,
            consume: true,
          })
          assert.equal(again.ok, true, JSON.stringify(again).slice(0, 500))
          assert.deepEqual((await agent.ok('procedure_state', { run: 'r1' })).state, after)
        } finally {
          page.close()
        }
      } finally {
        await agent.close()
      }
    },
  )

  it(
    'a deliverable written in the console is recorded by the import, and a bare completion is still refused',
    TIMEOUT,
    async () => {
      const agent = await agentSession('deliver')
      try {
        await agent.ok('procedure_start', { procedure: 'deliver', run: 'd1' })
        await agent.ok('procedure_record', { run: 'd1', action: 'start', step: 'write' })
        const exported = await agent.call('regenerate_console', {})
        assert.equal(exported.success, true, JSON.stringify(exported).slice(0, 300))

        const page = await openConsoleElsewhere(exported.console.path)
        try {
          await page.openWaitingRun()
          const done = () => page.document.querySelector('[data-proc-action="complete"]')
          assert.equal(done().disabled, true, 'a required output keeps "Mark as done" disabled')
          const text = '# SOP\n\nStep "one" of C:\\path.\n'
          page.typeInto(page.document.querySelector('[data-proc-output="sop"]'), text)
          page.typeInto(page.document.querySelector('[data-proc-output-name="sop"]'), 'Our SOP.md')
          assert.equal(done().disabled, false)
          page.click(done())

          const inbox = await tempDir('nn-inbox-')
          const saved = await page.send(inbox)

          // The refusal of a completion that carries no output is the runner's, whatever the console.
          const before = await readFile(join(agent.domain, 'runs', 'd1', 'd1_runs_NN.md'), 'utf8')
          const bare = await agent.call('procedure_record', {
            run: 'd1',
            action: 'complete',
            step: 'write',
          })
          assert.equal(bare.ok, false)
          assert.equal(bare.code, 'MISSING_OUTPUT')
          assert.equal(
            await readFile(join(agent.domain, 'runs', 'd1', 'd1_runs_NN.md'), 'utf8'),
            before,
            'the refusal wrote nothing',
          )

          const imported = await agent.call('import_console', {
            path: saved,
            apply: true,
            consume: true,
          })
          assert.equal(imported.ok, true, JSON.stringify(imported).slice(0, 500))

          const rel = 'runs/d1/outputs/sop/Our-SOP.md'
          const bytes = await readFile(join(agent.domain, rel))
          assert.equal(bytes.toString('utf8'), text, 'the deliverable is on disk, byte for byte')
          const state = (await agent.ok('procedure_state', { run: 'd1' })).state
          assert.deepEqual(state.artifacts.sop, {
            status: 'validated',
            value: rel,
            rev: createHash('sha256').update(bytes).digest('hex'),
            step: 'write',
            caption: 'SOP',
          })
          assert.equal(state.steps.write.status, 'done')
          assert.equal(state.currentStep, 'publish')
          assert.ok((await stat(join(agent.domain, rel))).isFile())
        } finally {
          page.close()
        }
      } finally {
        await agent.close()
      }
    },
  )
})

describe('the shared changes dialog uses its reviewer field before saving', () => {
  it(
    'keeps the identity in the dialog and refuses empty or placeholder names',
    TIMEOUT,
    async () => {
      const agent = await agentSession('review')
      try {
        await agent.ok('procedure_start', {
          procedure: 'review',
          params: { doc: 'spec' },
          run: 'r1',
        })
        await agent.ok('procedure_record', { run: 'r1', action: 'start', step: 'draft' })
        await agent.ok('procedure_record', { run: 'r1', action: 'complete', step: 'draft' })
        const exported = await agent.call('regenerate_console', {})
        const page = await openConsoleElsewhere(exported.console.path)
        try {
          await page.openWaitingRun()
          page.click(page.document.querySelector('[data-proc-outcome="approve"]'))
          assert.equal(page.storedName(), null, 'a fresh console knows nobody')
          const inbox = await tempDir('nn-inbox-')

          // Closing without copying or saving leaves the reviewer unset.
          assert.equal(await page.send(inbox, { name: null }), null)
          assert.equal(page.storedName(), null)

          // Empty values and the placeholder do not produce a file or set the reviewer.
          for (const refused of ['', '   ', 'reviewer', 'Reviewer']) {
            assert.equal(await page.send(inbox, { name: refused }), null)
            assert.equal(page.downloads(), 0)
            assert.equal(page.storedName(), null)
          }

          // A real name is kept, and the saved file imports with no author from the agent.
          const saved = await page.send(inbox, { name: '  Ana Perez  ' })
          assert.equal(page.storedName(), 'Ana Perez')
          const imported = await agent.call('import_console', {
            path: saved,
            apply: true,
            consume: true,
          })
          assert.equal(imported.ok, true, JSON.stringify(imported).slice(0, 500))
          assert.equal(
            (await agent.ok('procedure_state', { run: 'r1' })).state.currentStep,
            'publish',
          )

          // The same stored identity remains the default on the next handoff.
          page.click(page.document.querySelector('#nn-view-tabs .nn-tab[data-tab="procedure"]'))
          page.click(page.document.querySelector('[data-nn="export-menu"]'))
          assert.equal(page.namePrompt(), null, 'no second prompt')
          assert.equal(page.document.querySelector('[data-nn="identifier"]').value, 'Ana Perez')
        } finally {
          page.close()
        }
      } finally {
        await agent.close()
      }
    },
  )
})
