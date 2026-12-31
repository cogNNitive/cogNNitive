  // ---- Versions: which bluepriNNts, whether they are current, what is installed ----

  var VERSION_STATUS = {
    current: ['Up to date', 'ok'],
    'update-available': ['Update available', 'warn'],
    ahead: ['Newer than the catalog', 'info'],
    unlisted: ['Not in the cogNNitive catalog', 'info'],
    unpinned: ['No version pinned', 'warn'],
    unknown: ['Not checked (catalog unavailable)', 'muted'],
  }

  function versionStatusLabel(row) {
    var entry = VERSION_STATUS[row.status] || VERSION_STATUS.unknown
    var gap = row.status === 'update-available' && row.gap ? ' (' + row.gap + ')' : ''
    return { text: entry[0] + gap, tone: entry[1] }
  }

  function versionOrigin(row) {
    if (row.status === 'unlisted') return 'Local bluepriNNt'
    if (row.status === 'unknown' || row.status === 'unpinned') return '—'
    return 'Published by cogNNitive'
  }

  // The iNNfo spec files spell a version V_0-6-1; every release number is 0.6.1.
  // Shown one way in the tab, the stored value is untouched.
  var VERSION_COLUMNS = { Version: 1, Pinned: 1, Latest: 1 }
  function versionText(raw) {
    var m = /^V_(\d+)-(\d+)-(\d+)$/.exec(String(raw))
    return m ? m[1] + '.' + m[2] + '.' + m[3] : String(raw)
  }

  function versionsTable(cls, headers, rows) {
    var table = UI.DataTable(
      {
        columns: headers.map(function (header, i) {
          return {
            key: String(i),
            label: header,
            value: function (cells) {
              var cell = cells[i]
              if (cell && cell.nodeType) return cell
              var text = cell == null || cell === '' ? '—' : String(cell)
              return VERSION_COLUMNS[header] ? versionText(text) : text
            },
          }
        }),
        rows: rows,
      },
    )
    table.classList.add(cls)
    // Software versions, not kNNowledge: no cell is an addressable unit.
    table.setAttribute('data-ku-exempt', '1')
    return table
  }

  var INSTALL_SCOPE_TEXT = {
    domain: "This domaiNN's own installation (.agents/bootstrap-state.json in the domaiNN).",
    user: 'The installation of the user who exported this console (~/.agents/bootstrap-state.json).',
    file: 'The installation record given at export time.',
  }


  // How a domaiNN without users gets them: the console does not create users by itself.
  var USERS_ADD_PROMPT =
    'Create the users of this domaiNN as a kNNowledge document of the users bluepriNNt ' +
    '(one User element per person, slug = username). For each user set role ' +
    '(admin or member), steward_of (the document ids, model@element addresses or ' +
    'blueprint:<name> they curate) and, optionally, a domaiNN-relative avatar path to a ' +
    'PNG, JPEG, GIF or WebP image of at most 48 KB. Use the nn-innfo skill and the ' +
    'users blueprint spec; do not edit the console or the tokens by hand.'

  /** What the Navigator shows for `concept:User` in a domaiNN that declares none. */
  function usersGuidance() {
    var empty = el('section', 'nn-users-empty')
    empty.appendChild(el('h3', null, 'No users yet'))
    empty.appendChild(
      el(
        'p',
        'nn-users-hint',
        'A domaiNN declares its users as ordinary kNNowledge: one User element per person in a ' +
          'document of the core users bluepriNNt. The console uses them for the reviewer identity, ' +
          'attribution on changes and runs, avatars, stewardship and the My content filter. ' +
          'Users are declarative only: they grant and enforce nothing.',
      ),
    )
    var how = el('ul', 'nn-users-how')
    ;[
      'Add a document of the users bluepriNNt to this domaiNN (kNNowledge/users_NN.md) with one User element per person.',
      'Each User takes a slug (the username), a display name, an optional role (admin or member) and steward_of: the parts of the domaiNN it curates.',
      'An avatar is optional: a domaiNN-relative path to a small PNG, JPEG, GIF or WebP image (at most 48 KB). Without one the card shows the User icon.',
      'Export the console again to see the users here and pick one in the header menu.',
    ].forEach(function (line) {
      how.appendChild(el('li', null, line))
    })
    empty.appendChild(how)
    empty.appendChild(
      el(
        'p',
        'nn-users-hint',
        'Ask the AI to create them for you. Paste this prompt into your AI session:',
      ),
    )
    var pre = el('pre', 'nn-users-prompt', USERS_ADD_PROMPT)
    pre.setAttribute('data-nn', 'users-prompt')
    empty.appendChild(pre)
    return empty
  }

  // ---- About: what this console is, and what its domaiNN runs on -----------------

  function upgradableBlueprints(meta) {
    var rows = meta && meta.versions && meta.versions.blueprints
    return (Array.isArray(rows) ? rows : []).filter(function (row) {
      return row && row.status === 'update-available'
    })
  }

  function generatedStamp(meta) {
    return String((meta && meta.generated) || '')
      .replace('T', ' ')
      .replace(/\..*/, '')
      .replace(/Z$/, '')
      .trim()
  }

  /** The facts of this export: domaiNN, bluepriNNt, when and from where. */
  function aboutFacts(doc, meta) {
    var list = el('dl', 'nn-about-facts')
    function fact(term, value) {
      if (value === undefined || value === null || value === '') return
      list.appendChild(el('dt', null, term))
      var dd = el('dd')
      if (value.nodeType) dd.appendChild(value)
      else dd.textContent = String(value)
      list.appendChild(dd)
    }
    var models = Array.isArray(meta.models) ? meta.models : []
    var first = models[0] || null
    fact('domaiNN', (meta.domain && meta.domain.title) || meta.title || meta.model)
    fact('bluepriNNt', (first && first.blueprint) || meta.template)
    fact('Version', first && first.version)
    if (meta.generated) fact('Generated', generatedStamp(meta) + ' UTC')
    var origin = originOfDocument(doc)
    if (origin) {
      fact('Copy root', origin.root)
      fact('Worktree', origin.worktree)
      fact('Branch', origin.branch)
      fact('HEAD', origin.head)
      if (typeof origin.dirty === 'number') fact('Uncommitted', origin.dirty)
    }
    if (meta.sourceUrl) {
      var href = safeSourceHref(meta.sourceUrl)
      if (href) {
        var link = el('a', 'nn-source-link', 'source')
        link.setAttribute('href', href)
        link.setAttribute('target', '_blank')
        link.setAttribute('rel', 'noopener')
        fact('Source', link)
      } else {
        // Unsafe or absent scheme: shown as plain text, never a link.
        fact('Source', String(meta.sourceUrl).trim())
      }
    }
    return list
  }

  /** The documents that follow a bluepriNNt; a long list stays folded. */
  function usedByCell(titles) {
    if (titles.length <= 3) return titles.join(', ')
    var details = el('details', 'nn-versions-used-by')
    details.appendChild(el('summary', '', titles.length + ' documents'))
    details.appendChild(el('span', '', titles.join(', ')))
    return details
  }

  /** The bluepriNNt and component versions the export recorded; empty when it recorded none. */
  function versionSections(doc, meta) {
    if (!(meta.versions && typeof meta.versions === 'object')) return []
    var versions = (meta && meta.versions) || {}
    var root = el('div', 'nn-versions')
    var checked = meta && meta.generated ? String(meta.generated).slice(0, 10) : ''
    root.appendChild(
      el(
        'p',
        'nn-versions-checked',
        (checked ? 'Checked on ' + checked + ', when this console was exported. ' : '') +
          'The console never goes online: export it again to refresh these versions.',
      ),
    )

    var bp = el('section', 'nn-versions-section nn-versions-blueprints')
    bp.appendChild(el('h3', null, 'BluepriNNts used by this domaiNN'))
    bp.appendChild(
      el(
        'p',
        'nn-versions-hint',
        'Each model follows a bluepriNNt. "Pinned" is the version the model declares; "Latest" is the newest one cogNNitive publishes.',
      ),
    )
    var blueprints = Array.isArray(versions.blueprints) ? versions.blueprints : []
    var titleById = {}
    ;(meta && Array.isArray(meta.models) ? meta.models : []).forEach(function (m) {
      if (m && m.id) titleById[m.id] = m.title || m.id
    })
    bp.appendChild(
      versionsTable(
        'nn-versions-blueprints-table',
        ['BluepriNNt', 'Used by', 'Pinned', 'Latest', 'Status', 'Origin'],
        blueprints.map(function (row) {
          var label = versionStatusLabel(row)
          var badge = UI.StatusBadge({ status: row.status, label: label.text, tone: label.tone })
          var usedBy = (row.models || []).map(function (id) {
            return titleById[id] || id
          })
          return [
            row.name,
            usedByCell(usedBy),
            row.pinned,
            row.adopted,
            badge,
            versionOrigin(row),
          ]
        }),
      ),
    )
    if (versions.catalog === 'unavailable') {
      bp.appendChild(
        el(
          'p',
          'nn-versions-hint',
          'The bluepriNNt catalog could not be read at export time, so no version was checked.',
        ),
      )
    }
    if (
      blueprints.some(function (row) {
        return row.status === 'update-available'
      })
    ) {
      bp.appendChild(
        el(
          'p',
          'nn-versions-hint',
          'To move a model to a newer bluepriNNt, use the nn-update skill.',
        ),
      )
    }
    root.appendChild(bp)

    var inst = el('section', 'nn-versions-section nn-versions-installation')
    inst.appendChild(el('h3', null, 'Installed cogNNitive'))
    var record = versions.installation
    if (record && Array.isArray(record.components) && record.components.length) {
      inst.appendChild(el('p', 'nn-versions-hint', INSTALL_SCOPE_TEXT[record.scope] || ''))
      inst.appendChild(
        versionsTable(
          'nn-versions-installation-table',
          ['Component', 'Name', 'Version', 'Updated'],
          record.components.map(function (c) {
            return [c.kind, c.name, c.version, c.updatedAt]
          }),
        ),
      )
    } else {
      inst.appendChild(
        el(
          'p',
          'nn-versions-hint',
          'No installation record was found when this console was exported.',
        ),
      )
    }
    var check = el('p', 'nn-versions-hint')
    check.appendChild(
      doc.createTextNode(
        'Newer skills, MCP server and console versions cannot be checked offline. Run ',
      ),
    )
    check.appendChild(el('code', null, 'node skills-manager.js status'))
    check.appendChild(doc.createTextNode(' to compare with the latest cogNNitive release.'))
    inst.appendChild(check)
    root.appendChild(inst)

    return [root]
  }

  function openAboutDialog(doc, meta) {
    meta = meta || {}
    var body = el('div', 'nn-dialog-pane')
    body.appendChild(aboutFacts(doc, meta))
    versionSections(doc, meta).forEach(function (node) {
      body.appendChild(node)
    })
    var foot = el('div', 'nn-about-terms')
    foot.innerHTML = vocabularyLegendHtml() + upgradeContractNoteHtml()
    body.appendChild(foot)
    var title = (meta.domain && meta.domain.title) || meta.title || meta.model || 'this console'
    return openDialog(doc, 'nn-about-dialog', {
      title: 'About ' + title,
      className: 'nn-about-dialog',
      body: [body],
    })
  }
