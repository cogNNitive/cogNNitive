import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  hydrateBlueprint,
  listBlueprintSkills,
  listBlueprintProcedures,
} from '../src/tools/spec.js'

// Issue #611: after a bluepriNNt package was hydrated into a domaiNN,
// list_blueprint_skills returned [] although the package ships skills/<name>/,
// and list_blueprint_procedures only knew the procedures of the copied spec.
// Hydration copied spec_NN.md alone; the hydrated workspace package then wins
// resolution over the global install and has no skills/ or procedures/.

const SPEC = `---
spec_version: "V_0-5-0"
level: 2
blueprint_version: "V_1-2-0"
title: "Fixture App"
procedures:
  - id: "create-thing"
    name: "Create a Thing"
    path: "procedures/create_thing_procedures_NN.md"
---

# NN concept: Thing
* name:: text
`

const PROCEDURE = `---
title: "Create a Thing"
---

# Create a Thing
`

const SKILL = `---
name: nn-fixture
version: 1.0.0
description: Fixture skill shipped inside the package.
---

# nn-fixture
`

// Bytes that are not valid UTF-8: a text-only copy would corrupt them.
const BINARY = Buffer.from([0x00, 0xff, 0xfe, 0x80, 0x81, 0x10, 0x00, 0xc3])

/** A retired sample: a full Level-3 document, which is why it reads as a domain model. */
const SAMPLE = `---
level: 3
blueprint_version: "V_1-2-0"
parent_spec:
  name: "fixturebp_V_1-2-0"
  url: "https://example.invalid/specs/bluepriNNts/fixturebp/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Fixture sample"
---

# A sample, not a domain model
`

describe('hydrateBlueprint copies the whole bluepriNNt package (#611)', () => {
  let scratch: string
  let rootDir: string
  let globalDir: string
  let skillsDir: string

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), 'nn-hydrate-pkg-'))
    rootDir = join(scratch, 'domain')
    globalDir = join(scratch, 'global')
    skillsDir = join(scratch, 'skills')
    const pkg = join(globalDir, 'fixturebp')
    await mkdir(join(pkg, 'procedures'), { recursive: true })
    await mkdir(join(pkg, 'skills', 'nn-fixture', 'scripts'), { recursive: true })
    await mkdir(join(pkg, 'skills', 'nn-fixture', 'node_modules', 'dep'), { recursive: true })
    await mkdir(join(pkg, 'assets'), { recursive: true })
    await mkdir(join(rootDir, 'specs'), { recursive: true })
    await mkdir(skillsDir, { recursive: true })
    await writeFile(join(pkg, 'spec_NN.md'), SPEC)
    await writeFile(join(pkg, 'procedures', 'create_thing_procedures_NN.md'), PROCEDURE)
    await writeFile(join(pkg, 'procedures', 'usage_procedures_NN.md'), '# Usage\n')
    await writeFile(join(pkg, 'skills', 'nn-fixture', 'SKILL.md'), SKILL)
    await writeFile(join(pkg, 'skills', 'nn-fixture', 'scripts', 'run.mjs'), 'export {}\n')
    await writeFile(join(pkg, 'skills', 'nn-fixture', 'node_modules', 'dep', 'index.js'), '')
    await writeFile(join(pkg, 'assets', 'clip.mp4'), BINARY)
  })

  afterEach(async () => {
    await rm(scratch, { recursive: true, force: true })
  })

  it('a hydrated package lists the skills it ships under skills/<name>/SKILL.md', async () => {
    const res = await hydrateBlueprint(rootDir, 'fixturebp', { globalDir, skillsDir })
    expect(res.success).toBe(true)

    const { skills } = await listBlueprintSkills(rootDir, { blueprint_name: 'fixturebp' })
    const names = skills.map((s) => s.name)
    expect(names).toEqual(['nn-fixture'])
    const skill = skills[0] as { embedded?: boolean; path: string; version?: string }
    expect(skill.embedded).toBe(true)
    expect(skill.version).toBe('1.0.0')
    // The listed skill is the hydrated copy inside the domaiNN, not the global install.
    expect(skill.path.startsWith(join(rootDir, 'specs', 'bluepriNNts', 'fixturebp'))).toBe(true)
    expect(existsSync(join(skill.path, 'scripts', 'run.mjs'))).toBe(true)
  })

  it('a hydrated package lists its frontmatter procedures and its procedures/ documents', async () => {
    await hydrateBlueprint(rootDir, 'fixturebp', { globalDir, skillsDir })

    const { procedures } = await listBlueprintProcedures(rootDir, { blueprint_name: 'fixturebp' })
    const ids = procedures
      .filter((p) => p.status === 'selected')
      .map((p) => p.id)
      .sort()
    expect(ids).toEqual(['create-thing', 'fixturebp-usage'])
  })

  it('copies binary assets byte for byte and leaves node_modules behind', async () => {
    const res = await hydrateBlueprint(rootDir, 'fixturebp', { globalDir, skillsDir })
    const pkgDir = res.targetPath

    expect(await readFile(join(pkgDir, 'assets', 'clip.mp4'))).toEqual(BINARY)
    expect(existsSync(join(pkgDir, 'skills', 'nn-fixture', 'node_modules'))).toBe(false)
  })

  // Issue #52: a package ships no samples. An older install still carries `samples/`, and
  // copying it made the retired Ghostbusters models look like files the domaiNN owns: it
  // reached the console and, once copied, discovery could no longer tell them from a model.
  it('never copies a samples/ folder nor records it in the lock', async () => {
    const pkg = join(globalDir, 'fixturebp')
    await mkdir(join(pkg, 'samples'), { recursive: true })
    await writeFile(join(pkg, 'samples', 'Ghostbusters_fixturebp_NN.md'), SAMPLE)

    const res = await hydrateBlueprint(rootDir, 'fixturebp', { globalDir, skillsDir })
    expect(res.targetPath).toBe(join(rootDir, 'specs', 'bluepriNNts', 'fixturebp'))
    expect(existsSync(join(res.targetPath, 'samples'))).toBe(false)
    // The rest of the package contract still travels.
    expect(existsSync(join(res.targetPath, 'procedures', 'usage_procedures_NN.md'))).toBe(true)
    expect(existsSync(join(res.targetPath, 'assets', 'clip.mp4'))).toBe(true)

    const lock = JSON.parse(
      await readFile(join(rootDir, 'specs', 'bluepriNNts', '.blueprint-lock.json'), 'utf-8'),
    )
    expect(Object.keys(lock.blueprints.fixturebp.digests)).not.toContain(
      'samples/Ghostbusters_fixturebp_NN.md',
    )
    expect(
      Object.keys(lock.blueprints.fixturebp.digests).some((p) => p.startsWith('samples/')),
    ).toBe(false)
  })

  // Issue #1490: same version is not the same package. A republished package must reach the
  // domaiNN; an identical one must still not be rewritten.
  it('refreshes the same version when the installed package changed, and only then', async () => {
    const first = await hydrateBlueprint(rootDir, 'fixturebp', { globalDir, skillsDir })
    // One flat folder per bluepriNNt, versioned by blueprint_version in the lock.
    expect(first.targetPath).toBe(join(rootDir, 'specs', 'bluepriNNts', 'fixturebp'))
    expect(first.version).toBe('V_1-2-0')
    expect(await readFile(join(first.targetPath, 'spec_NN.md'), 'utf-8')).toBe(SPEC)
    expect(existsSync(join(first.targetPath, 'fixturebp_V_1-2-0_NN.md'))).toBe(false)

    // Byte-identical package: nothing is rewritten.
    const unchanged = await hydrateBlueprint(rootDir, 'fixturebp', { globalDir, skillsDir })
    expect(unchanged.targetPath).toBe(first.targetPath)
    expect(unchanged.message).toMatch(/nothing changed/)
    expect(
      await readFile(join(first.targetPath, 'skills', 'nn-fixture', 'SKILL.md'), 'utf-8'),
    ).toBe(SKILL)

    // The package is republished under the SAME version with a newer asset.
    await writeFile(join(globalDir, 'fixturebp', 'skills', 'nn-fixture', 'SKILL.md'), 'changed')
    const second = await hydrateBlueprint(rootDir, 'fixturebp', { globalDir, skillsDir })
    expect(second.targetPath).toBe(first.targetPath)
    expect(second.version).toBe('V_1-2-0')
    expect(
      await readFile(join(first.targetPath, 'skills', 'nn-fixture', 'SKILL.md'), 'utf-8'),
    ).toBe('changed')
    expect(second.message).not.toMatch(/nothing changed/)
  })
})
