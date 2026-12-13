/**
 * The derived Artifacts view (issue #1534).
 *
 * `Artifact` had two meanings: the deliverable a producer wrote, and the manual
 * `artifacts_NN.md` catalog that listed some of them by hand. There is one now. The view is
 * the projection's own artifact section, read over a fresh filesystem snapshot, so the
 * console and `read_lineage` can never disagree about what an artifact is or who produced it.
 *
 * Node-only: it reads a folder, so the browser never calls it. The console receives the
 * result in its payload, like every other derived view.
 */
import { readDomainLineage } from '../changeset/engine/domain-lineage.js'
import { projectLineage, type LineageArtifact } from '../lineage/project.js'

/** One artifact of the derived view, as the console renders it. */
export interface ConsoleArtifactViewEntry extends LineageArtifact {
  /** Bytes on disk, as the console's own file inventory measured them. */
  size?: number
}

/** A file the console already inventoried: its relative path and its size. */
export interface ConsoleInventoryEntry {
  id?: string
  path?: string
  size?: number
}

function posixPathOf(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.\//, '').trim()
}

/**
 * Every produced artifact of `rootDir`, with its producer, its recorded and current digest
 * and its staleness. `inventory` supplies the size the console already measured; the
 * digests come from the snapshot, so no file is read twice.
 */
export function buildArtifactView(
  rootDir: string,
  inventory: ReadonlyArray<ConsoleInventoryEntry> = [],
): ConsoleArtifactViewEntry[] {
  const { files, log, parses } = readDomainLineage(rootDir)
  const view = projectLineage(files, log, { scope: 'live', parses })
  const sizeByPath = new Map<string, number>()
  for (const entry of inventory) {
    const path = posixPathOf(entry.path ?? entry.id ?? '')
    if (path && typeof entry.size === 'number') sizeByPath.set(path, entry.size)
  }
  return view.artifacts.map((artifact) => {
    const size = sizeByPath.get(artifact.artifact_ref)
    return size === undefined ? { ...artifact } : { ...artifact, size }
  })
}
