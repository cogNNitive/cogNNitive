  // Creates the nav, the explorer/matrices/review panels and moves the hosts
  // into them. Idempotent: existing nodes are reused.
  function ensureTabShell(doc, model) {
    var mainEl = doc && typeof doc.querySelector === 'function' ? doc.querySelector('main') : null
    var tabsNav = doc.getElementById('nn-view-tabs')
    if (!tabsNav && mainEl) {
      tabsNav = el('nav', 'nn-view-tabs')
      tabsNav.id = 'nn-view-tabs'
      tabsNav.style.display = 'none'
      var toolbar = mainEl.querySelector('.nn-toolbar')
      if (toolbar && toolbar.nextSibling) mainEl.insertBefore(tabsNav, toolbar.nextSibling)
      else if (mainEl.firstChild) mainEl.insertBefore(tabsNav, mainEl.firstChild)
      else mainEl.appendChild(tabsNav)
    }
    if (!tabsNav) return null

    var explorerPanel = doc.getElementById('nn-tab-explorer')
    if (!explorerPanel && mainEl) {
      explorerPanel = el('div', 'nn-tab-panel active')
      explorerPanel.id = 'nn-tab-explorer'
      var hosts = ['nn-doc', 'nn-content', 'nn-matrices']
        .map(function (id) {
          return doc.getElementById(id)
        })
        .filter(Boolean)
      if (hosts.length && hosts[0].parentNode === mainEl) {
        mainEl.insertBefore(explorerPanel, hosts[0])
        hosts.forEach(function (h) {
          explorerPanel.appendChild(h)
        })
      } else {
        mainEl.appendChild(explorerPanel)
      }
    }

    var reviewPanel = doc.getElementById('nn-tab-review')
    if (!reviewPanel && mainEl) {
      reviewPanel = el('div', 'nn-tab-panel')
      reviewPanel.id = 'nn-tab-review'
      mainEl.appendChild(reviewPanel)
    }
    return { nav: tabsNav, main: mainEl, review: reviewPanel, explorer: explorerPanel }
  }

  // meta.consoleScope = { view: id } marks a standalone --view export: no built-in
  // tabs, only that view, and drafts kept apart from the domain console's.
  function consoleScopeOf(meta) {
    var scope = meta && meta.consoleScope
    return isObject(scope) && nonEmptyString(scope.view) ? scope.view : ''
  }

  // The full console scope: a view id, a model allow-list, a read-only flag and a
  // human label. `writeConsole` writes it into `meta.consoleScope` (console-scope).
  function consoleScopeMeta(meta) {
    var scope = isObject(meta && meta.consoleScope) ? meta.consoleScope : {}
    var models = Array.isArray(scope.models)
      ? scope.models
          .map(function (m) {
            return String(m == null ? '' : m).trim()
          })
          .filter(function (m) {
            return m !== ''
          })
      : []
    return {
      view: nonEmptyString(scope.view) ? String(scope.view) : '',
      models: models,
      readOnly: scope.readOnly === true,
      label: nonEmptyString(scope.label) ? String(scope.label) : '',
    }
  }

  // The draft store is keyed per scope so two scoped consoles sharing a domain id do
  // not share drafts (console-scope).
  function draftStoreId(baseId, scope) {
    var id = String(baseId == null ? '' : baseId)
    if (scope && scope.view) id += '::view:' + scope.view
    if (scope && Array.isArray(scope.models) && scope.models.length > 0) {
      id += '::models:' + scope.models.join(',')
    }
    return id
  }

  // ── Copy identity ──────────────────────────────────────────────────────────
  // A domaiNN is often open in several copies at once (the primary checkout and each linked
  // worktree), and the exporter keeps meta.domainId path-free on purpose. The \`nn-origin\` slot
  // names the copy that exported this console: { root, worktree, branch, head, dirty }.

  /** The nn-origin slot, or null when it is absent, corrupt or has no root. */
  function parseOriginSlot(raw) {
    var text = String(raw == null ? '' : raw).trim()
    if (text === '') return null
    var parsed
    try {
      parsed = JSON.parse(text)
    } catch (e) {
      return null
    }
    return isObject(parsed) && nonEmptyString(parsed.root) ? parsed : null
  }

  /** The origin a console document holds, or null. */
  function originOfDocument(doc) {
    return parseOriginSlot(slotText(doc, 'nn-origin'))
  }

  /** The header badge: "linked · <folder> · <branch>@<head> +<uncommitted>". */
  function copyBadgeText(origin) {
    if (!origin || !nonEmptyString(origin.root)) return ''
    var name = String(origin.root).replace(/[\\/]+$/, '')
    name = name.slice(name.lastIndexOf('/') + 1) || String(origin.root)
    var parts = []
    if (nonEmptyString(origin.worktree)) parts.push(String(origin.worktree))
    parts.push(name)
    var rev = ''
    if (nonEmptyString(origin.head)) {
      rev = (nonEmptyString(origin.branch) ? String(origin.branch) : 'detached') + '@' + origin.head
    } else if (nonEmptyString(origin.branch)) {
      rev = String(origin.branch)
    }
    var dirty = typeof origin.dirty === 'number' && origin.dirty > 0 ? '+' + origin.dirty : ''
    var tail = [rev, dirty].filter(Boolean).join(' ')
    if (tail) parts.push(tail)
    return parts.join(' · ')
  }

  /**
   * The draft store key of a console: the scoped id, plus the copy that exported it. No origin
   * leaves the key as it was. Drafts saved under an older key are simply never read.
   */
  function draftStoreKey(baseKey, origin) {
    var key = String(baseKey == null ? '' : baseKey)
    return origin && nonEmptyString(origin.root) ? key + '::copy:' + origin.root : key
  }

  /** A filesystem path in one comparable shape: decoded, forward slashes, no slash before a drive. */
  function normalizeFsPath(path) {
    var text = String(path == null ? '' : path)
    try {
      text = decodeURIComponent(text)
    } catch (e) {
      /* a malformed escape stays as typed */
    }
    return text
      .replace(/\\/g, '/')
      .replace(/^\/([A-Za-z]:)/, '$1')
      .replace(/^([A-Za-z]):/, function (_m, drive) {
        return drive.toLowerCase() + ':'
      })
  }

  /**
   * True when a console opened from a file: URL sits outside the root that exported it.
   * The folder of the console file is compared with the root; the drive letter is
   * case-insensitive, the rest is exact. Another protocol, or a UNC root whose host the
   * location path does not carry, is never reported.
   */
  function openedElsewhere(origin, loc) {
    if (!origin || !nonEmptyString(origin.root) || !loc || loc.protocol !== 'file:') return false
    var root = normalizeFsPath(origin.root).replace(/\/+$/, '')
    if (root.indexOf('//') === 0) return false
    var file = normalizeFsPath(loc.pathname)
    var dir = file.slice(-1) === '/' ? file.replace(/\/+$/, '') : file.slice(0, file.lastIndexOf('/'))
    return !(dir === root || dir.indexOf(root + '/') === 0)
  }

  /** Read-only consoles never offer an edit control. */
  function applyReadOnlyControls(doc) {
    var selectors = [
      '#nn-review-dock button',
      '[data-nn-edit]',
      '.nn-card-edit',
      '[data-nn-propose]',
      '#nn-edit',
      '.nn-review-actions button',
    ]
    selectors.forEach(function (sel) {
      var nodes = doc.querySelectorAll(sel)
      for (var i = 0; i < nodes.length; i++) nodes[i].disabled = true
    })
  }

  // Built-in tabs, registered per boot (they are not in the registry).
  // The models a reader thinks of as the domaiNN's content: every model but the
  // synthetic change log, which the Summary counts as changes instead.
  function summaryModels(meta) {
    var models = meta && Array.isArray(meta.models) ? meta.models : []
    return models.filter(function (m) {
      return m && m.id !== 'changes'
    })
  }

  // Translates the iNNfo vocabulary for a newcomer. It lives in the Versions tab,
  // beside the upgrade contract: both explain the domain in one place, and the
  // header's info popover stays focused on the copy that produced this file.
  var VOCABULARY_LEGEND = [
    ['bluepriNNt', 'the template a model follows'],
    ['concept', 'a type of card'],
    ['element', 'one card'],
    ['field', 'one piece of data on a card'],
  ]

  // The upgrade contract, in one line. Someone looking at a domain is wondering
  // whether their work survives an upgrade; the answer is short enough to sit
  // under the version it applies to in the Versions tab, and the full page is
  // one link away.
  var UPGRADE_CONTRACT_URL =
    'https://cognnitive.com/documentation/#/content/concepts/upgrade-contract'

  function upgradeContractNoteHtml() {
    return (
      '<div class="nn-contract-note">' +
      'Your files are yours: they stay readable, a snapshot always restores, and an upgrade ' +
      'warns instead of rewriting silently. ' +
      '<a href="' + UPGRADE_CONTRACT_URL + '" target="_blank" rel="noopener">' +
      'What upgrades guarantee</a>' +
      '</div>'
    )
  }

  function vocabularyLegendHtml() {
    return (
      '<div class="nn-vocab-legend" role="group" aria-label="Vocabulary">' +
      VOCABULARY_LEGEND.map(function (pair) {
        return '<div><strong>' + pair[0] + '</strong><span>' + pair[1] + '</span></div>'
      }).join('') +
      '</div>'
    )
  }

  // Switches to the Knowledge tab with `token` (a facet such as `concept:Deal`) in
  // the search box. Every "show me these" link in the console goes through here.
  function revealInKnowledge(doc, token) {
    var search = doc.getElementById('nn-search')
    if (search) {
      search.value = token
      if (typeof CustomEvent === 'function') {
        search.dispatchEvent(new CustomEvent('input', { bubbles: true }))
      }
    }
    var expBtn = doc.querySelector('.nn-view-tab[data-tab="navigator"]')
    if (expBtn && typeof expBtn.click === 'function') expBtn.click()
  }

  // A dashboard number: label, value and an optional line of context.
  function kpiCard(label, value, sub) {
    var card = el('div', 'nn-kpi-card')
    card.appendChild(el('div', 'kpi-label', label))
    card.appendChild(el('div', 'kpi-value', value))
    if (sub) card.appendChild(el('div', 'kpi-sub', sub))
    return card
  }


  // The value a run recorded for one of its artifacts (issue #1604): the substituted path,
  // the status and the sha256 the fold carries. A run's state is the only place the realized
  // path lives — the procedure's Artifact element holds the template (`at::`).
  function runArtifactRecord(state, slug) {
    if (!state || !state.artifacts || !slug) return null
    var row = state.artifacts[slug]
    if (!row || typeof row !== 'object') return null
    return {
      status: String(row.status || ''),
      value: typeof row.value === 'string' ? row.value : '',
      rev: typeof row.rev === 'string' ? row.rev : '',
      kind: String(row.kind || 'file'),
      step: typeof row.step === 'string' ? row.step : '',
    }
  }

  // The href a console-relative path needs: encodes each segment for a link, while a
  // `file:///` page still resolves it beside the console file itself.
  function consoleRelativeHref(path) {
    return String(path || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .split('/')
      .map(function (segment) {
        try {
          return encodeURIComponent(segment)
        } catch (e) {
          return segment
        }
      })
      .join('/')
  }

  // The run a deep link reached an Artifact card from. The stepper passes `run=<id>` in the
  // Navigator hash; a missing parameter or one naming no run of the payload returns null.
  function runRecordedForArtifact(payload, artifact, runId) {
    if (!payload || !artifact || !runId) return null
    var model = payload.model || {}
    var graphs = Array.isArray(model.procedureGraphs) ? model.procedureGraphs : []
    for (var i = 0; i < graphs.length; i++) {
      var runs = (graphs[i] && Array.isArray(graphs[i].runs) && graphs[i].runs) || []
      for (var j = 0; j < runs.length; j++) {
        var run = runs[j]
        if (!run || String(run.id) !== String(runId)) continue
        var slug = String(artifact.slug || '')
        if (!slug) {
          var fields = (artifact.fields && typeof artifact.fields === 'object' && artifact.fields) || {}
          slug = String(fields.slug || String(artifact.id || '').split('@').pop() || '')
        }
        var record = runArtifactRecord(run.state, slug)
        if (!record) return null
        return { run: String(run.id), artifact: slug, record: record, def: artifact }
      }
    }
    return null
  }

  // The block an Artifact card shows when it is reached from a run that recorded a value
  // for it (issue #1604): status, the full sha256 and, for `kind file` with a value, a
  // link to open the produced file relative to the console.
  function artifactRunValueNode(doc, info) {
    var record = info && info.record
    if (!record) return null
    var section = el('section', 'nn-artifact-run-value')
    section.setAttribute('data-artifact-run-value', info.artifact)
    section.appendChild(el('h3', 'nn-artifact-run-value-title', 'Run value'))
    var list = el('dl', 'nn-artifact-run-value-list')
    var addRow = function (label, value, cls) {
      var row = el('div', 'nn-artifact-run-value-row')
      row.appendChild(el('dt', null, label))
      var dd = el('dd', null, value)
      if (cls) dd.className = cls
      row.appendChild(dd)
      list.appendChild(row)
      return dd
    }
    addRow('Status', record.status || 'recorded')
    addRow('Run', info.run)
    if (record.value) addRow('Value', record.value, 'nn-artifact-run-value-path')
    if (record.rev) addRow('SHA-256', record.rev, 'nn-artifact-run-value-rev')
    section.appendChild(list)
    if (!record.value) {
      section.appendChild(el('p', 'nn-artifact-run-value-pending', 'The run has not produced a file yet.'))
      return section
    }
    if (record.kind === 'file') {
      var link = el('a', 'nn-artifact-open-file', 'Open file')
      link.setAttribute('data-artifact-open-file', 'true')
      link.setAttribute('href', consoleRelativeHref(record.value))
      link.setAttribute('target', '_blank')
      link.setAttribute('rel', 'noopener')
      link.setAttribute('title', 'Open ' + record.value)
      section.appendChild(link)
    }
    return section
  }

  // Opens any model, concept or element directly in the generic Navigator view, giving every
  // custom view and sheet one uniform breadcrumb, hash URL and element sheet experience.
  function openInNavigator(doc, target) {
    if (!doc || !target) return false
    var navBtn = doc.querySelector && doc.querySelector('.nn-view-tab[data-tab="navigator"]')
    var tabsApi = doc.__nnConsoleState && doc.__nnConsoleState.tabs
    var canSelect = !!(tabsApi && typeof tabsApi.select === 'function')
    // The tabs API is the authority that switches the panel and mounts the view; a console
    // whose Navigator tab button is missing from the DOM can still be navigated through it
    // (#1614). Only when neither exists is there nothing to open.
    if (!navBtn && !canSelect) return false
    var nextHash = formatNavigatorHash(target)
    var alreadyActive = tabsApi
      ? tabsApi.current() === 'navigator'
      : !!(navBtn && navBtn.classList && navBtn.classList.contains('active'))
    var changed = doc.location && doc.location.hash !== nextHash
    if (doc.location) doc.location.hash = nextHash
    // Always select with fromHash=true so mountTabs keeps the deep-link hash intact instead
    // of overwriting it with plain `#navigator`.
    if (!alreadyActive) {
      if (canSelect) {
        tabsApi.select('navigator', true)
      } else if (navBtn && typeof navBtn.click === 'function') {
        navBtn.click()
        if (doc.location && doc.location.hash !== nextHash) doc.location.hash = nextHash
      }
    }
    if ((alreadyActive || !changed) && doc.defaultView && typeof doc.defaultView.dispatchEvent === 'function') {
      try {
        doc.defaultView.dispatchEvent(new doc.defaultView.Event('hashchange'))
      } catch {
        /* ignore */
      }
    }
    return true
  }

