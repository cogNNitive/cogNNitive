import { cp, mkdir } from 'node:fs/promises'
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { DOMAIN_CORE_BLUEPRINTS, parseFrontmatter } from '@cognnitive/nn-core'

/** The repository's shipped bluepriNNt packages (`iNNfo/specs/bluepriNNts/<name>/`). */
const SHIPPED = join(import.meta.dirname, '..', '..', '..', '..', 'specs', 'bluepriNNts')

/** The repository's shipped meta-specs (`iNNfo/specs/iNNfo_V_x…`, `defiNNition_V_x…`). */
const SHIPPED_SPECS = join(SHIPPED, '..')

/**
 * Copies into `<root>/specs/` the meta-spec chain a spec file pins, as hydration does, for a
 * fixture that places a bluepriNNt in a domaiNN by hand: a domaiNN resolves only what it
 * carries. A file the domaiNN already carries is kept.
 */
export function carryMetaSpecs(root: string, specFile: string): void {
  const seen = new Set<string>()
  let content = readFileSync(specFile, 'utf-8')
  for (;;) {
    const fm = parseFrontmatter(content) as { parent_spec?: { name?: string }; parent?: string }
    const name = fm?.parent_spec?.name ?? (fm?.parent ? basename(fm.parent).split('_NN.')[0] : '')
    if (!name || !/^(iNNfo|defiNNition)_V_/.test(name) || seen.has(name)) return
    seen.add(name)
    const file = `${name}_NN.md`
    const source = join(SHIPPED_SPECS, file)
    const target = join(root, 'specs', file)
    mkdirSync(join(root, 'specs'), { recursive: true })
    if (!existsSync(target)) copyFileSync(source, target)
    content = readFileSync(target, 'utf-8')
  }
}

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
