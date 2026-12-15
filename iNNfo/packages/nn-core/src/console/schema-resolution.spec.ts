import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import { resolveConsoleSchema } from './schema-resolution.js'

const HOST_BLUEPRINT = `---
level: 2
spec_version: V_0-3-0
title: "Business"
---

# NN Concept Definition
## NN Concept Definition: Mission
type:: text

# NN Concept Definition
## NN Concept Definition: Service
type:: list
`

const GLOBAL_BLUEPRINT = `---
level: 2
spec_version: V_0-3-0
title: "Global Business"
---

# NN Concept Definition
## NN Concept Definition: GlobalOnly
type:: text
`

/**
 * A flat, domain-local blueprint whose filename derives a family
 * (`resources_innfo`) that no blueprint name matches, so only reading
 * `parent_spec.url` as a path can resolve it.
 */
const FLAT_BLUEPRINT = `---
level: 2
spec_version: V_0-3-0
title: "Resources"
---

# NN Concept Definition
## NN Concept Definition: Resource
type:: list
`

describe('resolveConsoleSchema', () => {
  let rootDir: string
  let globalDir: string
  let skillsDir: string

  beforeEach(() => {
    rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'console-schema-root-'))
    globalDir = fs.mkdtempSync(path.join(os.tmpdir(), 'console-schema-global-'))
    skillsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'console-schema-skills-'))
  })

  afterEach(() => {
    fs.rmSync(rootDir, { recursive: true, force: true })
    fs.rmSync(globalDir, { recursive: true, force: true })
    fs.rmSync(skillsDir, { recursive: true, force: true })
  })

  function writePackage(base: string, content: string): string {
    const dir = path.join(rootDir, 'specs', 'bluepriNNts', base)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'spec_NN.md'), content)
    return dir
  }

  it('resolves the workspace package and derives its schema (workspace beats global)', async () => {
    writePackage('business', HOST_BLUEPRINT)
    const globalBusiness = path.join(globalDir, 'business')
    fs.mkdirSync(globalBusiness, { recursive: true })
    fs.writeFileSync(path.join(globalBusiness, 'spec_NN.md'), GLOBAL_BLUEPRINT)

    const result = await resolveConsoleSchema({
      rootDir,
      parentName: 'business',
      globalDir,
      skillsDir,
    })

    expect(result.schemaSource).toBe('blueprint')
    const names = result.schema?.concepts.map((c) => c.name)
    expect(names).toEqual(['Mission', 'Service'])
  })

  it('reads a workspace-relative parent_spec.url before any name matching', async () => {
    fs.mkdirSync(path.join(rootDir, 'specs'), { recursive: true })
    fs.writeFileSync(path.join(rootDir, 'specs', 'resources_iNNfo_NN.md'), FLAT_BLUEPRINT)

    const result = await resolveConsoleSchema({
      rootDir,
      parentName: 'resources',
      parentUrl: 'specs/resources_iNNfo_NN.md',
      globalDir,
      skillsDir,
    })

    expect(result.schemaSource).toBe('blueprint')
    expect(result.schema?.concepts.map((c) => c.name)).toEqual(['Resource'])
    expect(result.warnings).toEqual([])
  })

  it('refuses a parent_spec.url that escapes the domaiNN root', async () => {
    const outside = path.join(path.dirname(rootDir), `escaped-${path.basename(rootDir)}.md`)
    fs.writeFileSync(outside, FLAT_BLUEPRINT)
    try {
      const result = await resolveConsoleSchema({
        rootDir,
        parentName: 'resources',
        parentUrl: `../${path.basename(outside)}`,
        globalDir,
        skillsDir,
      })

      expect(result.schemaSource).toBe('derived')
    } finally {
      fs.rmSync(outside, { force: true })
    }
  })

  it('falls back to the canonical registry when no workspace or global package exists', async () => {
    const result = await resolveConsoleSchema({
      rootDir,
      parentName: 'blank',
      globalDir,
      skillsDir,
    })

    expect(result.schemaSource).toBe('blueprint')
    expect(result.schema?.concepts.length).toBeGreaterThan(0)
  })

  it('composes a recursive include resolved through the same workspace chain', async () => {
    writePackage(
      'host-pkg',
      `---
level: 2
spec_version: V_0-3-0
title: "Host"
includes:
  - name: "extra-pkg"
    url: ""
---

# NN Concept Definition
## NN Concept Definition: HostConcept
type:: text
`,
    )
    writePackage(
      'extra-pkg',
      `---
level: 2
spec_version: V_0-3-0
title: "Extra"
---

# NN Concept Definition
## NN Concept Definition: ExtraConcept
type:: list
`,
    )

    const result = await resolveConsoleSchema({
      rootDir,
      parentName: 'host-pkg',
      globalDir,
      skillsDir,
    })

    expect(result.schemaSource).toBe('blueprint')
    const names = result.schema?.concepts.map((c) => c.name).sort()
    expect(names).toEqual(['ExtraConcept', 'HostConcept'])
  })

  it('degrades gracefully to the derived schema when nothing resolves', async () => {
    const result = await resolveConsoleSchema({
      rootDir,
      parentName: 'totally-unresolvable-xyz',
      globalDir,
      skillsDir,
    })

    expect(result.schemaSource).toBe('derived')
    expect(result.schema).toBeUndefined()
    expect(result.warnings.length).toBeGreaterThan(0)
  })

  it('resolves a stale versioned parent_spec by family (canonical fallback) and warns', async () => {
    const result = await resolveConsoleSchema({
      rootDir,
      parentName: 'blank_V_0-1-0',
      globalDir,
      skillsDir,
    })

    expect(result.schemaSource).toBe('blueprint')
    expect(result.schema?.concepts.length).toBeGreaterThan(0)
    expect(result.warnings.some((w) => w.includes('blank_V_0-1-0'))).toBe(true)
  })

  it('warns when the referenced version differs from the blueprint, silently otherwise', async () => {
    writePackage(
      'procedures',
      `---
level: 2
spec_version: V_0-3-0
blueprint_version: "V_0-3-3"
title: "Procedures"
---

# NN Concept Definition
## NN Concept Definition: Procedure
type:: list
`,
    )

    const stale = await resolveConsoleSchema({
      rootDir,
      parentName: 'procedures_V_0-3-2',
      globalDir,
      skillsDir,
    })
    expect(stale.schemaSource).toBe('blueprint')
    expect(
      stale.warnings.some((w) => w.includes('procedures_V_0-3-2') && w.includes('V_0-3-3')),
    ).toBe(true)
    // #694: the warning names the ONE parent_spec.name that also satisfies produce,
    // so the console and the produce gate never ask for two different values.
    expect(stale.warnings.some((w) => w.includes("parent_spec.name to 'procedures_V_0-3-3'"))).toBe(
      true,
    )
    expect(stale.warnings.some((w) => w.includes("blueprint_version: 'V_0-3-3'"))).toBe(true)

    const current = await resolveConsoleSchema({
      rootDir,
      parentName: 'procedures_V_0-3-3',
      globalDir,
      skillsDir,
    })
    expect(current.schemaSource).toBe('blueprint')
    expect(current.warnings).toEqual([])
  })

  /**
   * #1601: a package procedure runnable without a `procedures:` declaration is listed by the
   * console catalog. The package's own `procedures/` folder is where a run finds it; the
   * catalog reads the same documents, under the same `procedureIdOf` rule, so what
   * `procedure_start` accepts is what the console shows.
   */
  describe('package procedures not declared in frontmatter (#1601)', () => {
    const UNDECLARED_PKG = `---
level: 2
spec_version: V_0-3-0
blueprint_version: "V_0-1-0"
title: "Host"
---

# NN Concept Definition
## NN Concept Definition: Mission
type:: text
`
    const procDoc = (title: string, extra = ''): string =>
      `---\nlevel: 3\ntitle: "${title}"\nknowledge_version: "V_0-1-0"\n${extra}---\n\n# NN Procedure\n`

    function writePackageProcs(
      base: string,
      files: Record<string, string>,
      content = UNDECLARED_PKG,
    ): string {
      const dir = writePackage(base, content)
      fs.mkdirSync(path.join(dir, 'procedures'), { recursive: true })
      for (const [name, text] of Object.entries(files)) {
        fs.writeFileSync(path.join(dir, 'procedures', name), text)
      }
      return dir
    }

    it('lists the procedures a package ships in its procedures/ folder, with their docs and defs', async () => {
      writePackageProcs('host', {
        'generate_document_from_template_procedures_NN.md': procDoc(
          'Generate Document From Template',
        ),
        'document_sop_procedures_NN.md': procDoc('Document SOP'),
      })

      const result = await resolveConsoleSchema({
        rootDir,
        parentName: 'host',
        globalDir,
        skillsDir,
      })

      const byId = new Map(result.procedures.map((p) => [p.id, p]))
      expect(byId.get('generate-document-from-template')).toMatchObject({
        name: 'Generate Document From Template',
        path: 'procedures/generate_document_from_template_procedures_NN.md',
        def: {
          scope: 'bluepriNNt:host',
          doc: 'procedures/generate_document_from_template_procedures_NN.md',
        },
      })
      expect(byId.get('document-sop')).toMatchObject({
        name: 'Document SOP',
        path: 'procedures/document_sop_procedures_NN.md',
      })
    })

    it('keeps the inferred name when a procedure document has no frontmatter title', async () => {
      writePackageProcs('host', {
        'no_title_procedures_NN.md':
          '---\nlevel: 3\nknowledge_version: "V_0-1-0"\n---\n\n# NN Procedure\n',
      })

      const result = await resolveConsoleSchema({
        rootDir,
        parentName: 'host',
        globalDir,
        skillsDir,
      })

      // No `title` in the document: the entry carries the stem, not `undefined` and not `_NN`.
      // (The discovery in `list_blueprint_procedures` title-cases the same stem; the console
      // entry is never shown bare.)
      const entry = result.procedures.find((p) => p.id === 'no-title')
      expect(entry?.path).toBe('procedures/no_title_procedures_NN.md')
      expect(entry?.name).toBeTruthy()
      expect(entry?.name).not.toMatch(/_NN/)
    })

    it('synthesizes the guide from an undeclared usage document, so every undeclared package lists it', async () => {
      // The shipped `procedures` and `domaiNN` packages carry usage_procedures_NN.md but no
      // `procedures:` array: the guide must still be listed, first, once.
      writePackageProcs('host', {
        'usage_procedures_NN.md': procDoc('Using the Host Blueprint'),
        'generate_document_from_template_procedures_NN.md': procDoc(
          'Generate Document From Template',
        ),
      })

      const result = await resolveConsoleSchema({
        rootDir,
        parentName: 'host',
        globalDir,
        skillsDir,
      })

      expect(result.procedures[0]).toMatchObject({
        id: 'host-usage',
        name: 'Getting started (host)',
        path: 'procedures/usage_procedures_NN.md',
        guide: true,
      })
      expect(result.procedures.filter((p) => p.id === 'usage' || p.guide)).toHaveLength(1)
    })

    it('keeps only the one procedure-document rule on disk: catalogs, specs and unsuffixed docs are not procedures', async () => {
      writePackageProcs('host', {
        'real_procedures_NN.md': procDoc('Real Procedure'),
        'procedures_NN.md': procDoc('Not a procedure id'),
        'spec_NN.md': procDoc('Spec'),
        'notes.md': procDoc('Notes'),
      })

      const result = await resolveConsoleSchema({
        rootDir,
        parentName: 'host',
        globalDir,
        skillsDir,
      })

      expect(result.procedures.map((p) => [p.id, p.path])).toEqual([
        ['real', 'procedures/real_procedures_NN.md'],
      ])
    })

    it('keeps one entry per procedure a frontmatter entry and the procedures/ folder both name', async () => {
      writePackageProcs(
        'host',
        { 'document_sop_procedures_NN.md': procDoc('Document SOP') },
        `---
level: 2
spec_version: V_0-3-0
blueprint_version: "V_0-1-0"
title: "Host"
procedures:
  - id: document-sop
    name: "Declared name"
    path: procedures/document_sop_procedures_NN.md
---
`,
      )

      const result = await resolveConsoleSchema({
        rootDir,
        parentName: 'host',
        globalDir,
        skillsDir,
      })

      expect(result.procedures.filter((p) => p.id === 'document-sop')).toEqual([
        expect.objectContaining({
          id: 'document-sop',
          name: 'Declared name',
          path: 'procedures/document_sop_procedures_NN.md',
        }),
      ])
    })

    it('includes undeclared procedures of transitively included blueprints too', async () => {
      writePackageProcs(
        'host',
        {},
        `---
level: 2
spec_version: V_0-3-0
title: "Host"
includes:
  - name: "extra"
    url: ""
---

# NN Concept Definition
## NN Concept Definition: HostConcept
type:: text
`,
      )
      writePackageProcs('extra', {
        'host_helper_procedures_NN.md': procDoc('Host Helper'),
      })

      const result = await resolveConsoleSchema({
        rootDir,
        parentName: 'host',
        globalDir,
        skillsDir,
      })

      expect(result.procedures.find((p) => p.id === 'host-helper')).toMatchObject({
        path: 'procedures/host_helper_procedures_NN.md',
        def: { scope: 'bluepriNNt:extra' },
      })
    })
  })
})
