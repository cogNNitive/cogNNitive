import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm, copyFile } from 'node:fs/promises'
import { join, dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { planDomainScaffold } from '@cognnitive/nn-core'
import { runExportConsole } from '../scripts/export-console.mjs'
import { modelOf } from './helpers/console-slots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const usersSpec = resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'users', 'spec_NN.md')

export const USERS_DOC = `---
spec_version: "V_0-5-0"
level: 3
parent_spec:
  name: "users"
  url: "specs/bluepriNNts/users/spec_NN.md"
knowledge_slug: "users"
knowledge_version: "V_0-1-0"
blueprint_version: "V_0-1-0"
title: "Users"
---

# NN User
## NN User: Lucas Cervera
slug:: lucas
role:: admin
steward_of:: [blueprint:innovation]

## NN User: Ana Ruiz
slug:: ana
role:: member
`

describe('users reach the domaiNN console (#1637)', () => {
  let root
  before(async () => {
    root = await mkdtemp(join(tmpdir(), 'nn-users-'))
    const plan = planDomainScaffold({ name: 'Users Lab' })
    for (const d of plan.dirs) await mkdir(join(root, d), { recursive: true })
    for (const f of plan.files) {
      await mkdir(dirname(join(root, f.path)), { recursive: true })
      await writeFile(join(root, f.path), f.content, 'utf8')
    }
    await mkdir(join(root, 'specs', 'bluepriNNts', 'users'), { recursive: true })
    await copyFile(usersSpec, join(root, 'specs', 'bluepriNNts', 'users', 'spec_NN.md'))
    await writeFile(join(root, 'kNNowledge', 'users_NN.md'), USERS_DOC, 'utf8')
  })
  after(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('a scaffolded domaiNN with a users document exports its User elements', async () => {
    const res = await runExportConsole([root, '--domain', '--no-open'], { open: false })
    assert.equal(res.exitCode, 0, res.stderr)
    const model = modelOf(await readFile(join(root, 'domaiNN_console.html'), 'utf8'))
    const users = model.elements.filter((e) => e.concept === 'User')
    assert.deepEqual(users.map((u) => u.slug).sort(), ['ana', 'lucas'])
    const lucas = users.find((u) => u.slug === 'lucas')
    assert.equal(lucas.name, 'Lucas Cervera')
    assert.equal(lucas.fields.role, 'admin')
  })
})
