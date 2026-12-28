/**
 * scripts/lib/skills-commands/projection.js
 *
 * Projection of installed skills into agent directories, used by several commands.
 */

const fs = require('fs')
const os = require('os')
const path = require('path')
const { mirrorDir } = require('../atomic-fs.js')
const {
  isProjectableName,
  classifyProjection,
  hashTree,
} = require('../../../skills/nn-preflight/scripts/lib/projection.js')

/**
 * Projects installed skills from canonical ~/.agents/skills/ into specific agent skill directories.
 * Target agents:
 * - OpenCode: ~/.config/opencode/skills/
 * - Claude Code: ~/.claude/skills/
 * - Antigravity: ~/.gemini/config/skills/
 *
 * @param {{
 *   canonicalSkillsDir: string,
 *   homedir?: string,
 *   targetAgent?: string,
 *   silent?: boolean,
 *   state?: Record<string, any>,
 *   scope?: string,
 *   skillNames?: string[],
 * }} options
 * @returns {Array<{ agent: string, targetDir: string, skill: string, method: 'symlink' | 'copy', action: 'create' | 'adopt' | 'replace' | 'mirror' | 'skip' }>}
 */
function projectSkillsToAgents({
  canonicalSkillsDir,
  homedir = os.homedir(),
  targetAgent = 'auto',
  silent = false,
  state = null,
  scope = 'global',
  skillNames = null,
}) {
  if (scope === 'workspace') {
    if (!silent) {
      console.log(
        `\nSkipping skill projection: workspace scope does not project to global editor directories.`,
      )
    }
    return []
  }

  if (!fs.existsSync(canonicalSkillsDir)) return []

  let skillEntries = []
  try {
    const diskDirs = fs.readdirSync(canonicalSkillsDir).filter((name) => {
      return (
        isProjectableName(name) && fs.statSync(path.join(canonicalSkillsDir, name)).isDirectory()
      )
    })
    if (skillNames && skillNames.length > 0) {
      skillEntries = diskDirs.filter((name) => skillNames.includes(name))
    } else if (state && state.skills && Object.keys(state.skills).length > 0) {
      skillEntries = diskDirs.filter((name) => state.skills[name])
    } else {
      skillEntries = diskDirs
    }
  } catch {
    return []
  }

  if (skillEntries.length === 0) return []

  const normalizedAgent = (targetAgent || 'auto').toLowerCase()
  /** @type {Array<{ agent: string, targetDir: string, skill: string, method: 'symlink' | 'copy', action: 'create' | 'adopt' | 'replace' | 'mirror' | 'skip' }>} */
  const projections = []

  const agentTargets = []
  const opencodeSkillsDir = path.join(homedir, '.config', 'opencode', 'skills')
  const claudeSkillsDir = path.join(homedir, '.claude', 'skills')
  const geminiSkillsDir = path.join(homedir, '.gemini', 'config', 'skills')
  const hermesSkillsDir = path.join(homedir, '.hermes', 'skills')

  if (normalizedAgent === 'opencode' || normalizedAgent === 'all') {
    agentTargets.push({ agent: 'opencode', dir: opencodeSkillsDir })
  }
  if (normalizedAgent === 'claude' || normalizedAgent === 'all') {
    agentTargets.push({ agent: 'claude', dir: claudeSkillsDir })
  }
  if (normalizedAgent === 'antigravity' || normalizedAgent === 'all') {
    agentTargets.push({ agent: 'antigravity', dir: geminiSkillsDir })
  }
  if (normalizedAgent === 'hermes' || normalizedAgent === 'all') {
    agentTargets.push({ agent: 'hermes', dir: hermesSkillsDir })
  }

  if (normalizedAgent === 'auto') {
    if (
      fs.existsSync(path.join(homedir, '.config', 'opencode')) ||
      process.env.OPENCODE_SESSION_ID ||
      process.env.OPENCODE_RUN_ID
    ) {
      agentTargets.push({ agent: 'opencode', dir: opencodeSkillsDir })
    }
    if (
      fs.existsSync(path.join(homedir, '.claude')) ||
      fs.existsSync(path.join(homedir, '.claude.json')) ||
      process.env.CLAUDE_CODE ||
      process.env.CLAUDE_PROJECT_DIR
    ) {
      agentTargets.push({ agent: 'claude', dir: claudeSkillsDir })
    }
    if (
      fs.existsSync(path.join(homedir, '.gemini')) ||
      process.env.ANTIGRAVITY ||
      process.env.GEMINI_CLI
    ) {
      agentTargets.push({ agent: 'antigravity', dir: geminiSkillsDir })
    }
    if (
      fs.existsSync(path.join(homedir, '.hermes')) ||
      process.env.HERMES ||
      process.env.HERMES_HOME
    ) {
      agentTargets.push({ agent: 'hermes', dir: hermesSkillsDir })
    }
    if (agentTargets.length === 0) {
      agentTargets.push({ agent: 'opencode', dir: opencodeSkillsDir })
      agentTargets.push({ agent: 'claude', dir: claudeSkillsDir })
      agentTargets.push({ agent: 'antigravity', dir: geminiSkillsDir })
    }
  }

  if (state) {
    state.projections = state.projections || {}
  }

  for (const target of agentTargets) {
    fs.mkdirSync(target.dir, { recursive: true })
    if (state) {
      state.projections[target.agent] = state.projections[target.agent] || {
        dir: target.dir,
        skills: {},
      }
      state.projections[target.agent].dir = target.dir
      state.projections[target.agent].skills = state.projections[target.agent].skills || {}
    }

    for (const skill of skillEntries) {
      const src = path.join(canonicalSkillsDir, skill)
      const dest = path.join(target.dir, skill)

      if (path.resolve(src).toLowerCase() === path.resolve(dest).toLowerCase()) continue

      const classification = classifyProjection(dest, src)
      const recorded =
        state && state.projections[target.agent] && state.projections[target.agent].skills[skill]

      const recordState = (method) => {
        if (state) {
          // The same projection seen again keeps the time it was made: a refreshed stamp would
          // make every run rewrite the state file for nothing.
          if (recorded && recorded.method === method && recorded.source === path.resolve(src))
            return
          state.projections[target.agent].skills[skill] = {
            method,
            source: path.resolve(src),
            projected_at: new Date().toISOString(),
          }
        }
      }

      if (classification === 'absent') {
        /** @type {'symlink' | 'copy'} */
        let method = 'symlink'
        /** @type {'create' | 'adopt' | 'replace' | 'mirror' | 'skip'} */
        let action = 'create'
        let symlinkSuccess = false
        try {
          const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'
          fs.symlinkSync(src, dest, symlinkType)
          symlinkSuccess = true
        } catch {
          symlinkSuccess = false
        }

        if (!symlinkSuccess) {
          mirrorDir(src, dest, isProjectableName)
          method = /** @type {'symlink' | 'copy'} */ ('copy')
        }
        recordState(method)
        projections.push({ agent: target.agent, targetDir: target.dir, skill, method, action })
      } else if (classification === 'link-ok') {
        /** @type {'symlink' | 'copy'} */
        const method = 'symlink'
        /** @type {'create' | 'adopt' | 'replace' | 'mirror' | 'skip'} */
        const action = 'adopt'
        recordState(method)
        projections.push({ agent: target.agent, targetDir: target.dir, skill, method, action })
      } else if (classification === 'link-wrong' || classification === 'link-dangling') {
        if (recorded) {
          try {
            fs.unlinkSync(dest)
          } catch {
            fs.rmSync(dest, { force: true })
          }

          /** @type {'symlink' | 'copy'} */
          let method = 'symlink'
          /** @type {'create' | 'adopt' | 'replace' | 'mirror' | 'skip'} */
          let action = 'replace'
          let symlinkSuccess = false
          try {
            const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'
            fs.symlinkSync(src, dest, symlinkType)
            symlinkSuccess = true
          } catch {
            symlinkSuccess = false
          }

          if (!symlinkSuccess) {
            mirrorDir(src, dest, isProjectableName)
            method = /** @type {'symlink' | 'copy'} */ ('copy')
          }
          recordState(method)
          projections.push({ agent: target.agent, targetDir: target.dir, skill, method, action })
        } else {
          projections.push({
            agent: target.agent,
            targetDir: target.dir,
            skill,
            method: 'symlink',
            action: 'skip',
          })
        }
      } else if (classification === 'dir') {
        if (recorded && recorded.method === 'copy') {
          mirrorDir(src, dest, isProjectableName)
          recordState('copy')
          projections.push({
            agent: target.agent,
            targetDir: target.dir,
            skill,
            method: 'copy',
            action: 'mirror',
          })
        } else if (!recorded) {
          const srcHash = hashTree(src, isProjectableName)
          const destHash = hashTree(dest, isProjectableName)
          if (srcHash && destHash && srcHash === destHash) {
            recordState('copy')
            projections.push({
              agent: target.agent,
              targetDir: target.dir,
              skill,
              method: 'copy',
              action: 'adopt',
            })
          } else {
            projections.push({
              agent: target.agent,
              targetDir: target.dir,
              skill,
              method: 'copy',
              action: 'skip',
            })
          }
        } else {
          projections.push({
            agent: target.agent,
            targetDir: target.dir,
            skill,
            method: 'copy',
            action: 'skip',
          })
        }
      }
    }
  }

  if (!silent && projections.length > 0) {
    console.log(`\nProjected skills to agent directories:`)
    const grouped = {}
    for (const p of projections) {
      if (!grouped[p.agent]) grouped[p.agent] = []
      grouped[p.agent].push(p)
    }
    for (const [agent, list] of Object.entries(grouped)) {
      const active = list.filter((p) => p.action !== 'skip')
      const symlinks = active.filter((p) => p.method === 'symlink').length
      const copies = active.filter((p) => p.method === 'copy').length
      const skipped = list.filter((p) => p.action === 'skip').length

      const parts = []
      if (symlinks > 0) parts.push(`${symlinks} symlink`)
      if (copies > 0) parts.push(`${copies} copy`)

      if (active.length > 0) {
        console.log(`  ✓ ${agent}: ${active.length} skill(s) synchronized (${parts.join(', ')})`)
      }
      if (skipped > 0) {
        console.log(`  ⚠️ ${agent}: ${skipped} unmanaged skill(s) skipped`)
      }
    }
  }

  return projections
}

module.exports = {
  projectSkillsToAgents,
}
