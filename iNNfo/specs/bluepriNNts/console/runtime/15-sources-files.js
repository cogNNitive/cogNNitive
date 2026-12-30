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

  function renderFilesTab(doc, files, opts) {
    opts = opts || {}
    var customHost = opts.host && opts.host.nodeType === 1 ? opts.host : null
    var host = customHost || doc.getElementById('nn-tab-files')
    if (!host || !files || !Array.isArray(files.inventory)) return
    host.removeAttribute('hidden')

    var sidebar = customHost ? customHost.querySelector('.nn-files-sidebar') : doc.getElementById('nn-files-sidebar')
    var detail = customHost ? customHost.querySelector('.nn-files-detail') : doc.getElementById('nn-files-detail')
    var pipeline = customHost ? customHost.querySelector('.nn-files-pipeline') : doc.getElementById('nn-files-pipeline')
    var split = host.querySelector('.nn-files-split')
    var statPill = customHost
      ? customHost.querySelector('.nn-files-stat-pill')
      : doc.getElementById('nn-files-active-stat')
    var explorerBtn = customHost
      ? customHost.querySelector('[data-mode="explorer"]')
      : doc.getElementById('nn-files-mode-explorer')
    var pipelineBtn = customHost
      ? customHost.querySelector('[data-mode="pipeline"]')
      : doc.getElementById('nn-files-mode-pipeline')
    var dialog = doc.getElementById('nn-file-preview-dialog')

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

      var search = doc.createElement('input')
      search.type = 'search'
      search.className = 'nn-input'
      search.setAttribute('placeholder', 'Filter files by path\u2026')
      search.setAttribute('aria-label', 'Filter files by path')
      search.value = state.query
      search.addEventListener('input', function () {
        state.query = String(search.value || '')
          .toLowerCase()
          .trim()
        renderSidebar()
      })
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

      if (!anyGroup) sidebar.appendChild(el('p', 'nn-files-empty', 'No files match this filter.'))
    }

    /* ---- workspace dashboard ---------------------------------------------- */

    function renderDashboard() {
      if (!detail) return
      detail.innerHTML = ''
      var dash = el('div', 'nn-files-dashboard')

      var kpis = el('div', 'nn-files-kpis')
      function kpi(label, value, sub) {
        kpis.appendChild(kpiCard(label, value, sub))
      }
      kpi('Files', String(stats.totalFiles || inventory.length), 'indexed in this workspace')
      kpi('Footprint', filesFmtBytes(stats.totalBytes || 0), 'total bytes on disk')
      kpi(
        'Source coverage',
        filesPct(stats.sourceCoverageRate),
        (stats.uncitedSourceCount || 0) + ' uncited',
      )
      kpi(
        'Sidecars',
        String(
          (stats.sidecarMissingCount || 0) +
            (stats.sidecarInvalidCount || 0) +
            (stats.sidecarMismatchCount || 0),
        ),
        'missing, invalid or stale',
      )
      dash.appendChild(kpis)

      var byCategory = stats.storageByCategory || {}
      var segments = el('div', 'nn-storage-bar')
      var legend = el('div', 'nn-storage-legend')
      var palette = ['#3b82f6', '#8b5cf6', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444']
      FILES_CATEGORIES.forEach(function (cat, i) {
        var bytes = byCategory[cat.id] || 0
        if (!bytes) return
        var pct = stats.totalBytes ? (bytes / stats.totalBytes) * 100 : 0
        var seg = el('div', 'nn-storage-segment')
        seg.style.width = pct.toFixed(2) + '%'
        seg.style.background = palette[i % palette.length]
        seg.setAttribute('title', cat.title + ': ' + filesFmtBytes(bytes))
        segments.appendChild(seg)
        var item = el('span', 'nn-storage-legend-item')
        var dot = el('span', 'nn-storage-legend-dot')
        dot.style.background = palette[i % palette.length]
        item.appendChild(dot)
        item.appendChild(el('span', null, cat.title + ' ' + filesFmtBytes(bytes)))
        legend.appendChild(item)
      })
      var storageWrap = el('div', 'nn-storage-bar-wrap')
      storageWrap.appendChild(el('h3', 'nn-files-section-title', 'Storage distribution'))
      storageWrap.appendChild(segments)
      storageWrap.appendChild(legend)
      dash.appendChild(storageWrap)

      if (origins.length) {
        var table = doc.createElement('table')
        table.className = 'nn-origins-table'
        // Origin rows are filesystem facts, not knowledge-unit references, so
        // the Ku tree guard's exemption marker applies to the whole table.
        table.setAttribute('data-ku-exempt', '1')
        var thead = doc.createElement('thead')
        var hr = doc.createElement('tr')
        ;['Origin', 'State', 'Files'].forEach(function (h) {
          hr.appendChild(el('th', null, h))
        })
        thead.appendChild(hr)
        table.appendChild(thead)
        var tbody = doc.createElement('tbody')
        origins.forEach(function (o) {
          var tr = doc.createElement('tr')
          var tdOrigin = doc.createElement('td')
          tdOrigin.appendChild(el('code', null, String(o.alias || o.id)))
          if (o.origin) tdOrigin.appendChild(el('span', null, ' ' + String(o.origin)))
          tr.appendChild(tdOrigin)
          var tdState = doc.createElement('td')
          tdState.appendChild(el('span', 'nn-origin-state-dot ' + (o.state || 'adhoc')))
          tdState.appendChild(el('span', null, ' ' + String(o.state || 'adhoc')))
          tr.appendChild(tdState)
          tr.appendChild(el('td', null, String((o.files || []).length)))
          tbody.appendChild(tr)
        })
        table.appendChild(tbody)
        var originsWrap = el('div', 'nn-files-origins')
        originsWrap.appendChild(el('h3', 'nn-files-section-title', 'Origins'))
        originsWrap.appendChild(table)
        dash.appendChild(originsWrap)
      }

      var alerts = el('div', 'nn-files-alerts')
      function alert(count, one, many) {
        if (!count) return
        var card = el('div', 'nn-integrity-alert')
        card.appendChild(el('strong', null, String(count)))
        card.appendChild(el('span', null, ' ' + (count === 1 ? one : many)))
        alerts.appendChild(card)
      }
      alert(
        stats.uncitedSourceCount,
        'source file is never cited by a knowledge unit or a change',
        'source files are never cited by a knowledge unit or a change',
      )
      alert(stats.sidecarMissingCount, 'file has no sidecar', 'files have no sidecar')
      alert(
        stats.sidecarInvalidCount,
        'sidecar has an invalid frontmatter',
        'sidecars have an invalid frontmatter',
      )
      alert(
        stats.sidecarMismatchCount,
        'sidecar digest no longer matches its file',
        'sidecar digests no longer match their file',
      )
      if (alerts.childNodes.length) {
        var alertsWrap = el('div', 'nn-files-section')
        alertsWrap.appendChild(el('h3', 'nn-files-section-title', 'Integrity signals'))
        alertsWrap.appendChild(alerts)
        dash.appendChild(alertsWrap)
      }

      detail.appendChild(dash)
    }

    /* ---- per-file detail -------------------------------------------------- */

    function renderFileDetail(entry) {
      if (!detail) return
      detail.innerHTML = ''
      var card = el('div', 'nn-file-detail-card')

      var crumb = el('div', 'nn-file-detail-breadcrumb')
      var back = doc.createElement('a')
      back.setAttribute('href', '#files')
      back.textContent = 'Workspace overview'
      back.addEventListener('click', function (ev) {
        ev.preventDefault()
        selectFile('')
      })
      crumb.appendChild(back)
      crumb.appendChild(el('span', null, ' / ' + entry.path))
      card.appendChild(crumb)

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
        copyTextToClipboard(doc, text).then(function (ok) {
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

      var line = lineage[entry.path]
      if (line) {
        var tiers = el('div', 'nn-lineage-tier')
        tiers.appendChild(el('h3', 'nn-lineage-tier-title', 'Reverse lineage'))
        var chain = el('div', 'nn-lineage-units')
        ;(line.unitIds || []).forEach(function (uid) {
          chain.appendChild(kuBadge(uid))
        })
        tiers.appendChild(chain)
        if ((line.changesetIds || []).length) {
          tiers.appendChild(el('p', 'nn-lineage-sub', 'Changes: ' + line.changesetIds.join(', ')))
        }
        if ((line.sourcePaths || []).length) {
          tiers.appendChild(
            el('p', 'nn-lineage-sub', 'Original files: ' + line.sourcePaths.join(', ')),
          )
        }
        card.appendChild(tiers)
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
      if (!dialog) return
      var title = doc.getElementById('nn-file-preview-title')
      var badge = doc.getElementById('nn-file-preview-badge')
      var size = doc.getElementById('nn-file-preview-size')
      var body = doc.getElementById('nn-file-preview-body')
      if (title) title.textContent = filesBaseName(entry.path)
      if (badge) badge.textContent = FILES_CATEGORY_LABEL[entry.category] || entry.category
      if (size) size.textContent = filesFmtBytes(entry.size)
      if (!body) return
      body.innerHTML = ''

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

      var copyBtn = doc.getElementById('nn-file-preview-copy')
      if (copyBtn) {
        copyBtn.onclick = function () {
          if (typeof entry.snippet === 'string') {
            copyTextToClipboard(doc, entry.snippet)
          }
        }
      }
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', 'open')
    }

    function closePreview() {
      if (!dialog) return
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }

    if (dialog && !dialog.getAttribute('data-nn-bound')) {
      dialog.setAttribute('data-nn-bound', '1')
      var closeBtn = doc.getElementById('nn-file-preview-close')
      var dismissBtn = doc.getElementById('nn-file-preview-dismiss')
      if (closeBtn) closeBtn.addEventListener('click', closePreview)
      if (dismissBtn) dismissBtn.addEventListener('click', closePreview)
      dialog.addEventListener('click', function (ev) {
        if (ev.target === dialog) closePreview()
      })
    }

    /* ---- state ------------------------------------------------------------ */

    function setMode(mode) {
      state.mode = mode === 'pipeline' ? 'pipeline' : 'explorer'
      if (explorerBtn) explorerBtn.classList.toggle('active', state.mode === 'explorer')
      if (pipelineBtn) pipelineBtn.classList.toggle('active', state.mode === 'pipeline')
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

    if (explorerBtn)
      explorerBtn.addEventListener('click', function () {
        setMode('explorer')
      })
    if (pipelineBtn)
      pipelineBtn.addEventListener('click', function () {
        setMode('pipeline')
      })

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

