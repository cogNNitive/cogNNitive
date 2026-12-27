/**
 * scripts/lib/skills-commands/sync.js
 *
 * The `sync` command of skills-manager.
 */

const fs = require('fs')
const path = require('path')
const { copyDirRecursive } = require('../atomic-fs.js')
const { consentOrAbort } = require('./shared.js')
const LIB_DIR = require('../skills-commands-lib-dir.js')

/**
 * Synchronizes skills between local repository and global agent directory.
 * @param {{ skillsDir: string, direction?: string, yes: boolean, localSkillsDir?: string }} args
 * @returns {Promise<void>}
 */
async function cmdSync(args) {
  const localSkillsDir = args.localSkillsDir || path.resolve(LIB_DIR, '../../skills')
  const direction = args.direction || 'local-to-global'

  if (direction !== 'local-to-global' && direction !== 'global-to-local') {
    throw new Error(
      `Invalid sync direction: ${direction}. Expected local-to-global or global-to-local.`,
    )
  }

  const srcDir = direction === 'local-to-global' ? localSkillsDir : args.skillsDir
  const destDir = direction === 'local-to-global' ? args.skillsDir : localSkillsDir

  console.log(`Sync direction: ${direction}`)
  console.log(`Source:      ${srcDir}`)
  console.log(`Destination: ${destDir}\n`)

  if (!fs.existsSync(srcDir)) {
    throw new Error(`Source directory does not exist: ${srcDir}`)
  }

  const skillsToSync = fs.readdirSync(localSkillsDir).filter((name) => {
    return fs.statSync(path.join(localSkillsDir, name)).isDirectory() && !name.startsWith('.')
  })

  const proceed = await consentOrAbort(
    'synchronize skills',
    skillsToSync,
    `This will synchronize the following skills:\n${skillsToSync.map((s) => `  - ${s}`).join('\n')}\n\n[a] Proceed with sync\n[b] Skip\n`,
    args.yes,
  )
  if (!proceed) return

  for (const skill of skillsToSync) {
    const srcSkill = path.join(srcDir, skill)
    const destSkill = path.join(destDir, skill)

    if (fs.existsSync(srcSkill)) {
      console.log(`Syncing ${skill}...`)
      copyDirRecursive(srcSkill, destSkill)
    }
  }
  console.log('\nSync completed successfully.')
}

module.exports = {
  cmdSync,
}
