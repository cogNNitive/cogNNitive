import { cp, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { DOMAIN_CORE_BLUEPRINTS } from '@cognnitive/nn-core'

/** The repository's shipped bluepriNNt packages (`iNNfo/specs/bluepriNNts/<name>/`). */
const SHIPPED = join(import.meta.dirname, '..', '..', '..', '..', 'specs', 'bluepriNNts')

/**
 * Installs the core bluepriNNts into a global store the way the skills-manager lays them out
 * (one flat package folder per name), so `init_domain` can hydrate them without a real
 * cogNNitive installation. No lock is written: hydration then records a null commit.
 */
export async function installCoreBlueprints(
  globalDir: string,
  names: readonly string[] = DOMAIN_CORE_BLUEPRINTS,
): Promise<void> {
  await mkdir(globalDir, { recursive: true })
  for (const name of names) {
    await cp(join(SHIPPED, name), join(globalDir, name), { recursive: true })
  }
}
