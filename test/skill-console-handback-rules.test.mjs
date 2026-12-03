/**
 * test/skill-console-handback-rules.test.mjs
 *
 * UP-19: agents ran `node scripts/preflight-check.js` from a domaiNN folder (no such file
 * there), regex-parsed attached consoles instead of importing them, and asked for console
 * reviews without a link or by naming buttons the console did not have. The skills now say
 * otherwise; this keeps them saying it.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const skill = (name) => readFileSync(join(root, 'skills', name, 'SKILL.md'), 'utf8')

/** The prose an agent follows, without the generator markers that name repo scripts. */
const withoutGeneratorMarkers = (text) => text.replace(/<!-- \/?generated:[^>]*-->/g, '')

test('user-facing skills never run a script by a path relative to the current directory', () => {
  for (const name of ['nn-preflight', 'nn-innfo', 'nn-update']) {
    const text = withoutGeneratorMarkers(skill(name))
    assert.doesNotMatch(text, /(^|[\s`(])node scripts\//m, `${name}: bare node scripts/…`)
    // Inside a repository checkout only, and then it is said so explicitly.
    const repoRelative = text.match(/node skills\/[^\s`]+/g) || []
    for (const hit of repoRelative)
      assert.match(
        text,
        /Only inside a cogNNitive repository checkout/,
        `${name}: ${hit} without the checkout caveat`,
      )
  }
})

test('nn-innfo imports an attached console and always links the console it asks about', () => {
  const text = skill('nn-innfo')
  assert.match(text, /An attached console is imported, never parsed/)
  assert.match(text, /nn-mcp_import_console/)
  assert.match(text, /Always link the console/)
  assert.match(text, /file:\/\/\//)
  assert.match(text, /Never cite a control you have not verified/)
})

test('nn-console names the hand-back menu as it is and carries the same hard rules', () => {
  const text = skill('nn-console')
  assert.match(text, /\*\*Save to changes\/\*\*/)
  assert.match(text, /file:\/\/\/…\/domaiNN_console\.html/)
  assert.match(text, /Never name a button or menu entry you have not verified/)
  assert.match(text, /read with `import_console`, never by parsing its HTML/)
})
