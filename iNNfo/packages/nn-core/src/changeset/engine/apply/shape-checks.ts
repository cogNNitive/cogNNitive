/** Checks on the shape of the proposed changes. */
import { setFieldsProblems, addElementFieldsProblems, elementSlugProblems } from '../../../index.js'
import { parseTargetAddress } from '../change-args.js'
import { isNonMutating } from './non-mutating.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** Ordering, retired arguments and keys, and element addressability. */
export async function checkChangeShapes(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { csDoc, rejectProposal, addModelIndex } = ctx

  for (const [index, change] of csDoc.changes.entries()) {
    if (
      isNonMutating(change.op) ||
      change.op === 'add_model' ||
      change.op === 'produce_artifact' ||
      change.op === 'move_source'
    )
      continue
    const targetModel = parseTargetAddress(change.target).modelSlug
    const createdAt = addModelIndex.get(targetModel.toLowerCase())
    if (createdAt !== undefined && createdAt > index) {
      return rejectProposal(
        'ADD_MODEL_ORDER',
        change.target,
        `change "${change.id}" targets model "${targetModel}" before the add_model change that creates it`,
        change.id,
      )
    }
  }
  // `seed` is a retired argument: add_matrix derives its axis universe from concept elements.
  for (const change of csDoc.changes) {
    if (change.seed !== undefined) {
      return rejectProposal(
        'INVALID_OPERATION',
        change.target,
        `change "${change.id}": seed is a retired argument; columns and rows are derived from the axis concepts' elements`,
        change.id,
      )
    }
  }

  // `fields` is not a key of the Change concept: an add_element carries its initial
  // fields in `to`. Reject a proposal that still carries one, defensively.
  for (const change of csDoc.changes) {
    if (change.fields !== undefined) {
      return rejectProposal(
        'INVALID_OPERATION',
        change.target,
        `change "${change.id}": fields is not a change key; an add_element carries its initial fields in "to" (a JSON object of field -> value), an existing element takes one set_fields change for the fields that share one evidence, or one update_field change per field whose evidence differs`,
        change.id,
      )
    }
  }
  // The prose body is a knowledge unit, not a field.
  for (const change of csDoc.changes) {
    if (change.op !== 'update_field') continue
    const field = change.target.split('&')[1] ?? ''
    if (field.trim().toLowerCase() === 'description') {
      return rejectProposal(
        'USE_UPDATE_ELEMENT_TEXT',
        change.target,
        `change "${change.id}": the element prose is not a field; use update_element_text on the bare element target`,
        change.id,
      )
    }
  }

  // set_fields: the payload is checked defensively (propose_changeset already did),
  // then the change is expanded into one update_field sub-item per field.
  for (const change of csDoc.changes) {
    const problem = setFieldsProblems(change)[0] ?? addElementFieldsProblems(change)[0]
    if (problem) {
      return rejectProposal(
        problem.code,
        change.target,
        `change "${change.id}": ${problem.message}`,
        change.id,
      )
    }
  }

  // An element slug the address grammar cannot carry applies but is then not
  // addressable (console regeneration fails), so it is refused before any write.
  for (const change of csDoc.changes) {
    const problem = elementSlugProblems(change)[0]
    if (problem) return rejectProposal(problem.code, change.target, problem.message, change.id)
  }
}
