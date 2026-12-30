  // Citation detail dialog (Console Citation Icons / Tanda C). Reuses the
  // nn-ref-dialog markup/classes so no second stylesheet is needed. Unlike
  // renderRefDialog, it creates #nn-citation-dialog and appends it to
  // <body> when the shell does not already declare it, so old shells (built
  // before this change) still work once the runtime is updated.
  // The summary carries no source content, so the dialog shows where a citation points
  // (path, anchor) and a copy-prompt that sends the agent to read it. `subject` names the
  // element the citation belongs to; an entry's own `changeId` names the change.
  function citationPrompt(entry, subject) {
    var anchor = entry.anchor ? ' at anchor "' + entry.anchor + '"' : ''
    var owner = entry.changeId
      ? 'cited by change ' + entry.changeId
      : subject
        ? 'cited by "' + subject + '"'
        : 'cited in this domaiNN'
    return (
      'Read the source this console cites (' + owner + '): "' + entry.path + '"' + anchor + '. ' +
      'Use the nn-mcp resolve_sources tool for that path and anchor, then tell me what that unit says.'
    )
  }

  function renderCitationDialog(doc, fieldName, entries, subject) {
    if (!doc || !Array.isArray(entries)) return
    var dialog = doc.getElementById('nn-citation-dialog')
    if (!dialog) {
      dialog = doc.createElement('dialog')
      dialog.id = 'nn-citation-dialog'
      dialog.setAttribute('aria-label', 'Citation details')
      var host = doc.body
      if (host) host.appendChild(dialog)
    }
    if (typeof dialog.showModal !== 'function') return
    dialog.innerHTML = ''

    var head = el('div', 'nn-ref-head')
    var h = el('h2', null, 'Citations: ' + String(fieldName || ''))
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
    entries.forEach(function (entry) {
      if (!entry || !body) return
      var variantKey = entry.error
        ? 'error'
        : Object.prototype.hasOwnProperty.call(CITATION_ORIGIN_LABELS, entry.origin)
          ? entry.origin
          : 'document'
      var labelText = CITATION_ORIGIN_LABELS[variantKey] || variantKey
      var tagText = labelText + (entry.author ? ' · ' + entry.author : '')
      var tag =
        UI && typeof UI.Ku === 'function'
          ? UI.Ku(
              'source',
              { path: entry.path || entry.href || 'citation', label: tagText },
              { doc: doc },
            )
          : el('span', 'nn-ref-tag', tagText)
      var card = el('article', 'nn-cite-card')
      if (card) card.setAttribute('data-origin', variantKey)
      var head = el('div', 'nn-cite-head')
      if (head && tag) head.appendChild(tag)
      var prov = el('span', 'nn-cite-prov', labelText)
      if (
        prov &&
        typeof nnIcons !== 'undefined' &&
        nnIcons &&
        typeof nnIcons.getSvg === 'function'
      ) {
        prov.insertAdjacentHTML('afterbegin', nnIcons.getSvg('cite-' + variantKey, { size: 13 }))
      }
      if (head && prov) head.appendChild(prov)
      // An `unchecked` entry (a change source nothing has resolved) claims no status.
      var status = entry.unchecked
        ? null
        : el(
            'span',
            'nn-cite-status' + (entry.error ? ' is-bad' : ''),
            entry.error ? 'unresolved' : 'resolved',
          )
      if (head && status) head.appendChild(status)
      if (card && head) card.appendChild(head)
      // The card goes into the list first; its children are appended below.
      if (card) body.appendChild(card)

      var dl = el('dl', 'nn-ref-fields nn-cite-meta')
      function addField(label, value) {
        if (!dl) return
        if (value === null || value === undefined || value === '') return
        var dt = el('dt', null, label)
        var dd = el('dd', null, String(value))
        if (dt) dl.appendChild(dt)
        if (dd) dl.appendChild(dd)
      }
      addField('Anchor', entry.anchor)
      addField('Version', entry.version)
      addField('SHA-256', entry.sha256)
      addField('Error', entry.error)
      addField('Path', entry.path)
      if (dl && dl.children.length && card) card.appendChild(dl)

      if (entry.href && !entry.error && card) {
        var openHref =
          UI && typeof UI.safeHref === 'function'
            ? UI.safeHref(entry.href)
            : safeSourceHref(entry.href)
        var openLink = openHref ? el('a', 'nn-cite-open', 'Open original') : null
        if (openLink) {
          openLink.setAttribute('href', openHref)
          openLink.setAttribute('target', '_blank')
          openLink.setAttribute('rel', 'noopener noreferrer')
          card.appendChild(openLink)
        }
      }

      // `decision` and `unknown` are not files: nothing to read.
      if (entry.path && entry.path !== 'decision' && entry.path !== 'unknown' && card) {
        var copy = el('button', 'nn-cite-copy', 'Copy prompt')
        if (copy) {
          copy.setAttribute('type', 'button')
          copy.setAttribute('title', 'Copy a prompt that asks the agent to read this source')
          copy.addEventListener('click', function () {
            copyTextToClipboard(doc, citationPrompt(entry, subject)).then(function () {
              copy.textContent = 'Copied'
            })
          })
          card.appendChild(copy)
        }
      }
    })

    dialog.appendChild(head)
    dialog.appendChild(body)
    dialog.showModal()
  }

  function ensureFeedbackUi(doc, state) {
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return null
    var config = parseConfig(slotText(active, 'nn-config'))
    if (!hasNeed(config, 'feedback-export')) return null

    var existing = active.querySelector('[data-nn-feedback-root]')
    if (existing) return existing

    var root = active.createElement('div')
    root.setAttribute('data-nn-feedback-root', '')

    // The modal shell and its list are styled by nn-ui.css (the stylesheet of
    // record) and by the shared dialog classes in the kit: no per-render <style>
    // and no second visual language to keep in sync.

    // Modal: shared dialog chrome (head/body/actions) + one change sheet per
    // unsent draft inside it. The root keeps its OWN class, never .nn-edit-modal:
    // that class identifies the element edit dialog, and the export dialog is in
    // the DOM from boot, so sharing it would hijack every global
    // querySelector('.nn-edit-modal').
    var modal = active.createElement('dialog')
    modal.id = 'nn-feedback-modal'
    modal.className = 'nn-export-modal'
    modal.setAttribute('aria-label', 'Changes')
    modal.innerHTML =
      '<header class="nn-export-head">' +
      '<h2>Copy changes</h2>' +
      '<span class="nn-export-count" data-nn="draft-badge"></span>' +
      '<button class="nn-export-close" data-nn="close" type="button" aria-label="Close">\u00d7</button>' +
      '</header>' +
      '<div class="nn-export-tabs" role="tablist" aria-label="Copy and review">' +
      '<button class="nn-export-tab" id="nn-export-tab-send" type="button" role="tab" data-nn="export-tab" data-nn-tab-value="send" aria-controls="nn-export-panel-send">Copy</button>' +
      '<button class="nn-export-tab" id="nn-export-tab-review" type="button" role="tab" data-nn="export-tab" data-nn-tab-value="review" aria-controls="nn-export-panel-review">Review what you copy</button>' +
      '</div>' +
      '<div class="nn-export-body">' +
      '<section class="nn-export-panel" id="nn-export-panel-send" role="tabpanel" aria-labelledby="nn-export-tab-send" data-nn="export-panel">' +
      '<p class="nn-export-flow" data-nn="export-flow"><span data-nn="handoff-context"></span>' + UI.COPY.exportFlow + '</p>' +
      '<div class="nn-export-reviewer" data-nn="reviewer-slot"></div>' +
      '<p class="nn-export-flow nn-export-copy-success" data-nn="copy-success" role="status" hidden></p>' +
      '<details class="nn-export-more-options">' +
      '<summary>Other ways to hand off</summary>' +
      '<div class="nn-export-more-actions">' +
      '<button class="nn-export-btn" type="button" data-nn-export-option="copy-changeset">Copy changeset</button>' +
      '<button class="nn-export-btn" type="button" data-nn-export-option="download-changeset">Download changeset .md</button>' +
      '<button class="nn-export-btn" type="button" data-nn-export-option="save-to-changes">Save Changes</button>' +
      '<button class="nn-export-btn" type="button" data-nn-export-option="copy-agent-prompt">Copy prompt</button>' +
      '</div>' +
      '</details>' +
      '</section>' +
      '<section class="nn-export-panel" id="nn-export-panel-review" role="tabpanel" aria-labelledby="nn-export-tab-review" data-nn="export-panel">' +
      '<div class="nn-change-sheets" data-nn="preview"></div>' +
      '<div data-nn="errors" style="display: none;"></div>' +
      '<details class="nn-modal-details">' +
      '<summary>View the generated change &amp; prompt</summary>' +
      '<h4>Change document (_changes_NN.md)</h4>' +
      '<textarea data-nn="changeset-preview" readonly></textarea>' +
      '<h4>Instructions</h4>' +
      '<pre data-nn="instructions"></pre>' +
      '<h4>Agent prompt</h4>' +
      '<pre data-nn="agent-prompt"></pre>' +
      '</details>' +
      '</section>' +
      '</div>' +
      '<footer class="nn-export-actions">' +
      '<button class="nn-export-btn nn-export-inspect-btn" data-nn="inspect-drafts" type="button" style="display: none;">Review changes</button>' +
      '<button class="nn-export-btn nn-export-discard" data-nn="discard-all" type="button">Discard Changes</button>' +
      '<span class="nn-export-spacer"></span>' +
      '<span data-nn="copy-status" role="status" aria-live="polite"></span>' +
      '<button class="nn-export-btn nn-export-primary" data-nn="send" type="button" title="Copy the pending changes and save this console file to attach to your AI agent">' +
      '<span data-nn="send-label">Copy changes</span>' +
      '</button>' +
      '</footer>'

    var reviewerSlot = modal.querySelector('[data-nn="reviewer-slot"]')
    var reviewerChip = buildReviewerChip(active)
    var reviewerInput = reviewerChip && reviewerChip.querySelector('input')
    if (reviewerSlot && reviewerChip && reviewerInput) {
      reviewerInput.id = 'nn-export-identifier'
      reviewerInput.setAttribute('data-nn', 'identifier')
      reviewerSlot.appendChild(reviewerChip)
    }

    var inspectDraftsBtn = modal.querySelector('[data-nn="inspect-drafts"]')
    if (inspectDraftsBtn) {
      inspectDraftsBtn.addEventListener('click', function () {
        if (typeof modal.close === 'function') {
          try {
            modal.close()
          } catch {
            modal.removeAttribute('open')
          }
        } else {
          modal.removeAttribute('open')
        }
        var currentState = active.__nnConsoleState || state
        if (currentState && currentState.tabs && typeof currentState.tabs.select === 'function') {
          currentState.tabs.select('navigator', true)
        }
        var sBox = active.getElementById('nn-search')
        if (sBox) sBox.value = 'is:draft'
        if (currentState && typeof currentState.applyFilterQuery === 'function') {
          currentState.applyFilterQuery('is:draft')
        } else if (active.location) {
          active.location.hash = '#navigator&q=is%3Adraft'
        }
      })
    }

    offerUsers(modal.querySelector('[data-nn="identifier"]'))
    root.appendChild(modal)

    // Single-header layout: the feedback controls live inside the top navbar
    // (no second application header). Fall back to the body top for shells
    // that ship no navbar.
    var navbar = active.querySelector ? active.querySelector('.nn-navbar') : null
    if (navbar) {
      navbar.appendChild(root)
    } else if (active.body) {
      active.body.insertBefore(root, active.body.firstChild)
    }

    return root
  }

