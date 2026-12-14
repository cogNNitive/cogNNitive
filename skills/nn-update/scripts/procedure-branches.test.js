#!/usr/bin/env node

/**
 * skills/nn-update/scripts/procedure-branches.test.js
 *
 * `migrate-domain.js --procedure-branches` rewrites a domaiNN's procedure documents from the
 * retired target-side `condition::` to a labelled `next::` on the source step.
 */

const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const { migrateProcedureText } = require('./lib/procedure-branches.js')
const { rewriteProcedureBranches } = require('./migrate-domain.js')

const MIGRATE_CLI = path.join(__dirname, 'migrate-domain.js')

const doc = (body) => `---\nlevel: 3\ntitle: "t"\n---\n\n# NN Step\n\n${body}`

async function main() {
  // 1. An outcome condition moves to the decision step's next, with the original reference style.
  {
    const before = doc(`## NN Step: Pick
slug:: pick
step_type:: decision
next:: [[a]], [[b]]

## NN Step: A
slug:: a
condition:: outcome == bind

## NN Step: B
slug:: b
condition:: outcome == export
`)
    const r = migrateProcedureText(before)
    assert.strictEqual(
      r.text,
      doc(`## NN Step: Pick
slug:: pick
step_type:: decision
next:: [bind → [[a]], export → [[b]]]

## NN Step: A
slug:: a

## NN Step: B
slug:: b
`),
    )
    assert.deepStrictEqual(
      r.outcomes.map((o) => [o.from, o.to, o.token]),
      [
        ['pick', 'a', 'bind'],
        ['pick', 'b', 'export'],
      ],
    )
    console.log('✔ outcome conditions become labels on the source step')
  }

  // 2. @-addresses, bracket lists and every source of a target are handled; a loop is labelled.
  {
    const before = doc(`## NN Step: Draft
slug:: draft
next:: @review

## NN Step: Review
slug:: review
step_type:: decision
next:: [@publish, @redraft]

## NN Step: Publish
slug:: publish
condition:: outcome == approve

## NN Step: Redraft
slug:: redraft
condition:: outcome == send-back
next:: @review
`)
    const r = migrateProcedureText(before)
    assert.match(r.text, /^next:: \[approve → @publish, send-back → @redraft\]$/m)
    assert.doesNotMatch(r.text, /condition::/)
    assert.match(r.text, /^slug:: redraft\nnext:: @review$/m)
    console.log('✔ @addresses and loops migrate')
  }

  // 3. A precondition `[[x]] validated` becomes an input, merged into an existing input line.
  {
    const r = migrateProcedureText(
      doc(`## NN Step: Finish
slug:: finish
step_type:: event
condition:: [[report]] validated

## NN Step: Ship
slug:: ship
input:: @brief
condition:: @report validated
`),
    )
    assert.match(r.text, /slug:: finish\nstep_type:: event\ninput:: @report\n/)
    assert.match(r.text, /slug:: ship\ninput:: @brief, @report\n/)
    assert.doesNotMatch(r.text, /condition::/)
    assert.deepStrictEqual(
      r.preconditions.map((p) => [p.step, p.artifact]),
      [
        ['finish', 'report'],
        ['ship', 'report'],
      ],
    )
    console.log('✔ artifact conditions become input lines')
  }

  // 4. A prose condition moves into the step body; nothing else of the step changes.
  {
    const r = migrateProcedureText(
      doc(`## NN Step: Start
slug:: start
executor:: human
condition:: Ingestion workflow triggered
Open the queue.
`),
    )
    assert.strictEqual(
      r.text,
      doc(`## NN Step: Start
slug:: start
executor:: human

Precondition: Ingestion workflow triggered.
Open the queue.
`),
    )
    assert.deepStrictEqual(
      r.prose.map((p) => p.step),
      ['start'],
    )
    console.log('✔ prose conditions move to the body')
  }

  // 5. A condition nobody points at, and a target of an already-labelled edge, are reported.
  {
    const r = migrateProcedureText(
      doc(`## NN Step: Orphan
slug:: orphan
condition:: outcome == bind
`),
    )
    assert.doesNotMatch(r.text, /condition::/)
    assert.deepStrictEqual(
      r.unresolved.map((u) => [u.step, u.reason]),
      [['orphan', 'no-source']],
    )
    console.log('✔ an outcome condition with no source step is reported')
  }

  // 6. CRLF documents keep their line endings, and a second run changes nothing.
  {
    const before = doc(`## NN Step: Pick
slug:: pick
next:: [[a]], [[b]]

## NN Step: A
slug:: a
condition:: outcome == yes

## NN Step: B
slug:: b
condition:: outcome == no
`).replace(/\n/g, '\r\n')
    const once = migrateProcedureText(before)
    assert.ok(once.text.includes('next:: [yes → [[a]], no → [[b]]]\r\n'))
    assert.ok(!/[^\r]\n/.test(once.text), 'every line ending is still CRLF')
    const twice = migrateProcedureText(once.text)
    assert.strictEqual(twice.text, once.text)
    console.log('✔ CRLF is preserved and the rewrite is idempotent')
  }

  // 7. Domain rewrite: dry run writes nothing, --apply rewrites procedure documents only.
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-branches-'))
    try {
      const k = path.join(dir, 'kNNowledge')
      const pkg = path.join(dir, 'specs', 'bluepriNNts', 'procedures')
      fs.mkdirSync(k, { recursive: true })
      fs.mkdirSync(pkg, { recursive: true })
      const text = doc(`## NN Step: Pick
slug:: pick
next:: [[a]], [[b]]

## NN Step: A
slug:: a
condition:: outcome == yes

## NN Step: B
slug:: b
condition:: outcome == no
`)
      const file = path.join(k, 'x_procedures_NN.md')
      const packaged = path.join(pkg, 'y_procedures_NN.md')
      fs.writeFileSync(file, text)
      fs.writeFileSync(packaged, text)

      const dry = await rewriteProcedureBranches(dir, { dryRun: true })
      assert.deepStrictEqual(
        dry.rewritten.map((r) => r.file),
        ['kNNowledge/x_procedures_NN.md'],
      )
      assert.strictEqual(fs.readFileSync(file, 'utf8'), text, 'a dry run writes nothing')

      const cli = spawnSync(
        process.execPath,
        [MIGRATE_CLI, '--domain-dir', dir, '--procedure-branches', '--apply', '--json'],
        { encoding: 'utf8' },
      )
      assert.strictEqual(cli.status, 0, cli.stderr)
      assert.ok(JSON.parse(cli.stdout).rewritten.length === 1)
      assert.match(fs.readFileSync(file, 'utf8'), /next:: \[yes → \[\[a\]\], no → \[\[b\]\]\]/)
      assert.strictEqual(fs.readFileSync(packaged, 'utf8'), text, 'hydrated packages are untouched')
      console.log('✔ rewriteProcedureBranches and --procedure-branches')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
