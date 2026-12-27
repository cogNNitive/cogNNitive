import { readFile } from 'node:fs/promises'
import { isAbsolute, join, relative } from 'node:path'
import {
  parseKnowledge,
  procedureDocumentDiagnostics,
  procedureGraph,
  type GraphDiagnostic,
} from '@cognnitive/nn-core'
import { isInsideRoot } from '@cognnitive/nn-core/engine/path-guard'
import { findKnowledgeFile } from '@cognnitive/nn-core/engine/spec'
import { resolveQualifiedCall, splitQualifiedCall } from './procedure-state.js'
import { validateKnowledge } from '@cognnitive/nn-core/engine/validate'

export interface ValidateProcedureInput {
  id?: string
  path?: string
  content?: string
  blueprint_url?: string
}

export interface ValidateProcedureResult {
  ok: boolean
  valid: boolean
  path?: string
  defRev?: string | null
  stepCount: number
  start: string | null
  terminals: string[]
  slots: string[]
  errors: Array<{ path: string; code?: string; message: string }>
  warnings: Array<{ path: string; code?: string; message: string }>
  diagnostics: GraphDiagnostic[]
}

/**
 * Validates a `procedures` Level-3 document: combines blueprint schema/conformance checks
 * (`validateKnowledge`) with structural procedure checks (`procedureDocumentDiagnostics`)
 * and execution-graph checks (`procedureGraph`: slugs, transitions, cycles, start/terminals) (U2-5).
 */
export async function validateProcedure(
  rootDir: string,
  input: ValidateProcedureInput,
): Promise<ValidateProcedureResult> {
  const errors: ValidateProcedureResult['errors'] = []
  const warnings: ValidateProcedureResult['warnings'] = []

  let rawContent = input.content
  let relPath: string | undefined
  let resolvedId = input.id

  if (!rawContent) {
    if (input.path) {
      const candidate = isAbsolute(input.path) ? input.path : join(rootDir, input.path)
      if (!isInsideRoot(rootDir, candidate)) {
        return {
          ok: false,
          valid: false,
          path: input.path,
          stepCount: 0,
          start: null,
          terminals: [],
          slots: [],
          errors: [
            {
              path: input.path,
              code: 'UNSAFE_PATH',
              message: `Procedure path "${input.path}" resolves outside the domain root`,
            },
          ],
          warnings: [],
          diagnostics: [],
        }
      }
      try {
        rawContent = await readFile(candidate, 'utf-8')
        relPath = relative(rootDir, candidate).replace(/\\/g, '/')
        resolvedId ??= relPath
      } catch (err) {
        return {
          ok: false,
          valid: false,
          path: input.path,
          stepCount: 0,
          start: null,
          terminals: [],
          slots: [],
          errors: [
            {
              path: input.path,
              code: 'PROCEDURE_NOT_FOUND',
              message: `Failed to read procedure "${input.path}": ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
          warnings: [],
          diagnostics: [],
        }
      }
    } else if (input.id) {
      const found = await findKnowledgeFile(rootDir, input.id).catch(() => null)
      if (!found) {
        return {
          ok: false,
          valid: false,
          stepCount: 0,
          start: null,
          terminals: [],
          slots: [],
          errors: [
            {
              path: input.id,
              code: 'PROCEDURE_NOT_FOUND',
              message: `Procedure "${input.id}" not found in domain`,
            },
          ],
          warnings: [],
          diagnostics: [],
        }
      }
      rawContent = await readFile(found, 'utf-8')
      relPath = relative(rootDir, found).replace(/\\/g, '/')
    } else {
      return {
        ok: false,
        valid: false,
        stepCount: 0,
        start: null,
        terminals: [],
        slots: [],
        errors: [
          {
            path: '',
            code: 'INVALID_ARGUMENT',
            message: 'Provide path, id, or content to validate_procedure',
          },
        ],
        warnings: [],
        diagnostics: [],
      }
    }
  }

  const parsed = parseKnowledge(rawContent)
  const docDiags = procedureDocumentDiagnostics(parsed)
  const graph = procedureGraph(parsed)
  const diagnostics: GraphDiagnostic[] = [...docDiags, ...graph.diagnostics]

  let schemaRes: Awaited<ReturnType<typeof validateKnowledge>> | null = null
  try {
    schemaRes = await validateKnowledge(
      rootDir,
      resolvedId ?? relPath,
      rawContent,
      input.blueprint_url,
      false,
    )
  } catch (err) {
    errors.push({
      path: relPath ?? '',
      code: 'VALIDATION_FAILED',
      message: err instanceof Error ? err.message : String(err),
    })
  }

  if (schemaRes) {
    for (const e of schemaRes.errors) {
      errors.push({ path: e.path, ...(e.code ? { code: e.code } : {}), message: e.message })
    }
    for (const w of schemaRes.warnings) {
      warnings.push({ path: w.path, ...(w.code ? { code: w.code } : {}), message: w.message })
    }
  }

  for (const d of diagnostics) {
    const target = d.step ? `${relPath ?? 'procedure'}@${d.step}` : (relPath ?? 'procedure')
    if (d.severity === 'error') {
      errors.push({ path: target, code: d.code, message: `${d.code}: ${d.detail}` })
    } else {
      warnings.push({ path: target, code: d.code, message: `${d.code}: ${d.detail}` })
    }
  }

  // A call into another package is checked against the packages this domaiNN installs.
  for (const step of Object.values(graph.steps)) {
    const q = step.call ? splitQualifiedCall(step.call) : null
    if (!q || !step.call) continue
    const resolved = await resolveQualifiedCall(rootDir, '.', q, step.call)
    if (resolved.ok) continue
    const code =
      resolved.reason === 'package' ? 'CALL_PACKAGE_NOT_INSTALLED' : 'CALL_TARGET_NOT_FOUND'
    errors.push({
      path: `${relPath ?? 'procedure'}@${step.slug}`,
      code,
      message: `${code}: Step "${step.slug}" calls "${step.call}". ${resolved.detail}`,
    })
  }

  const valid = errors.length === 0
  return {
    ok: valid,
    valid,
    ...(relPath ? { path: relPath } : {}),
    defRev: graph.defRev,
    stepCount: Object.keys(graph.steps).length,
    start: graph.start,
    terminals: graph.terminals,
    slots: graph.slots,
    errors,
    warnings,
    diagnostics,
  }
}
