  // ---- Versions tab: which bluepriNNts, whether they are current, what is installed ----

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
    var table = el('table', 'nn-versions-table ' + cls)
    // Software versions, not kNNowledge: no cell is an addressable unit.
    table.setAttribute('data-ku-exempt', '1')
    var thead = el('thead')
    var htr = el('tr')
    headers.forEach(function (h) {
      htr.appendChild(el('th', null, h))
    })
    thead.appendChild(htr)
    table.appendChild(thead)
    var tbody = el('tbody')
    rows.forEach(function (cells) {
      var tr = el('tr')
      cells.forEach(function (cell, i) {
        if (cell && cell.nodeType) {
          var td = el('td')
          td.appendChild(cell)
          tr.appendChild(td)
        } else {
          var text = cell == null || cell === '' ? '—' : String(cell)
          if (VERSION_COLUMNS[headers[i]]) text = versionText(text)
          tr.appendChild(el('td', null, text))
        }
      })
      tbody.appendChild(tr)
    })
    table.appendChild(tbody)
    return table
  }

  var INSTALL_SCOPE_TEXT = {
    domain: "This domaiNN's own installation (.agents/bootstrap-state.json in the domaiNN).",
    user: 'The installation of the user who exported this console (~/.agents/bootstrap-state.json).',
    file: 'The installation record given at export time.',
  }


  // ---- Users tab: who curates this domaiNN and how to add them ---------------------
  // Users are ordinary kNNowledge elements of the core `users` bluepriNNt (concept
  // `User`: slug = username, name = display name, role, avatar, steward_of). An empty
  // tab explains the model and hands over a prompt to paste into the AI, because the
  // console does not create users by itself.
  var USERS_ADD_PROMPT =
    'Create the users of this domaiNN as a kNNowledge document of the users bluepriNNt ' +
    '(one User element per person, slug = username). For each user set role ' +
    '(admin or member), steward_of (the document ids, model@element addresses or ' +
    'blueprint:<name> they curate) and, optionally, a domaiNN-relative avatar path to a ' +
    'PNG, JPEG, GIF or WebP image of at most 48 KB. Use the nn-innfo skill and the ' +
    'users blueprint spec; do not edit the console or the tokens by hand.'

  function renderUsersView(doc, meta, model, elements, options) {
    var host = doc.getElementById('nn-tab-users')
    if (!host) return
    host.innerHTML = ''
    var root = el('div', 'nn-users-view')
    var users = usersOf(Array.isArray(elements) ? elements : [])
    if (!users.length) {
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
        'Add a document of the users bluepriNNt to this domaiNN (kNNNowledge/users_NN.md) with one User element per person.',
        'Each User takes a slug (the username), a display name, an optional role (admin or member) and steward_of: the parts of the domaiNN it curates.',
        'An avatar is optional: a domaiNN-relative path to a small PNG, JPEG, GIF or WebP image (at most 48 KB). Without one the card shows the User icon.',
        'Export the console again to see the users here and pick one in the top bar.',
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
      root.appendChild(empty)
      host.appendChild(root)
      return
    }
    root.appendChild(
      el('p', 'nn-users-hint', users.length + (users.length === 1 ? ' user' : ' users') + ' in this domaiNN.'),
    )
    var listedUsers = {}
    users.forEach(function (user) {
      listedUsers[user.username] = true
    })
    var userElements = (Array.isArray(elements) ? elements : []).filter(function (element) {
      var username = String((element && (element.slug || element.id)) || '').trim()
      return element && element.concept === 'User' && listedUsers[username]
    })
    var modelId = String((userElements[0] && userElements[0].modelId) || '')
    var sheets = el('div', 'nn-users-sheets')
    root.appendChild(sheets)
    var userOptions = options || {}
    mountElementCards(
      doc,
      userElements,
      userOptions.drafts || [],
      userOptions.refs,
      userOptions.concepts || [],
      userOptions.schema || {},
      userOptions.incomingById || {},
      null,
      userOptions.actions,
      modelId,
      userOptions.referenceIndex,
      userOptions.sortState || { key: '', dir: 'asc' },
      { target: sheets, universe: userElements, query: '', scopeConcepts: ['User'] },
    )
    host.appendChild(root)
  }

  function renderVersionsView(doc, meta) {
    if (!(meta && meta.versions && typeof meta.versions === 'object')) return
    var host = doc.getElementById('nn-tab-versions')
    if (!host) return
    host.innerHTML = ''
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
          var badge = el('span', 'nn-versions-status nn-versions-status--' + label.tone, label.text)
          var usedBy = (row.models || []).map(function (id) {
            return titleById[id] || id
          })
          return [row.name, usedBy.join(', '), row.pinned, row.adopted, badge, versionOrigin(row)]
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

    var about = el('section', 'nn-versions-section nn-versions-about')
    about.appendChild(el('h3', null, 'About this domaiNN'))
    about.innerHTML += vocabularyLegendHtml() + upgradeContractNoteHtml()
    root.appendChild(about)
    host.appendChild(root)
  }

