/** Node adapter of `ObjectSource`: the objects of a domaiNN, read from its files. */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  isModelClosed,
  objectNotices,
  parseKnowledge,
  resolveBlueprintSchema,
  sha256Hex,
} from '../../index.js'
import type {
  ChangeLog,
  Concept,
  ObjectNotice,
  ObjectSource,
  ParsedKnowledge,
} from '../../index.js'
import { resolveBlueprintForKnowledge } from './knowledge-io.js'
import type { NodeDomainIndex } from './domain-index.js'
import { isInsideRoot } from './path-guard.js'

/** sha256 of a domaiNN file, `undefined` when it is absent or outside the root. */
function domainFileSha(rootDir: string, path: string): string | undefined {
  const absolute = join(rootDir, path)
  if (!isInsideRoot(rootDir, absolute)) return undefined
  try {
    return sha256Hex(readFileSync(absolute))
  } catch {
    return undefined
  }
}

/** Reads the objects of a domaiNN from its files; `loaded` answers first, by model id. */
export function domainObjectSource(
  rootDir: string,
  index: NodeDomainIndex,
  loaded: (id: string) => ParsedKnowledge | null | undefined = () => undefined,
  loadedIds: readonly string[] = [],
): ObjectSource {
  const cache = new Map<string, ParsedKnowledge | undefined>()
  const model = (id: string): ParsedKnowledge | undefined => {
    const held = loaded(id)
    if (held !== undefined) return held ?? undefined
    if (!cache.has(id)) {
      const path = index.pathOf(id)
      let parsed: ParsedKnowledge | undefined
      try {
        if (path && existsSync(path)) parsed = parseKnowledge(readFileSync(path, 'utf-8'))
      } catch {
        parsed = undefined
      }
      cache.set(id, parsed)
    }
    return cache.get(id)
  }
  return {
    model,
    *members(concept) {
      const ids = new Set([
        ...index.index.collection(concept).map((member) => String(member.modelId)),
        ...loadedIds,
      ])
      for (const id of ids) yield* model(id)?.elements.get(concept) ?? []
    },
    fileSha: (path) => domainFileSha(rootDir, path),
  }
}

/**
 * Every notice of the domaiNN's objects. Only concepts that declare a file field or
 * conditions are read, so a domaiNN that uses neither pays for no model.
 */
export async function domainObjectNotices(
  rootDir: string,
  index: NodeDomainIndex,
  log: ChangeLog,
): Promise<ObjectNotice[]> {
  const source = domainObjectSource(rootDir, index)
  const schemas = new Map<string, Promise<Concept[]>>()
  const notices: ObjectNotice[] = []
  for (const { input } of index.discovered) {
    const spec = input.frontmatter['parent_spec'] as { name?: string; url?: string } | undefined
    if (!spec?.name || isModelClosed(input.frontmatter)) continue
    const key = `${spec.name}\n${spec.url ?? ''}`
    const id = index.index.byPath(input.path)?.id
    if (!id) continue
    let concepts = schemas.get(key)
    if (!concepts) {
      concepts = objectConcepts(rootDir, { frontmatter: input.frontmatter } as ParsedKnowledge)
      schemas.set(key, concepts)
    }
    for (const concept of await concepts) {
      const document = source.model(id)
      for (const element of document?.elements.get(concept.name) ?? [])
        notices.push(
          ...objectNotices({ source, log }, { model: id, document: document!, concept, element }),
        )
    }
  }
  return notices
}

async function objectConcepts(rootDir: string, model: ParsedKnowledge): Promise<Concept[]> {
  try {
    const { template, resolveInclude } = await resolveBlueprintForKnowledge(rootDir, model)
    if (!template) return []
    return resolveBlueprintSchema(template.rawContent, resolveInclude).schema.concepts.filter((c) =>
      c.fields?.some((field) => field.type === 'file' || field.conditions),
    )
  } catch {
    // An unresolvable bluepriNNt is reported by the check itself.
    return []
  }
}
