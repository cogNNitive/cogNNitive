  // The unsent changes, listed in the Copy changes dialog: what is about to be copied.
  function renderPendingList(doc, state, onRefresh, host) {
    if (!host) return
    host.innerHTML = ''

    var drafts = state && state.store ? state.store.drafts() : []
    var byId = elementsByIdOf(state)
    var root = el('div', 'nn-review-tab-content')
    if (!root) return

    var head = el(
      'section',
      'nn-review-head flex justify-between items-center mb-6 pb-4 border-b border-base-200',
    )
    if (head) {
      var titleWrap = el('div')
      var count = el(
        'p',
        'nn-review-count text-sm opacity-70 mt-1',
        drafts.length + (drafts.length === 1 ? ' pending change' : ' pending changes'),
      )
      if (count) titleWrap.appendChild(count)
      var staleCount = drafts.filter(function (d) {
        return Review.isTargetChanged(d, byId) && !Review.isAlreadyApplied(d, byId)
      }).length
      if (staleCount > 0) {
        var staleNote = el(
          'p',
          'nn-review-stale text-sm mt-1',
          staleCount +
            (staleCount === 1 ? ' unsent change targets' : ' unsent changes target') +
            ' an element that changed since it was written: review before exporting.',
        )
        if (staleNote) {
          staleNote.setAttribute('data-nn', 'stale-drafts')
          staleNote.style.color = '#b45309'
          titleWrap.appendChild(staleNote)
        }
      }
      head.appendChild(titleWrap)

      root.appendChild(head)
    }

    function goTo(rawElementId) {
      var dialog = host.closest('dialog')
      if (dialog && typeof dialog.close === 'function') dialog.close()
      else if (dialog) dialog.removeAttribute('open')
      var elRec = findElementForTarget(state && state.elements, rawElementId)
      focusElementCard(doc, elRec ? elRec.id : rawElementId)
    }

    function openSource(source) {
      openSourceCitation(doc, source)
    }

    var unsent = el('section', 'nn-changes-unsent mb-8')
    if (unsent) {
      unsent.appendChild(el('h3', 'text-lg font-semibold mb-2', UI.COPY.unsent))
      if (drafts.length > 0) {
        var banner = el('div', 'nn-changes-banner alert alert-info text-sm mb-3', UI.COPY.banner)
        if (banner) {
          banner.setAttribute('data-nn', 'publication-banner')
          unsent.appendChild(banner)
        }
        unsent.appendChild(
          UI.DraftList(
            { drafts: drafts, byId: byId },
            {
              doc: doc,
              titleOf: function (d) {
                return stepRequestLabel(state, d)
              },
              isTargetChanged: Review.isTargetChanged,
              onDelete: function (id) {
                if (state && state.store) state.store.removeDraft(id)
                if (typeof onRefresh === 'function') onRefresh()
              },
              onGoTo: goTo,
              onCitation: openSource,
              userOf: userNamed,
              renderAvatar: renderAvatar,
            },
          ),
        )
      } else {
        var note = el('p', 'nn-changes-banner-note text-sm opacity-70 mb-3', UI.COPY.bannerShort)
        if (note) note.setAttribute('data-nn', 'publication-note')
        unsent.appendChild(note)
        unsent.appendChild(
          el(
            'div',
            'empty-state nn-review-empty text-sm p-4 rounded-lg',
            'No unsent changes. Edit an element to record one.',
          ),
        )
      }
      root.appendChild(unsent)
    }

    host.appendChild(root)
  }

  function focusElementCard(doc, elementId) {
    if (!doc || !elementId) return
    // A scoped console has no explorer to focus a card in.
    if (doc.documentElement && doc.documentElement.hasAttribute('data-nn-scope')) return
    // 1. Open the Navigator on the element: its canonical address is the one link form.
    var tabsNav = doc.getElementById('nn-view-tabs')
    if (tabsNav) {
      var navigatorBtn = tabsNav.querySelector('.nn-view-tab[data-tab="navigator"]')
      var openTab = navigatorBtn || tabsNav.querySelector('.nn-view-tab')
      if (openTab && typeof openTab.click === 'function') openTab.click()
    }
    var state = doc.__nnConsoleState
    var target = findElementForTarget(state && state.elements, elementId)
    var win = doc.defaultView
    if (navigatorBtn && target && !doc.getElementById('el-' + String(target.id)) && win) {
      var address = canonicalElementAddress(
        target,
        consoleMeta && (consoleMeta.modelId || consoleMeta.model),
      )
      if (address) {
        win.location.hash = '#' + address
        if (typeof win.dispatchEvent === 'function' && typeof win.HashChangeEvent === 'function') {
          win.dispatchEvent(new win.HashChangeEvent('hashchange'))
        }
      }
    }
    // 2. Find card by id (cards carry the `el-` prefixed domId, matching `#el-` hrefs)
    var card = doc.getElementById('el-' + String(elementId))
    // The card can sit in a page the progressive render window has not mounted yet:
    // mount that one page first, then focus and scroll it. A card the current view
    // does not carry at all leaves the DOM untouched (stale link, wrong view).
    if (!card) {
      var content = doc.getElementById('nn-content')
      var cardWindow = content && content.__nnCardWindow
      if (
        cardWindow &&
        typeof cardWindow.revealElement === 'function' &&
        cardWindow.revealElement(elementId)
      ) {
        card = doc.getElementById('el-' + String(elementId))
      }
    }
    if (card) {
      if (typeof card.setOpen === 'function' && card.getAttribute('data-open') === 'false') {
        card.setOpen(true)
      }
      if (typeof card.scrollIntoView === 'function') {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      card.classList.add('nn-highlight')
      setTimeout(function () {
        card.classList.remove('nn-highlight')
      }, 2500)
    }
  }

  // Build a name->element lookup used by the reference-popup need so field
  // values that match an element name render as pills (opens a detail dialog).
  function buildRefsByName(elements) {
    var refs = {}
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (e && e.name) refs[e.name] = e
    })
    return refs
  }

  function renderRefDialog(doc, element) {
    if (!doc || !element) return
    var dialog = doc.getElementById('nn-ref-dialog')
    if (!dialog || typeof dialog.showModal !== 'function') return
    dialog.innerHTML = ''
    var head = el('div', 'nn-ref-head')
    var h = el('h2', null, String(element.name || 'Element'))
    var close = el('button', 'nn-ref-close', '×')
    if (close) {
      close.setAttribute('type', 'button')
      close.setAttribute('aria-label', 'Close')
      close.addEventListener('click', function () {
        if (typeof dialog.close === 'function') dialog.close()
      })
    }
    if (head && h) head.appendChild(h)
    if (head && close) head.appendChild(close)
    var body = el('div', 'nn-ref-body')
    var refModel = element.modelId || ''
    var tag =
      UI && typeof UI.Ku === 'function'
        ? UI.Ku(
            'section',
            {
              model: refModel,
              concept: element.concept || 'Element',
              label: String(element.concept || 'Element'),
            },
            { doc: doc },
          )
        : el('span', 'nn-ref-tag', String(element.concept || 'Element'))
    if (body && tag) body.appendChild(tag)
    if (body && element.description) {
      var p = el('p', 'nn-ref-desc', element.description)
      if (p) body.appendChild(p)
    }
    if (body && isObject(element.fields)) {
      var dl = el('dl', 'nn-ref-fields')
      Object.keys(element.fields).forEach(function (k) {
        if (!dl || k === 'sources' || k === 'source') return
        var dt = el('dt', null, null)
        if (UI && typeof UI.Ku === 'function') {
          dt.appendChild(
            UI.Ku(
              'field',
              { family: refModel, model: refModel, concept: element.concept, name: k, label: k },
              { doc: doc },
            ),
          )
        } else {
          dt.textContent = k
        }
        var dd = el('dd', null, null)
        if (UI && typeof UI.Ku === 'function') {
          dd.appendChild(
            UI.Ku(
              'value',
              { model: refModel, element: element.id, field: k, label: String(element.fields[k]) },
              { doc: doc },
            ),
          )
        } else {
          dd.textContent = String(element.fields[k])
        }
        dl.appendChild(dt)
        dl.appendChild(dd)
      })
      if (dl.children.length) body.appendChild(dl)
    }
    dialog.appendChild(head)
    dialog.appendChild(body)
    dialog.showModal()
  }

