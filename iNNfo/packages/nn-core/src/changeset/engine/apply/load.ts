/** Read and parse the changeset document. */
import { readFile } from 'node:fs/promises'
import { parseChangeset } from '../../../index.js'
import type { ChangesetDocument } from '../../../index.js'
import type { ApplyChangeResult } from './types.js'

/** The raw text and the parsed document, or the rejection when either step fails. */
export async function readChangeset(
  resolvedChangesetPath: string,
  relChangesetPath: string,
): Promise<ApplyChangeResult | { rawChangeset: string; csDoc: ChangesetDocument }> {
  let rawChangeset: string
  try {
    rawChangeset = await readFile(resolvedChangesetPath, 'utf-8')
  } catch (err) {
    return {
      success: false,
      changesetPath: relChangesetPath,
      status: 'rejected',
      models: {},
      appliedCount: 0,
      errors: [{ path: relChangesetPath, message: `Failed to read changeset file: ${err}` }],
    }
  }

  let csDoc: ChangesetDocument
  try {
    csDoc = parseChangeset(rawChangeset)
  } catch (err) {
    return {
      success: false,
      changesetPath: relChangesetPath,
      status: 'rejected',
      models: {},
      appliedCount: 0,
      errors: [{ path: relChangesetPath, message: `Invalid changeset: ${err}` }],
    }
  }

  return { rawChangeset, csDoc }
}
