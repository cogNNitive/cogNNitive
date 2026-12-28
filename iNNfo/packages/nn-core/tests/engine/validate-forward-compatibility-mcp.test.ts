import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { validateKnowledge } from '../../src/changeset/engine/validate.js'
import { writeFile, rm, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * The MCP validate tool must keep a document VALID (valid: true, empty errors) and
 * stay silent (no warning) when the only finding is a property the installed
 * bluepriNNt does not declare (Concept Extension rule 7 / Q2: upstream validators
 * ignore unknown extension fields silently).
 */
describe('validate_knowledge forward compatibility through the MCP engine', () => {
  const tmpDir = resolve('./test-tmp-validate-forward-compat')
  const level1Path = join(tmpDir, 'iNNfo_V_1-0_NN.md')
  const level1Url = pathToFileURL(level1Path).href
  const blueprintPath = join(tmpDir, 'bp_spec_NN.md')

  beforeAll(async () => {
    await mkdir(tmpDir, { recursive: true })
    await writeFile(
      level1Path,
      `---
spec_version: V_1-0
level: 1
title: Level 1 Spec
---
# Level 1 Spec
`,
      'utf-8',
    )
    await writeFile(
      blueprintPath,
      `---
spec_version: "V_0-5-0"
level: 2
parent_spec:
  name: "iNNfo_V_1-0"
  url: ${level1Url}
title: "Task Blueprint"
blueprint_version: "V_0-1-0"
---
# NN Concept Definition
## NN Concept Definition: Task

# NN Field Definition
## NN Field Definition: title
concept:: Task
type:: string
`,
      'utf-8',
    )
  })

  afterAll(async () => {
    await rm(tmpDir, { recursive: true, force: true })
  })

  it('a property the bluepriNNt does not declare is ignored silently without failing validation', async () => {
    const content = `---
spec_version: "V_0-5-0"
level: 3
parent_spec:
  name: "bp"
  url: ${pathToFileURL(blueprintPath).href}
title: "Newer Knowledge"
knowledge_version: "V_0-1-0"
---
# NN Task

## NN Task: Do Work
slug:: do-work
title:: Work
later-field:: still here
`
    const result = await validateKnowledge(tmpDir, 'model_NN.md', content)

    expect(result.errors).toEqual([])
    expect(result.valid).toBe(true)
    const warned = result.warnings.find((w) => w.message.includes('"later-field" is not declared'))
    expect(warned).toBeUndefined()
  })
})
