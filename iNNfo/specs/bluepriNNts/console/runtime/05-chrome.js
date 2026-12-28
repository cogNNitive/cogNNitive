  // Escape untrusted text before it is concatenated into an innerHTML string.
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  }

  // Transient message for feedback and notifications.
  // Replaces any previous toast instead of stacking them.
  function showToast(doc, message, tone, action) {
    if (!doc || !doc.body || typeof doc.createElement !== 'function') return null
    var old = doc.querySelector('[data-nn="toast"]')
    if (old && old.parentNode) old.parentNode.removeChild(old)
    var toast = doc.createElement('div')
    toast.setAttribute('data-nn', 'toast')
    toast.setAttribute('role', tone === 'error' ? 'alert' : 'status')
    toast.className = 'nn-toast'
    var bg = tone === 'error' ? '#7f1d1d' : '#171717'
    toast.style.cssText =
      'position:fixed;right:16px;bottom:16px;z-index:10000;max-width:380px;padding:10px 16px;' +
      'border-radius:6px;background:' +
      bg +
      ';color:#ffffff;font-size:13px;font-weight:500;' +
      'box-shadow:0 10px 30px rgba(0,0,0,.25);display:flex;align-items:center;gap:8px;' +
      'font-family:var(--nn-font, sans-serif);line-height:1.4;'
    var msgSpan = doc.createElement('span')
    msgSpan.textContent = String(message)
    toast.appendChild(msgSpan)
    if (action && typeof action.onClick === 'function') {
      var btn = doc.createElement('button')
      btn.type = 'button'
      btn.className = 'nn-toast-action'
      btn.textContent = String(action.label || 'Undo')
      btn.addEventListener('click', function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation()
        if (toast.parentNode) toast.parentNode.removeChild(toast)
        action.onClick()
      })
      toast.appendChild(btn)
    }
    doc.body.appendChild(toast)
    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast)
    }, 4500)
    return toast
  }

  function notifyStoreError(doc, err) {
    showToast(
      doc,
      'Your change could not be saved (browser storage is full or blocked). It stays in this tab only: export your changes now.' +
        (err && err.name ? ' [' + err.name + ']' : ''),
    )
  }

  function el(tag, cls, text) {
    var node = typeof document !== 'undefined' ? document.createElement(tag) : null
    if (!node) return null
    if (cls) node.className = cls
    if (text != null) node.textContent = String(text)
    return node
  }

  // Only http(s) and relative source URLs become links; any other scheme
  // (javascript:, data:, ...) is rejected. Returns '' when unsafe. Delegates to
  // UI.safeHref when available.
  function safeSourceHref(url) {
    if (UI && typeof UI.safeHref === 'function') {
      return UI.safeHref(url)
    }
    var raw = String(url == null ? '' : url).trim()
    if (!raw) return ''
    var hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw)
    var safe = hasScheme ? /^https?:/i.test(raw) : !/^[\s\\]|^\/\/\s*$/.test(raw)
    return safe ? raw : ''
  }

  // The version a console displays comes from the domain meta `models[]` (D4): the
  // real per-model `knowledge_version`. There is no `meta.modelVersion` fallback — a
  // domain with zero or several models has no single version to show. Staleness is
  // per draft (`base_hash`), never a store-level version.
  function domainModelVersion(meta) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    return models.length === 1 && models[0] ? String(models[0].version || '') : ''
  }

  // The console header (`.nn-navbar`) carries the model identity: the title in
  // `#nn-domain-title` (the single model's title when scoped, else `meta.title`),
  // an optional `.nn-scope-label`, and an extra meta line in `#nn-navbar-extra`
  // (Template, Version, Generated). Every value is rendered as text, so a hostile
  // title stays inert; a field absent from `meta` is omitted, never a placeholder.
  function renderNavbarIdentity(doc, meta) {
    meta = meta || {}
    var models = Array.isArray(meta.models) ? meta.models : []
    var titleEl = doc.getElementById('nn-domain-title')
    if (titleEl) {
      var singleTitle =
        models.length === 1 && models[0] && models[0].title ? String(models[0].title) : ''
      var title = singleTitle || String(meta.title || meta.model || 'iNNfo Console')
      // A whole-domaiNN console titles itself "<model> Domain" (export-console).
      // The header reads better as just "<model>"; the domain record and the
      // changeset title keep the full "<model> Domain" elsewhere.
      var domainModel = meta.model != null ? String(meta.model) : ''
      if (
        !singleTitle &&
        domainModel &&
        title.toLowerCase() === (domainModel + ' domain').toLowerCase()
      ) {
        title = domainModel
      }
      titleEl.textContent = title
    }

    var label = meta.consoleScope && meta.consoleScope.label
    var labelEl = doc.querySelector('.nn-scope-label')
    if (label) {
      if (!labelEl) {
        labelEl = doc.createElement('span')
        labelEl.className = 'nn-scope-label'
        if (titleEl && titleEl.parentNode) {
          titleEl.parentNode.insertBefore(labelEl, titleEl.nextSibling)
        } else if (titleEl) {
          titleEl.appendChild(labelEl)
        }
      }
      labelEl.textContent = String(label)
    } else if (labelEl && labelEl.parentNode) {
      labelEl.parentNode.removeChild(labelEl)
    }

    var origin = originOfDocument(doc)
    renderCopyWarning(doc, origin)
    var host = doc.getElementById('nn-navbar-extra')
    if (host) {
      var first = models[0] || null
      var parts = []
      var template = (first && first.blueprint) || meta.template
      var version = first && first.version
      if (template) parts.push('Template ' + String(template))
      if (version) parts.push('Version ' + String(version))
      if (meta.generated) {
        var stamp = String(meta.generated)
          .replace('T', ' ')
          .replace(/\..*/, '')
          .replace(/Z$/, '')
          .trim()
        parts.push('Generated ' + stamp + ' UTC')
      }
      host.textContent = ''
      if (origin) {
        var badge = doc.createElement('span')
        badge.className = 'nn-copy-badge'
        badge.setAttribute('title', 'Exported from ' + origin.root)
        badge.textContent = copyBadgeText(origin)
        host.appendChild(badge)
      }
      if (parts.length || origin) {
        var infoBtn = doc.createElement('button')
        // The same button as Save Snapshot and Copy AI Prompt, icon only, so the
        // header reads as one family instead of a stray glyph beside the title.
        infoBtn.className = 'nn-navbar-action-btn nn-navbar-info-btn'
        infoBtn.type = 'button'
        infoBtn.setAttribute('aria-label', 'Domain info')
        infoBtn.setAttribute('title', 'About this domain: template, version and export copy')
        infoBtn.innerHTML = '<span class="nn-btn-icon">' + UI.icon('info', 15) + '</span>'

        var popover = doc.createElement('div')
        popover.className = 'nn-navbar-info-popover'
        popover.style.display = 'none'

        var popoverLines = []
        if (template)
          popoverLines.push('<div><strong>Template:</strong> ' + String(template) + '</div>')
        if (version)
          popoverLines.push('<div><strong>Version:</strong> ' + String(version) + '</div>')
        if (meta.generated) {
          var stamp = String(meta.generated)
            .replace('T', ' ')
            .replace(/\..*/, '')
            .replace(/Z$/, '')
            .trim()
          popoverLines.push('<div><strong>Generated:</strong> ' + stamp + ' UTC</div>')
        }
        if (origin) {
          popoverLines.push('<div><strong>Copy root:</strong> ' + escapeHtml(origin.root) + '</div>')
          if (origin.worktree)
            popoverLines.push('<div><strong>Worktree:</strong> ' + escapeHtml(origin.worktree) + '</div>')
          if (origin.branch)
            popoverLines.push('<div><strong>Branch:</strong> ' + escapeHtml(origin.branch) + '</div>')
          if (origin.head)
            popoverLines.push('<div><strong>HEAD:</strong> ' + escapeHtml(origin.head) + '</div>')
          if (typeof origin.dirty === 'number')
            popoverLines.push(
              '<div><strong>Uncommitted:</strong> ' + escapeHtml(origin.dirty) + '</div>',
            )
        }
        popover.innerHTML = popoverLines.join('')

        infoBtn.addEventListener('click', function (ev) {
          ev.stopPropagation()
          popover.style.display = popover.style.display === 'none' ? 'block' : 'none'
        })

        doc.addEventListener('click', function (ev) {
          if (!popover.contains(ev.target) && ev.target !== infoBtn) {
            popover.style.display = 'none'
          }
        })

        var brand = doc.querySelector('.nn-brand')
        if (brand && !brand.querySelector('.nn-navbar-info-btn')) {
          brand.style.position = 'relative'
          brand.appendChild(infoBtn)
          brand.appendChild(popover)
        }
      }
      if (meta.sourceUrl) {
        var href = safeSourceHref(meta.sourceUrl)
        if (href) {
          var link = doc.createElement('a')
          link.className = 'nn-source-link'
          link.setAttribute('href', href)
          link.setAttribute('target', '_blank')
          link.setAttribute('rel', 'noopener')
          link.textContent = 'source'
          host.appendChild(link)
        } else {
          // Unsafe or absent scheme: shown as plain text, never a link.
          host.appendChild(doc.createTextNode(String(meta.sourceUrl).trim()))
        }
      }
    }
  }

  /**
   * A visible warning when a console opened from a file: URL sits outside the root that
   * exported it: its drafts and saves belong to that copy, not to the folder it is open from.
   */
  function renderCopyWarning(doc, origin) {
    var old = doc.querySelector('.nn-copy-warning')
    if (old && old.parentNode) old.parentNode.removeChild(old)
    var win = doc.defaultView
    if (!origin || !win || !openedElsewhere(origin, win.location) || !doc.body) return
    var bar = doc.createElement('div')
    bar.className = 'nn-copy-warning'
    bar.setAttribute('role', 'alert')
    bar.textContent =
      'This console was generated in ' +
      origin.root +
      ' but is open from another folder. Its drafts belong to the copy in ' +
      origin.root +
      '; regenerate the console in this folder to work on this copy.'
    doc.body.insertBefore(bar, doc.body.firstChild)
  }

  // Inline reviewer identity field for the header: a labelled text input whose
  // editability is self-evident (no pencil emoji). Persists to localStorage.
  function buildReviewerChip(doc) {
    var chip = doc.createElement('label')
    chip.className = 'nn-reviewer-chip'
    var label = doc.createElement('span')
    label.className = 'nn-reviewer-label'
    label.textContent = 'Reviewer'
    var input = doc.createElement('input')
    input.className = 'nn-reviewer-name'
    input.type = 'text'
    offerUsers(input)
    input.setAttribute('aria-label', 'Reviewer name')
    var current = getReviewerName()
    // Nudge: the default is a SHARED pseudonym, so several reviewers would collapse
    // into one author. Flag it until it is set.
    if (current === DEFAULT_REVIEWER_NAME) {
      chip.setAttribute('data-default', 'true')
      chip.setAttribute('title', 'Set your identifier so your proposals are attributed to you')
    }
    input.value = current === DEFAULT_REVIEWER_NAME ? '' : current
    input.placeholder = DEFAULT_REVIEWER_NAME
    var avatarSlot = doc.createElement('span')
    avatarSlot.className = 'nn-reviewer-avatar'
    function syncAvatar() {
      avatarSlot.innerHTML = ''
      var chosen = userNamed(getReviewerName())
      if (chosen) avatarSlot.appendChild(renderAvatar(doc, chosen, 18))
    }
    input.addEventListener('change', function () {
      setReviewerName(input.value)
      input.value = getReviewerName() === DEFAULT_REVIEWER_NAME ? '' : getReviewerName()
      syncAvatar()
      var st = doc.__nnConsoleState || activeState
      if (st && typeof st.refreshUi === 'function') st.refreshUi()
    })
    chip.appendChild(label)
    chip.appendChild(input)
    chip.appendChild(avatarSlot)
    syncAvatar()
    return chip
  }

  // A draft lives only in this console until it is sent: the count in the button label
  // was a quiet number, and the toast is transient by design. While the store is
  // non-empty the Send button is the durable signal (red + pulse, the pulse is
  // decoration) and `beforeunload` asks before the tab takes those drafts with it.
  // Both read the store count, never a per-model flag, so every view that proposes
  // through `ctx.store` gets the same treatment.
  var UNSENT_GUARD_KEY = '__nnUnsentUnloadGuard'

  function applyUnsentSignal(doc, count) {
    var btn =
      doc && doc.querySelector
        ? doc.querySelector('#nn-navbar-actions [data-nn="export-menu"]')
        : null
    if (!btn) return
    if (count > 0) {
      btn.setAttribute('data-nn-unsent', 'true')
      btn.setAttribute(
        'title',
        count === 1
          ? '1 change or action lives only in this console until you send it. Open to send, copy or review it.'
          : count +
              ' changes and actions live only in this console until you send them. Open to send, copy or review them.',
      )
    } else {
      btn.removeAttribute('data-nn-unsent')
      btn.setAttribute('title', 'Everything you can hand back, in one place')
    }
  }

  // Armed while the store is non-empty and released when it empties, so the warning
  // describes the current state instead of staying latched on a stale count.
  function setUnloadGuard(win, armed) {
    if (!win || typeof win.addEventListener !== 'function') return
    var current = win[UNSENT_GUARD_KEY]
    if (armed && !current) {
      current = function (ev) {
        if (!ev) return ''
        if (typeof ev.preventDefault === 'function') ev.preventDefault()
        // Engines read `returnValue`; a programmatic dispatch in a test reads neither.
        ev.returnValue = ''
        return ''
      }
      win[UNSENT_GUARD_KEY] = current
      win.addEventListener('beforeunload', current)
      return
    }
    if (!armed && current) {
      win.removeEventListener('beforeunload', current)
      win[UNSENT_GUARD_KEY] = null
    }
  }

  function renderBanner(doc, meta, needs, draftCount, onReviewerChange, state) {
    var banner = doc.getElementById('nn-feedback-banner') || doc.getElementById('nn-banner')
    if (!banner) return
    banner.innerHTML = ''
    var title = el('span', 'nn-banner-title', null)
    if (title) {
      title.appendChild(
        UI.Ku(
          'document',
          {
            id: meta.modelId || meta.model || 'model',
            label: String(meta.title || meta.model || 'iNNfo Console'),
          },
          { doc: doc },
        ),
      )
    }
    var version = el('span', 'nn-banner-version', ' ' + domainModelVersion(meta))
    var draftsBadge = el('span', 'nn-banner-drafts', ' unsent: ' + (draftCount || 0))
    draftsBadge.setAttribute('data-nn', 'draft-count')

    banner.appendChild(title)
    banner.appendChild(version)
    banner.appendChild(draftsBadge)

    // No store-level staleness: staleness is per draft (`base_hash`), surfaced by
    // the review tab, never by the banner.

    // Reviewer identity: an inline editable field in the header (no emoji, no
    // separate modal — the input itself signals editability).
    banner.appendChild(buildReviewerChip(doc))

    // No export control of its own: `Send` in the navbar actions is the one action, and
    // the pending list behind it is the review dialog's read-only list.
    applyUnsentSignal(doc, draftCount)
  }

  var FILTER_BAR_COLLAPSE_KEY = 'nn.console.filterBarCollapsed'

  function readFilterBarCollapsed(doc) {
    try {
      var ls = (doc && doc.defaultView && doc.defaultView.localStorage) || safeLocalStorage()
      return !!(ls && ls.getItem(FILTER_BAR_COLLAPSE_KEY) === '1')
    } catch {
      return false
    }
  }

  function writeFilterBarCollapsed(doc, collapsed) {
    try {
      var ls = (doc && doc.defaultView && doc.defaultView.localStorage) || safeLocalStorage()
      if (ls) ls.setItem(FILTER_BAR_COLLAPSE_KEY, collapsed ? '1' : '0')
    } catch {
      // ignore storage quota / privacy restrictions
    }
  }

