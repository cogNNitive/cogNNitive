  /* ---------------------------------------------------------------------------
     Files view.
     Read-only inventory explorer over `model.files` (precomputed by
     export-console). Browse files (tree + detail) is the primary view; the
     5-stage processing view is the secondary one. There is deliberately no
     mutation, edit or delete affordance anywhere in this view.
     ------------------------------------------------------------------------- */

  var FILES_CATEGORIES = [
    { id: 'source', title: 'Sources' },
    { id: 'asset', title: 'Assets' },
    { id: 'evidence', title: 'Evidence' },
    { id: 'artifact', title: 'Artifacts' },
    { id: 'unclassified', title: 'Unclassified' },
  ]

  var FILES_CATEGORY_LABEL = {
    source: 'source',
    asset: 'asset',
    evidence: 'evidence',
    artifact: 'artifact',
    unclassified: 'unclassified',
  }

  var FILES_PIPELINE_STAGES = [
    { id: 'origins', title: 'Origins' },
    { id: 'sources', title: 'Sources' },
    { id: 'changes', title: 'Changes' },
    { id: 'units', title: 'Units' },
    { id: 'artifacts', title: 'Artifacts' },
  ]

  function filesFmtBytes(bytes) {
    var n = Number(bytes) || 0
    if (n < 1024) return n + ' B'
    if (n < 1048576) return round1(n / 1024) + ' KB'
    if (n < 1073741824) return round1(n / 1048576) + ' MB'
    return round1(n / 1073741824) + ' GB'
  }

  function round1(n) {
    return Math.round(n * 10) / 10
  }

  // The console's own icon set, not a unicode square: an artifact is a package, a
  // table reads as a table, a text document as a page, anything else as a file.
  function filesIconName(entry) {
    if (entry.category === 'artifact') return 'package'
    var ext = String(entry.path || '')
      .toLowerCase()
      .replace(/^.*\./, '')
    if (ext === 'csv' || ext === 'xlsx' || ext === 'tsv') return 'table'
    if (ext === 'md' || ext === 'txt' || ext === 'pdf' || ext === 'docx') return 'file-text'
    return 'file'
  }

  function filesBaseName(p) {
    var s = String(p || '')
    var i = s.lastIndexOf('/')
    return i === -1 ? s : s.slice(i + 1)
  }

  function filesPct(rate) {
    return Math.round((Number(rate) || 0) * 100) + '%'
  }

  // The Files view's frame, the same inside the Navigator and in a standalone Files console.
  var FILES_FRAME =
    '<div class="nn-files-toolbar">' +
    '<div class="nn-files-view-toggle"></div>' +
    '<div class="nn-files-toolbar-actions"><span class="nn-files-stat-pill"></span></div>' +
    '</div>' +
    '<div class="nn-files-view-container view-mode-explorer">' +
    '<div class="nn-files-split">' +
    '<aside class="nn-files-sidebar" aria-label="Workspace Files Categories"></aside>' +
    '<div class="nn-files-detail" aria-label="File Details and Dashboard"></div>' +
    '</div>' +
    '<div class="nn-files-pipeline" aria-label="5-stage processing" style="display: none;"></div>' +
    '</div>'

  function renderFilesTab(doc, files, opts) {
    opts = opts || {}
    var customHost = opts.host && opts.host.nodeType === 1 ? opts.host : null
    var host = customHost || doc.getElementById('nn-tab-files')
    if (!host || !files || !Array.isArray(files.inventory)) return
    host.removeAttribute('hidden')
    host.innerHTML = FILES_FRAME

    var sidebar = host.querySelector('.nn-files-sidebar')
    var detail = host.querySelector('.nn-files-detail')
    var pipeline = host.querySelector('.nn-files-pipeline')
    var split = host.querySelector('.nn-files-split')
    var statPill = host.querySelector('.nn-files-stat-pill')
    var toggle = host.querySelector('.nn-files-view-toggle')

    var inventory = files.inventory
    var stats = files.stats || {}
    var origins = Array.isArray(files.origins) ? files.origins : []
    // Origin ids that contributed each file, so tracing never matches by path prefix.
    var originIdsByPath = {}
    origins.forEach(function (o) {
      ;(Array.isArray(o.files) ? o.files : []).forEach(function (p) {
        if (!originIdsByPath[p]) originIdsByPath[p] = []
        originIdsByPath[p].push(o.id)
      })
    })
    function lightOrigins(out, path) {
      ;(originIdsByPath[path] || []).forEach(function (id) {
        out['origin:' + id] = true
      })
    }
    var lineage = files.lineage || {}
    // The derived Artifacts view (issue #1534): every produced file with the run and step
    // that produced it, the digest its record pinned and whether the bytes on disk still
    // match. Derived by the exporter from the change log and the runs; never a catalog.
    var derivedArtifacts = Array.isArray(files.artifacts) ? files.artifacts : []
    var derivedByPath = {}
    derivedArtifacts.forEach(function (a) {
      if (a && a.artifact_ref) derivedByPath[a.artifact_ref] = a
    })
    var elements = Array.isArray(opts.elements) ? opts.elements : []
    var byPath = {}
    inventory.forEach(function (f) {
      if (f && f.path) byPath[f.path] = f
    })

    // Which units cite which file, matched the same way export does. A unit cites
    // the sidecar document, so the path is folded back to its subject file.
    // Changesets are materialized as `Change` pseudo-units (`<batch>#<id>`); they
    // are NOT knowledge units and get their own bucket and badge.
    var SIDECAR_SUFFIX = '_sidecar_NN.md'
    function citationSubject(raw) {
      var norm = String(raw).replace(/\\/g, '/').replace(/^\/+/, '').split('#')[0]
      if (
        norm.length > SIDECAR_SUFFIX.length &&
        norm.slice(-SIDECAR_SUFFIX.length) === SIDECAR_SUFFIX
      ) {
        return norm.slice(0, norm.length - SIDECAR_SUFFIX.length)
      }
      return norm
    }

    function isChangeUnit(e) {
      return !!(e && e.concept === 'Change' && String(e.id).indexOf('#') >= 0)
    }

    // `testlab_admin_intake_changes_NN#a-01` -> `testlab_admin_intake` (the
    // changeset node id the pipeline Changes column uses).
    function changeNodeIdOf(unitId) {
      return String(unitId)
        .split('#')[0]
        .replace(/_changes_NN$/, '')
    }

    var unitsByPath = {}
    var changesByPath = {}
    elements.forEach(function (e) {
      if (!e || !e.citations) return
      var asChange = isChangeUnit(e)
      Object.keys(e.citations).forEach(function (field) {
        var list = e.citations[field]
        if (!Array.isArray(list)) return
        list.forEach(function (cit) {
          var raw = cit && (cit.path || cit.href)
          if (!raw) return
          var norm = citationSubject(raw)
          inventory.forEach(function (f) {
            if (f.path === norm || f.path.endsWith('/' + norm) || norm.endsWith('/' + f.path)) {
              var bucket = asChange ? changesByPath : unitsByPath
              var key = asChange ? changeNodeIdOf(e.id) : e.id
              if (!bucket[f.path]) bucket[f.path] = []
              if (bucket[f.path].indexOf(key) < 0) bucket[f.path].push(key)
            }
          })
        })
      })
    })

    var state = { mode: 'explorer', selected: '', pipelineSelected: '', collapsed: {}, query: '' }

    var elementsById = {}
    elements.forEach(function (e) {
      if (!e) return
      if (e.id) elementsById[e.id] = e
      if (e.slug && !elementsById[e.slug]) elementsById[e.slug] = e
      if (typeof e.id === 'string') {
        var at = e.id.indexOf('@')
        if (at !== -1) {
          var bare = e.id.slice(at + 1)
          if (!elementsById[bare]) elementsById[bare] = e
        }
        var hash = e.id.indexOf('#')
        if (hash !== -1) {
          var bareHash = e.id.slice(hash + 1)
          if (!elementsById[bareHash]) elementsById[bareHash] = e
        }
      }
    })

    function kuBadge(unitId) {
      var target = elementsById[unitId]
      var ref = {
        id: target && target.id ? target.id : String(unitId),
        label: (target && (target.name || target.slug)) || String(unitId),
      }
      if (target && target.concept) ref.concept = target.concept
      // The address needs the owning model: without it the badge renders a bare
      // `@slug`, which is not a parseable unit address.
      if (target && target.modelId) ref.model = target.modelId
      if (!UI || typeof UI.Ku !== 'function') return el('span', 'nn-badge', ref.label)
      try {
        return UI.Ku('element', ref, {
          doc: doc,
          onReveal: function (descriptor) {
            if (typeof opts.onReveal === 'function') opts.onReveal(descriptor)
          },
        })
      } catch {
        return el('span', 'nn-badge', ref.label)
      }
    }

    // A non-KU node still reads like a console badge: same `nn-ku` shell and
    // nature grammar, custom icon, semantic colors, but no unit affordances.
    var NON_KU_BADGE = {
      origins: { kind: 'origin', nature: 'container', home: 'domain', icon: 'database' },
      origin: { kind: 'origin', nature: 'container', home: 'domain', icon: 'database' },
      sources: { kind: 'source', nature: 'content', home: 'source', icon: 'file-text' },
      source: { kind: 'source', nature: 'content', home: 'source', icon: 'file-text' },
      changes: { kind: 'change', nature: 'container', home: 'model', icon: 'git-branch' },
      change: { kind: 'change', nature: 'container', home: 'model', icon: 'git-branch' },
      artifacts: { kind: 'artifact', nature: 'content', home: 'source', icon: 'package' },
      artifact: { kind: 'artifact', nature: 'content', home: 'source', icon: 'package' },
    }

    function similarBadge(kindKey, label, title) {
      if (UI && typeof UI.ConceptBadge === 'function') {
        return UI.ConceptBadge(kindKey, label, { title: title, doc: doc })
      }
      var spec = NON_KU_BADGE[kindKey] || NON_KU_BADGE.sources
      var badge = el('span', 'nn-ku nn-concept-badge')
      badge.setAttribute('data-ku-kind', spec.kind)
      badge.setAttribute('data-ku-nature', spec.nature)
      badge.setAttribute('data-ku-home', spec.home)
      if (title) badge.setAttribute('title', title)
      if (spec.icon && typeof nnIcons !== 'undefined' && typeof nnIcons.getSvg === 'function') {
        var iconEl = el('span', 'nn-ku-icon')
        iconEl.setAttribute('aria-hidden', 'true')
        iconEl.innerHTML = nnIcons.getSvg(spec.icon, { size: 13 })
        badge.appendChild(iconEl)
      }
      badge.appendChild(el('span', 'nn-ku-label', String(label == null ? '' : label)))
      return badge
    }

    function matchesQuery(entry) {
      if (!state.query) return true
      return entry.path.toLowerCase().indexOf(state.query) >= 0
    }

    /* ---- sidebar ---------------------------------------------------------- */

    function renderSidebar() {
      if (!sidebar) return
      sidebar.innerHTML = ''

      var search = UI.SearchInput(
        {
          value: state.query,
          placeholder: 'Filter files by path\u2026',
          ariaLabel: 'Filter files by path',
          onInput: function (value) {
            state.query = value.toLowerCase().trim()
            renderSidebar()
            var next = sidebar.querySelector('.nn-search-input')
            next.focus()
            if (next.setSelectionRange) next.setSelectionRange(next.value.length, next.value.length)
          },
        },
        { doc: doc },
      )
      sidebar.appendChild(search)

      var anyGroup = false
      FILES_CATEGORIES.forEach(function (cat) {
        var members = inventory.filter(function (f) {
          return f.category === cat.id && matchesQuery(f)
        })
        if (!members.length) return
        anyGroup = true
        var collapsed = state.collapsed[cat.id] === true
        var group = el('div', 'nn-category-group')
        var head = el('div', 'nn-category-header' + (collapsed ? ' collapsed' : ''))
        head.setAttribute('role', 'button')
        head.setAttribute('tabindex', '0')
        head.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
        var headMain = el('span', 'nn-category-header-main')
        var chevron = el('span', 'chevron')
        chevron.innerHTML = UI.icon(collapsed ? 'chevron-right' : 'chevron-down', 14)
        chevron.setAttribute('aria-hidden', 'true')
        headMain.appendChild(chevron)
        headMain.appendChild(el('span', null, cat.title))
        head.appendChild(headMain)
        head.appendChild(el('span', 'nn-category-badge', String(members.length)))
        function toggle() {
          state.collapsed[cat.id] = !collapsed
          renderSidebar()
        }
        head.addEventListener('click', toggle)
        head.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault()
            toggle()
          }
        })
        group.appendChild(head)

        if (!collapsed) {
          var tree = el('div', 'nn-category-tree')
          members.forEach(function (entry) {
            var row = el('div', 'nn-file-row' + (state.selected === entry.path ? ' active' : ''))
            row.setAttribute('role', 'button')
            row.setAttribute('tabindex', '0')
            row.setAttribute('data-path', entry.path)
            row.setAttribute('title', entry.path)
            var icon = el('span', 'nn-file-icon')
            icon.innerHTML = UI.icon(filesIconName(entry), 14)
            icon.setAttribute('aria-hidden', 'true')
            row.appendChild(icon)
            row.appendChild(el('span', 'nn-file-name', filesBaseName(entry.path)))
            row.appendChild(el('span', 'nn-file-size', filesFmtBytes(entry.size)))
            if (entry.uncited || (entry.sidecar && entry.sidecar.exists === false)) {
              var warn = el('span', 'nn-badge-warning', '!')
              warn.setAttribute(
                'title',
                entry.uncited ? 'Not cited by any knowledge unit or change' : 'No sidecar',
              )
              row.appendChild(warn)
            }
            function open() {
              selectFile(entry.path)
            }
            row.addEventListener('click', open)
            row.addEventListener('keydown', function (ev) {
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault()
                open()
              }
            })
            tree.appendChild(row)
          })
          group.appendChild(tree)
        }
        sidebar.appendChild(group)
      })

      if (!anyGroup) sidebar.appendChild(
        UI.EmptyState({ message: 'No files match this filter.' }, { doc: doc }),
      )
    }

    /* ---- workspace dashboard ---------------------------------------------- */

    function renderDashboard() {
      if (!detail) return
      detail.innerHTML = ''
      var dash = el('div', 'nn-files-dashboard')

      var items = []
      function addStat(label, value, hint) {
        items.push({ label: label, value: value, hint: hint })
      }
      addStat('Files', String(stats.totalFiles || inventory.length), 'indexed in this workspace')
      addStat('Footprint', filesFmtBytes(stats.totalBytes || 0), 'total bytes on disk')
      addStat(
        'Source coverage',
        filesPct(stats.sourceCoverageRate),
        (stats.uncitedSourceCount || 0) + ' uncited',
      )
      addStat(
        'Sidecars',
        String(
          (stats.sidecarMissingCount || 0) +
            (stats.sidecarInvalidCount || 0) +
            (stats.sidecarMismatchCount || 0),
        ),
        'missing, invalid or stale',
      )
      dash.appendChild(UI.KpiGrid({ items: items }, { doc: doc }))

      var byCategory = stats.storageByCategory || {}
      var palette = ['#3b82f6', '#8b5cf6', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444']
      var storageWrap = el('div', 'nn-files-section')
      storageWrap.appendChild(el('h3', 'nn-files-section-title', 'Storage distribution'))
      storageWrap.appendChild(
        UI.StackedBar(
          {
            ariaLabel: 'Storage by category',
            segments: FILES_CATEGORIES.map(function (cat, i) {
              var bytes = byCategory[cat.id] || 0
              return {
                label: cat.title,
                value: bytes,
                display: filesFmtBytes(bytes),
                color: palette[i % palette.length],
              }
            }),
          },
          { doc: doc },
        ),
      )
      dash.appendChild(storageWrap)

      if (origins.length) {
        var table = UI.DataTable(
          {
            columns: [
              {
                key: 'alias',
                label: 'Origin',
                sortable: true,
                value: function (o) {
                  return String(o.alias || o.id)
                },
                render: function (name, o) {
                  var cell = el('span')
                  cell.appendChild(el('code', null, name))
                  if (o.origin) cell.appendChild(el('span', null, ' ' + String(o.origin)))
                  return cell
                },
              },
              {
                key: 'state',
                label: 'State',
                sortable: true,
                value: function (o) {
                  return String(o.state || 'adhoc')
                },
                render: function (state) {
                  var cell = el('span')
                  cell.appendChild(el('span', 'nn-origin-state-dot ' + state))
                  cell.appendChild(el('span', null, ' ' + state))
                  return cell
                },
              },
              {
                key: 'files',
                label: 'Files',
                sortable: true,
                value: function (o) {
                  return (o.files || []).length
                },
              },
            ],
            rows: origins,
          },
          { doc: doc },
        )
        table.classList.add('nn-origins-table')
        // Origin rows are filesystem facts, not knowledge-unit references.
        table.setAttribute('data-ku-exempt', '1')
        var originsWrap = el('div', 'nn-files-origins')
        originsWrap.appendChild(el('h3', 'nn-files-section-title', 'Origins'))
        originsWrap.appendChild(table)
        dash.appendChild(originsWrap)
      }

      // Alerts holds what is wrong with each file; here is only how many there are.
      var flagged = {}
      alertsOf(consoleMeta || {}, { files: files, changes: opts.changes }).open.forEach(
        function (row) {
          if (row.path) flagged[row.path] = true
        },
      )
      var flaggedCount = Object.keys(flagged).length
      if (flaggedCount) {
        var text =
          plural(flaggedCount, 'file has', 'files have') + ' an integrity alert.'
        // A standalone Files console has no Alerts view to open.
        var note = doc.documentElement.hasAttribute('data-nn-scope')
          ? el('p', 'nn-files-hint', text)
          : hashLink('#alerts', text, 'nn-summary-warning-link')
        dash.appendChild(note)
      }

      detail.appendChild(dash)
    }

    /* ---- per-file detail -------------------------------------------------- */

    function renderFileDetail(entry) {
      if (!detail) return
      detail.innerHTML = ''
      var card = el('div', 'nn-file-detail-card')

      card.appendChild(
        UI.Breadcrumb(
          {
            items: [
              {
                label: 'Workspace overview',
                href: '#files',
                onSelect: function () {
                  selectFile('')
                },
              },
              { label: entry.path },
            ],
          },
          { doc: doc },
        ),
      )

      var header = el('div', 'nn-file-detail-header')
      header.appendChild(el('h2', 'nn-file-detail-title', filesBaseName(entry.path)))
      header.appendChild(
        el('span', 'nn-badge', FILES_CATEGORY_LABEL[entry.category] || entry.category),
      )
      card.appendChild(header)
      card.appendChild(el('p', 'nn-file-detail-path', entry.path))

      var attrs = el('div', 'nn-file-attrs-grid')
      function attr(label, value, extra) {
        var cell = el('div', 'nn-file-attr')
        cell.appendChild(el('span', 'nn-file-attr-label', label))
        var val = el('span', 'nn-file-attr-value', value)
        if (extra) val.appendChild(extra)
        cell.appendChild(val)
        attrs.appendChild(cell)
      }
      attr('Size', filesFmtBytes(entry.size))
      attr('Type', String(entry.mimeType || ''))
      attr('Modified', entry.mtime ? String(entry.mtime) : '\u2014')
      var copy = doc.createElement('button')
      copy.type = 'button'
      copy.className = 'nn-hash-copy'
      copy.textContent = String(entry.sha256 || '').slice(0, 16)
      copy.setAttribute('title', 'Copy full SHA-256')
      copy.addEventListener('click', function () {
        var text = String(entry.sha256 || '')
        var view = doc.defaultView
        UI.copyText(text, doc).then(function (ok) {
          if (ok) {
            copy.textContent = 'copied'
            if (view && view.setTimeout) {
              view.setTimeout(function () {
                copy.textContent = text.slice(0, 16)
              }, 1200)
            }
          }
        })
      })
      attr('SHA-256', '', copy)
      card.appendChild(attrs)

      // The derived producer of this file (issue #1534): which run and step wrote it, the
      // digest its record pinned, and whether the bytes on disk still match. A file no
      // record names says so, instead of showing an empty block a reader has to interpret.
      var derivedArtifact = derivedByPath[entry.path]
      if (derivedArtifact) {
        var prod = el('div', 'nn-file-section')
        prod.appendChild(el('h3', 'nn-files-section-title', 'Produced by'))
        prod.setAttribute('data-artifact-lineage', derivedArtifact.origin)
        var producer = derivedArtifact.produced_by
        if (producer && producer.run) {
          var runLine = el('p', 'nn-file-derived-line')
          runLine.appendChild(el('span', 'nn-file-derived-run', producer.run))
          if (producer.step) {
            runLine.appendChild(el('span', 'nn-file-derived-sep', ' \u00b7 '))
            runLine.appendChild(el('span', 'nn-file-derived-step', producer.step))
          }
          prod.appendChild(runLine)
        } else if (derivedArtifact.origin === 'change') {
          prod.appendChild(
            el('p', 'nn-file-derived-line', 'Recorded by an applied produce_artifact change.'),
          )
        } else {
          prod.appendChild(
            el(
              'p',
              'nn-file-derived-line',
              'No record names a producer for this file; record how it was produced.',
            ),
          )
        }
        if (derivedArtifact.status)
          prod.appendChild(el('p', 'nn-file-derived-status', 'Status: ' + derivedArtifact.status))
        if (derivedArtifact.recorded_hash) {
          prod.appendChild(
            el(
              'p',
              'nn-file-derived-hash',
              'Recorded digest: ' + String(derivedArtifact.recorded_hash).slice(0, 16),
            ),
          )
        }
        if (derivedArtifact.stale) {
          var stale = el('p', 'nn-file-derived-stale', 'Stale: the file changed after it was recorded.')
          stale.setAttribute('role', 'status')
          prod.appendChild(stale)
        }
        card.appendChild(prod)
      }

      if (entry.sidecar) {
        var side = el('div', 'nn-file-section')
        side.appendChild(el('h3', 'nn-files-section-title', 'Sidecar'))
        var status = el('p', 'nn-file-sidecar-status')
        if (!entry.sidecar.exists) {
          status.textContent = 'No sidecar for this file.'
        } else if (!entry.sidecar.valid) {
          status.textContent =
            'Sidecar is not valid: ' + String(entry.sidecar.error || 'unknown error')
        } else {
          status.textContent =
            'Sidecar ' +
            String(entry.sidecar.path || '') +
            (entry.sidecar.sha256Matches === false
              ? ' — digest does not match the file (stale sidecar).'
              : ' — digest matches the file.')
        }
        side.appendChild(status)
        card.appendChild(side)
      }

      var citedUnits = unitsByPath[entry.path] || []
      var citedChanges = changesByPath[entry.path] || []
      var citSection = el('div', 'nn-file-section')
      citSection.appendChild(
        el('h3', 'nn-files-section-title', 'Knowledge units (' + String(citedUnits.length) + ')'),
      )
      if (citedUnits.length) {
        var list = el('div', 'nn-lineage-units')
        citedUnits.forEach(function (uid) {
          list.appendChild(kuBadge(uid))
        })
        citSection.appendChild(list)
      } else {
        citSection.appendChild(
          el(
            'p',
            'nn-file-hint',
            citedChanges.length
              ? 'No knowledge unit cites this file directly; the changes below reference it.'
              : 'No knowledge unit cites this file, and no change uses it as evidence.',
          ),
        )
      }
      card.appendChild(citSection)

      if (citedChanges.length) {
        var changeSection = el('div', 'nn-file-section')
        changeSection.appendChild(
          el('h3', 'nn-files-section-title', 'Changes (' + String(citedChanges.length) + ')'),
        )
        var changeList = el('div', 'nn-lineage-units')
        citedChanges.forEach(function (csId) {
          changeList.appendChild(similarBadge('change', csId))
        })
        changeSection.appendChild(changeList)
        card.appendChild(changeSection)
      }

      // The lineage repeats nothing already listed above.
      var line = lineage[entry.path]
      if (line) {
        var canonical = function (id) {
          return (elementsById[id] && elementsById[id].id) || id
        }
        var listed = {}
        citedUnits.forEach(function (uid) {
          listed[canonical(uid)] = true
        })
        var units = line.unitIds || []
        var moreUnits = units.some(function (uid) {
          return !listed[canonical(uid)]
        })
        var changeIds = line.changesetIds || []
        var moreChanges = changeIds.some(function (id) {
          return citedChanges.indexOf(id) === -1
        })
        var sourcePaths = (line.sourcePaths || []).filter(function (p) {
          return p !== entry.path
        })
        if (moreUnits || moreChanges || sourcePaths.length) {
          var tiers = el('div', 'nn-lineage-tier')
          tiers.appendChild(el('h3', 'nn-lineage-tier-title', 'Reverse lineage'))
          if (moreUnits) {
            var chain = el('div', 'nn-lineage-units')
            units.forEach(function (uid) {
              chain.appendChild(kuBadge(uid))
            })
            tiers.appendChild(chain)
          }
          if (moreChanges) {
            tiers.appendChild(el('p', 'nn-lineage-sub', 'Changes: ' + changeIds.join(', ')))
          }
          if (sourcePaths.length) {
            tiers.appendChild(
              el('p', 'nn-lineage-sub', 'Original files: ' + sourcePaths.join(', ')),
            )
          }
          card.appendChild(tiers)
        }
      }

      var actions = el('div', 'nn-file-actions')
      var openBtn = doc.createElement('button')
      openBtn.type = 'button'
      openBtn.className = 'nn-btn nn-btn-secondary'
      openBtn.textContent = 'Open / Preview'
      openBtn.addEventListener('click', function () {
        openPreview(entry)
      })
      actions.appendChild(openBtn)
      card.appendChild(actions)

      detail.appendChild(card)
    }

    /* ---- pipeline view ---------------------------------------------------- */

    /**
     * The one-line producer summary of a derived artifact: who produced it, and where it
     * stands. A file no record names says so instead of pretending to have a producer.
     */
    function artifactSub(a) {
      var who =
        a.produced_by && a.produced_by.run
          ? a.produced_by.run + (a.produced_by.step ? ' · ' + a.produced_by.step : '')
          : a.origin === 'change'
            ? 'recorded by a change'
            : 'unrecorded'
      return (a.status ? a.status + ' · ' : '') + who
    }

    function renderPipeline() {
      if (!pipeline) return
      pipeline.innerHTML = ''
      var sourcesStage = inventory.filter(function (f) {
        return f.category === 'source'
      })
      var artifactsStage = inventory.filter(function (f) {
        return f.category === 'artifact'
      })
      var unitSet = {}
      Object.keys(unitsByPath).forEach(function (p) {
        unitsByPath[p].forEach(function (uid) {
          unitSet[uid] = true
        })
      })
      Object.keys(lineage).forEach(function (k) {
        ;(lineage[k].unitIds || []).forEach(function (uid) {
          unitSet[uid] = true
        })
      })
      var unitIds = Object.keys(unitSet).sort()
      // Changes come from the domain's own changeset records; lineage only adds
      // the highlighting, so the column is never empty when changes exist.
      var changeRecords = Array.isArray(opts.changes) ? opts.changes : []
      var changeNode = {}
      changeRecords.forEach(function (cs) {
        var path = String((cs && cs.path) || '')
        var id = path
          .split('/')
          .pop()
          .replace(/_changes_NN\.md$/i, '')
        if (id)
          changeNode[id] = { name: (cs && cs.title) || id, sub: (cs && cs.status) || 'changeset' }
      })
      Object.keys(lineage).forEach(function (k) {
        ;(lineage[k].changesetIds || []).forEach(function (id) {
          if (!changeNode[id]) changeNode[id] = { name: id, sub: 'changeset' }
        })
      })
      var changeIds = Object.keys(changeNode).sort()

      var content = {
        origins: origins.map(function (o) {
          return {
            id: 'origin:' + o.id,
            name: o.alias || o.id,
            sub: plural((o.files || []).length, 'file') + ' · ' + (o.state || 'adhoc'),
          }
        }),
        sources: sourcesStage.map(function (f) {
          return {
            id: 'file:' + f.path,
            name: filesBaseName(f.path),
            sub: FILES_CATEGORY_LABEL[f.category] + ' · ' + filesFmtBytes(f.size),
          }
        }),
        changes: changeIds.map(function (id) {
          return { id: 'change:' + id, name: changeNode[id].name, sub: changeNode[id].sub }
        }),
        units: unitIds.map(function (id) {
          var target = elementsById[id]
          return {
            id: 'unit:' + id,
            unitId: id,
            name: (target && (target.name || target.slug)) || id,
            sub: 'knowledge unit',
          }
        }),
        artifacts: artifactsStage.map(function (f) {
          var derived = derivedByPath[f.path]
          // The column says who produced the file and where it stands, which is the one
          // thing a person opens this view to read. Size is the fallback for a file no
          // record names, so the column is never blank.
          return {
            id: 'file:' + f.path,
            name: filesBaseName(f.path),
            sub: derived ? artifactSub(derived) : filesFmtBytes(f.size),
            badge: derived && derived.stale ? 'stale' : '',
          }
        }),
      }

      FILES_PIPELINE_STAGES.forEach(function (stage) {
        // The Origins column exists only when something declares an origin.
        if (stage.id === 'origins' && !origins.length) return
        var col = el('div', 'nn-pipeline-stage')
        var head = el('div', 'nn-pipeline-stage-head')
        head.appendChild(el('span', null, stage.title))
        head.appendChild(el('span', 'nn-category-badge', String(content[stage.id].length)))
        col.appendChild(head)
        var nodes = el('div', 'nn-pipeline-nodes')
        content[stage.id].forEach(function (item) {
          nodes.appendChild(pipelineNode(stage.id, item))
        })
        col.appendChild(nodes)
        pipeline.appendChild(col)
      })

      // Clicking the empty area of the flow clears the pinned selection.
      pipeline.onclick = function (ev) {
        if (ev && ev.target === pipeline) clearPipelineSelection()
      }
    }

    function pipelineNode(stageId, item) {
      var node = el('div', 'nn-pipeline-node')
      node.setAttribute('data-node', item.id)
      node.setAttribute('role', 'button')
      node.setAttribute('tabindex', '0')
      node.setAttribute('aria-pressed', 'false')
      node.setAttribute('title', item.name + ' \u2014 ' + item.sub)
      // A stale artifact is marked on the node itself: the one state a person must see
      // without opening the file.
      if (item.badge === 'stale') node.setAttribute('data-artifact-stale', 'true')
      // Units use the official console badge; every other stage is not a KU and
      // gets the matching non-unit badge.
      var badge =
        stageId === 'units' && item.unitId
          ? kuBadge(item.unitId)
          : similarBadge(stageId, item.name, item.sub)
      node.appendChild(badge)
      node.addEventListener('click', function (ev) {
        // Badge affordances (kebab, actions, change pip) belong to the KU
        // framework: do not swallow them, and do not select on their click.
        var target = ev && ev.target
        if (
          target &&
          typeof target.closest === 'function' &&
          target.closest(
            '[data-ku-more], .nn-ku-more, [data-ku-action], .nn-ku-action, .nn-ku-change-pip, [data-nn-component="ku-change-pip"]',
          )
        ) {
          return
        }
        selectPipelineNode(item.id)
      })
      node.addEventListener('keydown', function (ev) {
        var key = ev && ev.key
        if (key !== 'Enter' && key !== ' ' && key !== 'Spacebar') return
        var target = ev && ev.target
        if (
          target &&
          typeof target.closest === 'function' &&
          target.closest(
            '[data-ku-more], .nn-ku-more, [data-ku-action], .nn-ku-action, .nn-ku-change-pip, [data-nn-component="ku-change-pip"]',
          )
        ) {
          return
        }
        if (ev.preventDefault) ev.preventDefault()
        selectPipelineNode(item.id)
      })
      return node
    }

    // Selection replaces the old hover trace: a click pins the node and its
    // connected chain; clicking the same node (or the empty column area) clears.
    function selectPipelineNode(nodeId) {
      state.pipelineSelected = state.pipelineSelected === nodeId ? '' : nodeId
      syncPipelineSelection()
      // A file node keeps its explorer detail in sync with the pinned node.
      var path = nodeId.indexOf('file:') === 0 ? nodeId.slice(5) : ''
      if (state.pipelineSelected && path && byPath[path]) selectFile(path)
    }

    function clearPipelineSelection() {
      state.pipelineSelected = ''
      syncPipelineSelection()
    }

    function syncPipelineSelection() {
      if (!pipeline) return
      if (state.pipelineSelected) highlight(state.pipelineSelected)
      else clearHighlight()
      var nodes = pipeline.querySelectorAll('.nn-pipeline-node')
      ;[].slice.call(nodes).forEach(function (node) {
        var on = node.getAttribute('data-node') === state.pipelineSelected
        node.classList.toggle('nn-pipeline-selected', on)
        node.setAttribute('aria-pressed', on ? 'true' : 'false')
      })
    }

    // Selection tracing: a source lights up the units that cite it, the changes
    // that use it as evidence, and the artifacts whose reverse lineage points
    // back at it. Tracing works bidirectionally from any stage (origins, sources,
    // changes, units, artifacts). Everything else dims.
    function connectedTo(nodeId) {
      var out = {}
      out[nodeId] = true

      if (nodeId.indexOf('file:') === 0) {
        var path = nodeId.slice(5)
        lightOrigins(out, path)
        var units = unitsByPath[path] || []
        units.forEach(function (uid) {
          out['unit:' + uid] = true
        })
        ;(changesByPath[path] || []).forEach(function (csId) {
          out['change:' + csId] = true
        })
        if (lineage[path]) {
          var entry = lineage[path]
          ;(entry.sourcePaths || []).forEach(function (sp) {
            out['file:' + sp] = true
            lightOrigins(out, sp)
          })
          ;(entry.unitIds || []).forEach(function (uid) {
            out['unit:' + uid] = true
          })
          ;(entry.changesetIds || []).forEach(function (csId) {
            out['change:' + csId] = true
          })
        }
        Object.keys(lineage).forEach(function (artifactPath) {
          var entry = lineage[artifactPath]
          var hit =
            (entry.sourcePaths || []).indexOf(path) >= 0 ||
            (entry.unitIds || []).some(function (uid) {
              return units.indexOf(uid) >= 0
            })
          if (hit) {
            out['file:' + artifactPath] = true
            ;(entry.changesetIds || []).forEach(function (id) {
              out['change:' + id] = true
            })
          }
        })
      } else if (nodeId.indexOf('unit:') === 0) {
        var uid = nodeId.slice(5)
        Object.keys(unitsByPath).forEach(function (p) {
          if ((unitsByPath[p] || []).indexOf(uid) >= 0) {
            out['file:' + p] = true
            lightOrigins(out, p)
            ;(changesByPath[p] || []).forEach(function (csId) {
              out['change:' + csId] = true
            })
          }
        })
        var targetEl = elementsById[uid]
        if (targetEl && Array.isArray(targetEl.history)) {
          targetEl.history.forEach(function (h) {
            if (h.batch) out['change:' + h.batch.replace(/_changes_NN$/, '')] = true
          })
        }
        Object.keys(lineage).forEach(function (artifactPath) {
          var entry = lineage[artifactPath]
          if ((entry.unitIds || []).indexOf(uid) >= 0) {
            out['file:' + artifactPath] = true
            ;(entry.changesetIds || []).forEach(function (id) {
              out['change:' + id] = true
            })
          }
        })
      } else if (nodeId.indexOf('change:') === 0) {
        var csId = nodeId.slice(7)
        Object.keys(changesByPath).forEach(function (p) {
          if ((changesByPath[p] || []).indexOf(csId) >= 0) {
            out['file:' + p] = true
            lightOrigins(out, p)
            ;(unitsByPath[p] || []).forEach(function (uid) {
              out['unit:' + uid] = true
            })
          }
        })
        Object.keys(lineage).forEach(function (artifactPath) {
          var entry = lineage[artifactPath]
          if ((entry.changesetIds || []).indexOf(csId) >= 0) {
            out['file:' + artifactPath] = true
          }
        })
      } else if (nodeId.indexOf('origin:') === 0) {
        var originId = nodeId.slice(7)
        inventory.forEach(function (f) {
          if ((originIdsByPath[f.path] || []).indexOf(originId) >= 0) {
            out['file:' + f.path] = true
            ;(unitsByPath[f.path] || []).forEach(function (uid) {
              out['unit:' + uid] = true
            })
            ;(changesByPath[f.path] || []).forEach(function (csId) {
              out['change:' + csId] = true
            })
          }
        })
      }

      return out
    }

    function highlight(nodeId) {
      var keep = connectedTo(nodeId)
      var nodes = pipeline.querySelectorAll('.nn-pipeline-node')
      ;[].slice.call(nodes).forEach(function (node) {
        var id = node.getAttribute('data-node')
        var isSelected = id === nodeId
        var isConnected = !!keep[id]
        node.classList.toggle('nn-pipeline-highlight', isSelected)
        node.classList.toggle('nn-pipeline-connected', isConnected && !isSelected)
        node.classList.toggle('dimmed', !isConnected)
        if (isSelected) {
          node.style.order = '-2'
        } else if (isConnected) {
          node.style.order = '-1'
        } else {
          node.style.order = '0'
        }
      })
      // Reset scroll to top on all stages so elevated items are immediately visible
      var cols = pipeline.querySelectorAll('.nn-pipeline-nodes')
      ;[].slice.call(cols).forEach(function (col) {
        col.scrollTop = 0
      })
    }

    function clearHighlight() {
      var nodes = pipeline.querySelectorAll('.nn-pipeline-node')
      ;[].slice.call(nodes).forEach(function (node) {
        node.classList.remove('dimmed')
        node.classList.remove('nn-pipeline-highlight')
        node.classList.remove('nn-pipeline-connected')
        node.style.order = ''
      })
    }

    /* ---- preview dialog --------------------------------------------------- */

    function openPreview(entry) {
      var body = el('div', 'nn-dialog-pane nn-file-preview-body')
      var mime = String(entry.mimeType || '')
      var truncated = entry.snippetTruncated === true
      if (typeof entry.snippet === 'string' && mime.indexOf('image/') !== 0) {
        var pre = el('pre', 'nn-file-preview-code')
        var code = doc.createElement('code')
        // textContent: file content is never parsed as markup (XSS invariant).
        code.textContent = entry.snippet
        pre.appendChild(code)
        body.appendChild(pre)
        if (truncated) {
          body.appendChild(
            el(
              'p',
              'nn-file-preview-note',
              'Preview truncated. The complete file stays in the workspace.',
            ),
          )
        }
      } else {
        var card = el('div', 'nn-file-binary-card')
        card.appendChild(el('p', null, 'This file is not inlined in the console payload.'))
        card.appendChild(el('p', 'nn-file-attr-value', 'SHA-256: ' + String(entry.sha256 || '')))
        card.appendChild(el('p', 'nn-file-attr-value', 'Workspace path: ' + entry.path))
        body.appendChild(card)
      }

      var copyBtn = el('button', 'nn-edit-btn nn-edit-btn-secondary', 'Copy Content')
      copyBtn.type = 'button'
      copyBtn.id = 'nn-file-preview-copy'
      copyBtn.addEventListener('click', function () {
        if (typeof entry.snippet === 'string') UI.copyText(entry.snippet, doc)
      })
      var closeBtn = el('button', 'nn-edit-btn nn-edit-btn-secondary', 'Close')
      closeBtn.type = 'button'
      var dialog = openDialog(doc, 'nn-file-preview-dialog', {
        title: filesBaseName(entry.path),
        className: 'nn-dialog-wide',
        head: [
          el('span', 'nn-badge', FILES_CATEGORY_LABEL[entry.category] || entry.category),
          el('span', 'nn-file-preview-size', filesFmtBytes(entry.size)),
        ],
        body: [body],
        footer: [copyBtn, closeBtn],
      })
      closeBtn.addEventListener('click', dialog.cancel)
    }

    /* ---- state ------------------------------------------------------------ */

    var modeTabs = null
    if (toggle) {
      modeTabs = UI.Tabs(
        {
          variant: 'segmented',
          ariaLabel: 'Files view',
          items: [
            ['explorer', 'Browse files'],
            ['pipeline', 'Processing stages'],
          ].map(function (pair) {
            return { id: pair[0], label: pair[1], attrs: { 'data-mode': pair[0] } }
          }),
          onSelect: function (mode) {
            setMode(mode)
          },
        },
        { doc: doc },
      )
      toggle.textContent = ''
      toggle.appendChild(modeTabs)
    }

    function setMode(mode) {
      state.mode = mode === 'pipeline' ? 'pipeline' : 'explorer'
      if (modeTabs) modeTabs.select(state.mode)
      if (split) split.style.display = state.mode === 'explorer' ? 'flex' : 'none'
      if (pipeline) pipeline.style.display = state.mode === 'pipeline' ? 'flex' : 'none'
      if (statPill) {
        statPill.textContent =
          state.mode === 'explorer'
            ? plural(inventory.length, 'file')
            : String(FILES_PIPELINE_STAGES.length) + ' stages'
      }
    }

    function selectFile(path) {
      state.selected = path && byPath[path] ? path : ''
      if (customHost && typeof opts.onPath === 'function') opts.onPath(state.selected)
      if (state.selected) {
        renderFileDetail(byPath[state.selected])
        if (!customHost) {
          try {
            if (doc.location) doc.location.hash = buildViewHash('files', parseViewHash(doc.location.hash).q, doc.location.hash, { path: state.selected })
          } catch {
            /* file:// may refuse hash writes */
          }
        }
      } else {
        renderDashboard()
        if (!customHost) {
          try {
            if (doc.location) doc.location.hash = buildViewHash('files', parseViewHash(doc.location.hash).q, doc.location.hash, { path: '' })
          } catch {
            /* ignore */
          }
        }
      }
      renderSidebar()
    }


    renderSidebar()
    renderDashboard()
    renderPipeline()
    setMode('explorer')

    // Deep link: #files&path=<encoded workspace path>
    function hashPath() {
      return parseViewHash(doc.location ? doc.location.hash : '').path || ''
    }

    var onHashPath = function () {
      var wanted = hashPath()
      if (wanted && byPath[wanted]) {
        if (wanted !== state.selected) selectFile(wanted)
        return
      }
      if (!wanted && state.selected && /^#files(?![&\w])/.test(String(doc.location.hash || ''))) {
        selectFile('')
      }
    }
    if (doc.defaultView) doc.defaultView.addEventListener('nn:hashchange', onHashPath)

    var initial = hashPath()
    if (initial && byPath[initial]) selectFile(initial)
  }

