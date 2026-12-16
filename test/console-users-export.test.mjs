import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, rm, copyFile, symlink } from 'node:fs/promises'
import { join, dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { planDomainScaffold } from '@cognnitive/nn-core'
import { runExportConsole } from '../scripts/export-console.mjs'
import { modelOf } from './helpers/console-slots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const usersSpec = resolve(here, '..', 'iNNfo', 'specs', 'bluepriNNts', 'users', 'spec_NN.md')

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

const BAD_AVATARS = {
  big: 'avatars/big.png',
  missing: 'avatars/none.png',
  outside: '../outside.png',
  mislabelled: 'avatars/fake.png',
  svg: 'avatars/logo.svg',
  linked: 'avatars/linked.png',
}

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
avatar:: avatars/ana.png
${Object.entries(BAD_AVATARS)
  .map(([slug, path]) => `\n## NN User: ${slug}\nslug:: ${slug}\navatar:: ${path}\n`)
  .join('')}`

describe('users reach the domaiNN console (#1637)', () => {
  let root
  let outsideFile
  let linkSkipped = false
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
    await mkdir(join(root, 'avatars'), { recursive: true })
    await writeFile(join(root, 'avatars', 'ana.png'), PNG_1PX)
    await writeFile(
      join(root, 'avatars', 'big.png'),
      Buffer.concat([PNG_1PX, Buffer.alloc(49 * 1024)]),
    )
    await writeFile(join(root, 'avatars', 'fake.png'), 'not an image', 'utf8')
    await writeFile(
      join(root, 'avatars', 'logo.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
      'utf8',
    )
    outsideFile = join(dirname(root), `outside-${process.pid}.png`)
    await writeFile(outsideFile, PNG_1PX)
    try {
      await symlink(outsideFile, join(root, 'avatars', 'linked.png'))
    } catch {
      linkSkipped = true
    }
  })
  after(async () => {
    await rm(root, { recursive: true, force: true })
    await rm(outsideFile, { force: true })
  })

  it('a scaffolded domaiNN with a users document exports its User elements', async () => {
    const res = await runExportConsole([root, '--domain', '--no-open'], { open: false })
    assert.equal(res.exitCode, 0, res.stderr)
    const model = modelOf(await readFile(join(root, 'domaiNN_console.html'), 'utf8'))
    const users = model.elements.filter((e) => e.concept === 'User')
    assert.ok(['ana', 'lucas'].every((slug) => users.some((u) => u.slug === slug)))
    const lucas = users.find((u) => u.slug === 'lucas')
    assert.equal(lucas.name, 'Lucas Cervera')
    assert.equal(lucas.fields.role, 'admin')
  })

  it('embeds a user avatar under the cap and omits every unsafe one', async () => {
    const res = await runExportConsole([root, '--domain', '--no-open'], { open: false })
    assert.equal(res.exitCode, 0, res.stderr)
    const model = modelOf(await readFile(join(root, 'domaiNN_console.html'), 'utf8'))
    const user = (slug) => model.elements.find((e) => e.concept === 'User' && e.slug === slug)
    assert.deepEqual(user('ana').avatarData, {
      mime: 'image/png',
      data: PNG_1PX.toString('base64'),
    })
    assert.equal(user('lucas').avatarData, undefined, 'no avatar field, no data')
    for (const slug of Object.keys(BAD_AVATARS)) {
      if (slug === 'linked' && linkSkipped) continue
      assert.equal(user(slug).avatarData, undefined, `${slug} avatar is not embedded`)
      assert.match(res.stderr, new RegExp(`avatar of user "${slug}"`))
    }
  })
})
