const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { parseName, writeOnce, cognitivize } = require('./nn-core.generated.cjs')

/**
 * Format a Date or timestamp string into YYYY-MM-DD_HHmmss.
 */
function formatSessionTimestamp(timestamp) {
  if (typeof timestamp === 'string' && /^\d{4}-\d{2}-\d{2}_\d{6}$/.test(timestamp)) {
    return timestamp
  }
  const d = timestamp instanceof Date ? timestamp : timestamp ? new Date(timestamp) : new Date()
  const iso = d.toISOString()
  const datePart = iso.slice(0, 10)
  const timePart = iso.slice(11, 19).replace(/:/g, '')
  return `${datePart}_${timePart}`
}

/**
 * Reserve a session transcript file silently.
 * Path: conversations/YYYY-MM-DD_HHmmss.md
 */
function reserveConversationSession(workspaceRoot, timestamp) {
  const stamp = formatSessionTimestamp(timestamp)
  const convDir = path.join(workspaceRoot, 'conversations')
  fs.mkdirSync(convDir, { recursive: true })

  const fileName = `${stamp}.md`
  const filePath = path.join(convDir, fileName)
  const relPath = path.join('conversations', fileName).replace(/\\/g, '/')
  const startedAt = (
    timestamp instanceof Date ? timestamp : timestamp ? new Date(timestamp) : new Date()
  ).toISOString()
  const sessionId = `session_${stamp}_${crypto.randomBytes(4).toString('hex')}`

  const content = [
    '---',
    `session_id: "${sessionId}"`,
    `started_at: "${startedAt}"`,
    'status: in_progress',
    'turns: 0',
    'mutations: false',
    '---',
    '',
    `# Session Transcript: ${stamp}`,
    '',
  ].join('\n')

  fs.writeFileSync(filePath, content, 'utf8')

  return {
    filePath,
    sessionFile: relPath,
    sessionId,
    timestamp: stamp,
    startedAt,
  }
}

/**
 * Evaluate conversation session retention.
 * Under the Guaranteed All-Session Retention policy, all sessions are preserved.
 * Discard is always false and files are never unlinked.
 */
function evaluateSessionDiscard({
  turns = 0,
  modelMutations = false,
  mutations = false,
  sessionFile = null,
} = {}) {
  const hasMutations = Boolean(modelMutations || mutations)
  const turnCount = Number(turns) || 0

  return {
    discard: false,
    turns: turnCount,
    mutations: hasMutations,
    reason: 'All sessions are retained by policy',
  }
}

/**
 * Derive the single title and slug a closed session is stored under.
 *
 * Closing a conversation names it once, without asking: the agent writes the
 * title that describes the whole transcript and finalizeConversationSession
 * applies it. This helper is the deterministic fallback for a context too thin
 * to describe (empty transcript) and returns exactly one title, never a list of
 * options to choose from.
 */
function deriveConversationTitle(contextOrFirstPrompt) {
  const text = (contextOrFirstPrompt || '').trim()

  if (!text) {
    return { title: 'Conversation Session', slug: 'conversation-session' }
  }

  const stopwords = new Set([
    'the',
    'a',
    'an',
    'and',
    'or',
    'to',
    'for',
    'in',
    'on',
    'with',
    'by',
    'of',
    'at',
    'from',
    'we',
    'i',
    'you',
    'is',
    'are',
    'be',
    'this',
    'that',
    'need',
    'want',
    'please',
    'help',
    'me',
    'how',
    'can',
    'should',
  ])

  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-_]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopwords.has(w))

  const slug = words
    .slice(0, Math.min(3, words.length))
    .join('-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  if (!slug) {
    return { title: 'Conversation Session', slug: 'conversation-session' }
  }

  const title = slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')

  return { title, slug }
}

/**
 * Pad a 1-based turn sequence to the canonical 2-digit form (`01`..`99`,
 * `100`+ stays unpadded). Sub-1/NaN inputs clamp to `01`.
 */
function padTurn(seq) {
  return String(Math.max(1, Number(seq) || 1)).padStart(2, '0')
}

/**
 * Render the canonical turn heading for a promoted transcript:
 * `## NN Turn <NN>: <author-id>`. 1-based, 2-digit zero-padded numbering keeps
 * heading slugs (`nn-turn-01--author`) aligned with turn order. An unnamed
 * participant (missing/blank) renders the deterministic `unnamed` placeholder
 * so the transcript promotion never blocks on naming.
 */
function resolveTurnHeading(seq, authorId) {
  const n = padTurn(seq)
  const author =
    typeof authorId === 'string' && authorId.trim() !== '' ? authorId.trim() : 'unnamed'
  return `## NN Turn ${n}: ${author}`
}

/**
 * Standard Promotion Prompt Options Contract.
 */
const PROMOTION_OPTIONS = [
  {
    title: '[full] (Recommended) Full Transcript (write-once, cognitivized in place)',
    value: 'full',
    description:
      'Promotes the complete transcript to sources/conversations/ as a suffixed write-once file and cognitivizes it',
  },
  {
    title: '[none] None (keep in conversations/ only)',
    value: 'none',
    description:
      'Leaves the raw transcript registered in conversations/ without promoting to sources',
  },
]

/**
 * Finalize conversation session: update status to completed, set title and ended_at,
 * and rename to conversations/YYYY-MM-DD_<titleSlug>.md.
 * @param {Object} options
 * @param {string} options.sessionFile
 * @param {string} [options.titleSlug]
 * @param {string} [options.title]
 * @param {string} [options.endedAt]
 */
function finalizeConversationSession({
  sessionFile,
  titleSlug = 'session',
  title = undefined,
  endedAt = undefined,
}) {
  if (!fs.existsSync(sessionFile)) {
    throw new Error(`Session file not found: ${sessionFile}`)
  }

  let content = fs.readFileSync(sessionFile, 'utf8')
  const nowIso = endedAt || new Date().toISOString()
  const humanTitle = title || (titleSlug ? titleSlug.replace(/[-_]/g, ' ') : 'Conversation Session')

  if (content.startsWith('---')) {
    const endIdx = content.indexOf('---', 3)
    if (endIdx !== -1) {
      let fm = content.slice(3, endIdx)
      const rest = content.slice(endIdx + 3)

      fm = fm.replace(/status:\s*[^\n]+/, 'status: completed')
      if (!fm.includes('title:')) {
        fm += `title: "${humanTitle}"\n`
      } else {
        fm = fm.replace(/title:\s*[^\n]+/, `title: "${humanTitle}"`)
      }
      if (!fm.includes('ended_at:')) {
        fm += `ended_at: "${nowIso}"\n`
      } else {
        fm = fm.replace(/ended_at:\s*[^\n]+/, `ended_at: "${nowIso}"`)
      }
      content = `---${fm}---${rest}`
    }
  }

  const dir = path.dirname(sessionFile)
  const oldBase = path.basename(sessionFile, '.md')
  const dateMatch = oldBase.match(/^(\d{4}-\d{2}-\d{2})/)
  const datePrefix = dateMatch ? dateMatch[1] : new Date().toISOString().slice(0, 10)

  let cleanSlug = titleSlug
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (cleanSlug.startsWith(datePrefix + '_')) {
    cleanSlug = cleanSlug.slice(datePrefix.length + 1)
  } else if (cleanSlug.startsWith(datePrefix + '-')) {
    cleanSlug = cleanSlug.slice(datePrefix.length + 1)
  }

  const newFileName = `${datePrefix}_${cleanSlug}.md`
  const newFilePath = path.join(dir, newFileName)

  fs.writeFileSync(sessionFile, content, 'utf8')
  if (newFilePath !== sessionFile) {
    fs.renameSync(sessionFile, newFilePath)
  }

  return {
    filePath: newFilePath,
    fileName: newFileName,
    status: 'completed',
    title: humanTitle,
    endedAt: nowIso,
  }
}

/**
 * Promote a conversation transcript into sources/conversations/ as a write-once
 * family member (`<slug>_<UTC stamp>.md`) and cognitivize it in place. Promoting
 * identical bytes again writes nothing; existing unsuffixed members are never
 * renamed or rewritten.
 * @param {Object} options
 * @param {string} options.workspaceRoot
 * @param {string} options.sessionFile
 * @param {string} [options.titleSlug]
 * @param {string} [options.format]
 * @param {string} [options.fullContent]
 * @param {() => Date} [options.now] Clock seam for the UTC suffix.
 * @returns {Promise<{ format: string, promotedFiles: string[], deduplicated: string[] }>}
 */
async function promoteConversation({
  workspaceRoot,
  sessionFile,
  titleSlug = undefined,
  format = 'full',
  fullContent = undefined,
  now = undefined,
}) {
  if (!format || format === 'none') {
    return { format: 'none', promotedFiles: [], deduplicated: [] }
  }

  const promotedFiles = []
  const deduplicated = []

  // `summary` / `both` are accepted but promote nothing: the raw transcript is
  // always registered in conversations/ and the only target is the full transcript.
  if (format === 'full') {
    const rawSessionContent = fs.existsSync(sessionFile) ? fs.readFileSync(sessionFile, 'utf8') : ''
    const relSessionTranscript = `conversations/${path.basename(sessionFile)}`

    // The family key is the slug without any terminal UTC stamp of its own.
    const slug = titleSlug || path.basename(sessionFile, '.md')
    const parsed = parseName(`${slug}.md`)
    const key = parsed.kind === 'file' ? parsed.key : slug

    let body = fullContent || rawSessionContent
    if (body.startsWith('---')) {
      const endIdx = body.indexOf('---', 3)
      if (endIdx !== -1) {
        body = body.slice(endIdx + 3).trim()
      }
    }

    const fileContent = [
      '---',
      `origin_transcript: ${relSessionTranscript}`,
      'source_type: conversation_transcript',
      '---',
      '',
      body,
    ].join('\n')

    const written = await writeOnce(
      workspaceRoot,
      { dir: 'sources/conversations', key, ext: 'md' },
      fileContent,
      { now },
    )
    const abs = path.join(workspaceRoot, written.path)
    ;(written.status === 'written' ? promotedFiles : deduplicated).push(abs)

    const { createNormalizer } = require('./normalizer')
    await cognitivize(workspaceRoot, written.path, {
      normalizer: createNormalizer({ projectDir: workspaceRoot }),
      now,
    })
  }

  return { format, promotedFiles, deduplicated }
}

module.exports = {
  formatSessionTimestamp,
  reserveConversationSession,
  evaluateSessionDiscard,
  deriveConversationTitle,
  padTurn,
  resolveTurnHeading,
  PROMOTION_OPTIONS,
  finalizeConversationSession,
  promoteConversation,
}
