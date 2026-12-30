  // A change `sources` value is a path plus an optional `#anchor`. Nothing resolves it
  // here, so the entry is marked `unchecked` and the dialog claims no status for it.
  function openSourceCitation(doc, source) {
    renderCitationDialog(doc, 'sources', [UI.citationOfEvidence(source, 'sources')])
  }

  // Renders the pending changes as change sheets — one ElementCard per draft,
  // collapsed except the newest — and refreshes the modal's counts.
  // The reviewer identifier belongs where Save already is. Save composes a changeset, and
  // a changeset without a real author is refused at the end of the click; the field that
  // refusal asks for used to live only in the header and the Review dialog, so the menu
  // could reject work with nowhere to sign it. The menu now carries the field, and the
  // items that need it say so before they are pressed.
  function reviewerIdentifierProblem() {
    var name = getReviewerName()
    return !name || name === DEFAULT_REVIEWER_NAME
      ? 'Set your reviewer identifier above: a change must name who proposed it.'
      : ''
  }

  // The identity a person sees top right (#1637): the chosen user's avatar beside a field
  // that offers the domaiNN users and still takes free text. The header chip lives in
  // #nn-feedback-banner, which the shell hides, so this is the visible one. Only a domaiNN
  // that declares users gets it; every other console keeps the field inside the menu.
  function buildNavbarIdentity(doc) {
    if (!doc || !consoleUsers.length) return null
    var box = doc.createElement('label')
    box.className = 'nn-navbar-identity'
    box.setAttribute('data-nn', 'navbar-identity')
    box.setAttribute('title', 'Who is reviewing: pick a user of this domaiNN or type a name')
    var input = offerUsers(doc.createElement('input'))
    input.type = 'text'
    input.className = 'nn-navbar-identity-input'
    input.setAttribute('aria-label', 'Your user')
    input.placeholder = 'Who are you?'
    function paint() {
      var name = getReviewerName()
      input.value = name === DEFAULT_REVIEWER_NAME ? '' : name
      var old = box.querySelector('.nn-avatar')
      if (old) old.remove()
      var user = input.value ? userNamed(input.value) : null
      if (user) box.insertBefore(renderAvatar(doc, user, 22), input)
    }
    input.addEventListener('change', function () {
      setReviewerName(input.value)
      paint()
      var st = doc.__nnConsoleState
      if (st && typeof st.refreshUi === 'function') st.refreshUi()
    })
    box.appendChild(input)
    paint()
    return box
  }

  // The inline field the menu renders above Save: one place to sign, next to the item
  // that needs the signature. It writes the same stored identifier the header chip and the
  // Review dialog read, so the three never disagree.
  function buildReviewerMenuField(doc) {
    var active = doc || (typeof document !== 'undefined' ? document : null)
    if (!active) return null
    var field = active.createElement('div')
    field.className = 'nn-actions-menu-reviewer'
    field.setAttribute('data-nn', 'reviewer-menu-field')

    var label = active.createElement('label')
    label.className = 'nn-actions-menu-reviewer-label'
    label.setAttribute('for', 'nn-menu-reviewer-name')
    label.textContent = 'Reviewer'
    var input = active.createElement('input')
    input.id = 'nn-menu-reviewer-name'
    input.className = 'nn-actions-menu-reviewer-input'
    input.type = 'text'
    input.setAttribute('data-nn', 'reviewer-menu-input')
    offerUsers(input)
    input.setAttribute('aria-label', 'Reviewer identifier')
    input.placeholder = 'your name'
    var current = getReviewerName()
    input.value = current === DEFAULT_REVIEWER_NAME ? '' : current
    input.addEventListener('change', function () {
      setReviewerName(input.value)
      input.value = getReviewerName() === DEFAULT_REVIEWER_NAME ? '' : getReviewerName()
      // A full repaint re-mounts this field, so the only state to settle here is the one
      // that repaint reads: the stored identifier. The dialog's own field follows it.
      var modalInput = active.querySelector('#nn-feedback-modal [data-nn="identifier"]')
      if (modalInput && input.value) modalInput.value = input.value
      var st = active.__nnConsoleState
      if (st && typeof st.refreshUi === 'function') st.refreshUi()
    })
    field.appendChild(label)
    field.appendChild(input)
    return field
  }

  function updateExportPreview(doc, state) {
    var modal = doc.getElementById('nn-feedback-modal')
    if (!modal) return { ok: false }
    var identifierInput = modal.querySelector('[data-nn="identifier"]')
    var identifier =
      identifierInput && identifierInput.value ? String(identifierInput.value).trim() : ''
    var drafts = state && state.store ? state.store.drafts() : []
    var byId = elementsByIdOf(state)
    var modelId = (state && state.meta && (state.meta.modelId || state.meta.model)) || ''

    var badge = modal.querySelector('[data-nn="draft-badge"]')
    if (badge) {
      badge.textContent = drafts.length + ' unsent'
      badge.style.display = drafts.length ? '' : 'none'
    }
    var reviewTab = modal.querySelector('[data-nn-tab-value="review"]')
    if (reviewTab) reviewTab.textContent = 'Review what you copy · ' + drafts.length
    var instructions = modal.querySelector('[data-nn="instructions"]')
    if (instructions) {
      instructions.textContent =
        'Review ' +
        drafts.length +
        ' pending item(s), then press Copy: the copy carries them all and the agent imports it once.'
    }

    var preview = modal.querySelector('[data-nn="preview"]')
    if (preview)
      renderPendingList(
        doc,
        state,
        function () {
          if (state && typeof state.refreshUi === 'function') state.refreshUi()
          updateExportPreview(doc, state)
        },
        preview,
      )

    // The change document is composed for the read-only details and for the fallback
    // copy; it requires an identifier, so a console without one simply shows no document
    // instead of an error about the other action.
    var hasIdentifier = Boolean(identifier) && identifier !== DEFAULT_REVIEWER_NAME
    var composed = hasIdentifier ? composeExport(state, identifier) : { ok: false, errors: [] }
    var textarea = modal.querySelector('[data-nn="changeset-preview"]')
    if (composed.ok && textarea) textarea.value = composed.changesetText
    else if (textarea) textarea.value = ''

    // Send is gated on the pending set and on a problem the agent would reject — never on
    // the identifier, which only the change document needs.
    var blocking = pendingBlockingProblem(state)
    renderErrors(doc, blocking ? [blocking] : [])
    var summary = pendingSummaryOf(state)
    var sendBtn = modal.querySelector('[data-nn="send"]')
    if (sendBtn) {
      var sendLabel = modal.querySelector('[data-nn="send-label"]')
      if (sendLabel) sendLabel.textContent = summary.label
      else sendBtn.textContent = summary.label
      sendBtn.disabled = summary.total === 0 || Boolean(blocking)
    }
    var inspectBtn = modal.querySelector('[data-nn="inspect-drafts"]')
    if (inspectBtn) {
      var hasElementDrafts = drafts.some(function (d) {
        return !!(d && d.element_id)
      })
      inspectBtn.style.display = hasElementDrafts ? '' : 'none'
    }
    return composed
  }

  var REVIEWER_REQUIRED_MESSAGE = 'Enter your name to send'

  /** Says on the dialog's Reviewer field why Copy did not run, and puts the cursor there. */
  function showReviewerRequired(modal, input) {
    var slot = modal.querySelector('[data-nn="reviewer-slot"]')
    var note = modal.querySelector('[data-nn="reviewer-required"]')
    if (!note && slot) {
      note = modal.ownerDocument.createElement('p')
      note.className = 'nn-edit-error nn-export-reviewer-required'
      note.setAttribute('data-nn', 'reviewer-required')
      note.setAttribute('role', 'alert')
      note.id = 'nn-export-reviewer-required'
      note.textContent = REVIEWER_REQUIRED_MESSAGE
      slot.appendChild(note)
    }
    if (note) note.hidden = false
    if (input) {
      input.setAttribute('aria-invalid', 'true')
      input.setAttribute('aria-describedby', 'nn-export-reviewer-required')
      if (typeof input.focus === 'function') input.focus()
    }
  }

  function clearReviewerRequired(modal, input) {
    var note = modal.querySelector('[data-nn="reviewer-required"]')
    if (note) note.hidden = true
    if (input) {
      input.removeAttribute('aria-invalid')
      input.removeAttribute('aria-describedby')
    }
  }

  function _readIdentifier(modal) {
    var input = modal && modal.querySelector('[data-nn="identifier"]')
    return input && input.value ? String(input.value) : ''
  }

  /** Where the clipboard is unavailable: the changeset, selected in its box, for Ctrl+C. */
  function selectForManualCopy(textarea, text) {
    if (textarea) {
      textarea.value = text
      if (typeof textarea.select === 'function') textarea.select()
    }
    return 'Select the changeset and press Ctrl+C to copy.'
  }

  /** Shows one tab of the hand-off dialog and its panel. */
  function selectExportTab(modal, value) {
    modal.querySelector('[role="tablist"]').select(value)
    modal.querySelectorAll('[data-nn="export-panel"]').forEach(function (panel) {
      panel.hidden = panel.id !== 'nn-export-panel-' + value
    })
  }

  function openExportModal(doc, state, options) {
    var opts = options || {}
    state = state || (doc && doc.__nnConsoleState) || activeState || null
    var modal = doc.getElementById('nn-feedback-modal') || doc.getElementById('nn-export-modal')
    if (!modal) {
      sendPending(doc, state)
      return
    }
    var statusMessage = modal.querySelector('[data-nn="copy-success"]')
    if (statusMessage) statusMessage.hidden = true
    var identifierInput = modal.querySelector('[data-nn="identifier"]')
    clearReviewerRequired(modal, identifierInput)
    var agentPrompt = modal.querySelector('[data-nn="agent-prompt"]')
    // One message: what brought the person here, then the one thing to do about it.
    var handoffContext = modal.querySelector('[data-nn="handoff-context"]')
    if (handoffContext) handoffContext.textContent = opts.handoffLead ? opts.handoffLead + ' ' : ''

    // One held exported_at per modal opening, so download and copy emit
    // byte-identical JSON.
    if (state) state.exportedAt = new Date().toISOString().replace(/\.\d+Z$/, 'Z')

    if (identifierInput) {
      var storedName = getReviewerName()
      identifierInput.value = storedName === DEFAULT_REVIEWER_NAME ? '' : storedName
    }
    if (agentPrompt) {
      // The preview is the prompt the export writes, byte for byte: one composer, so the modal
      // and the file cannot disagree about what the agent is told.
      agentPrompt.textContent = composeAgentPrompt(state)
    }

    updateExportPreview(doc, state)

    selectExportTab(modal, opts.handoffLead || opts.startTab === 'send' ? 'send' : 'review')
    modal.querySelectorAll('[data-nn-export-option]').forEach(function (button) {
      if (button.getAttribute('data-nn-bound')) return
      button.setAttribute('data-nn-bound', '1')
      button.addEventListener('click', function () {
        var option = button.getAttribute('data-nn-export-option')
        if (option === 'copy-changeset')
          copyPendingChangeset(doc, state, { identifier: getReviewerName() })
        else if (option === 'download-changeset')
          downloadPendingChangeset(doc, state, { identifier: getReviewerName() })
        else if (option === 'save-to-changes') saveChangesToDomain(doc, state)
        else if (option === 'copy-agent-prompt') copyAgentPrompt(doc, state)
      })
    })

    modal.present()

    if (identifierInput && !identifierInput.getAttribute('data-nn-bound')) {
      identifierInput.setAttribute('data-nn-bound', '1')
      identifierInput.addEventListener('input', function () {
        clearReviewerRequired(modal, identifierInput)
        updateExportPreview(doc, state)
      })
    }

    var sendBtn = modal.querySelector('[data-nn="send"]')
    if (sendBtn && !sendBtn.getAttribute('data-nn-bound')) {
      sendBtn.setAttribute('data-nn-bound', '1')
      sendBtn.addEventListener('click', function () {
        var identifier =
          identifierInput && identifierInput.value ? String(identifierInput.value).trim() : ''
        // A change must name who proposed it, so the copy waits for a name: the one typed here,
        // else the one already known (the header user). With neither, the dialog stays open and
        // says why on the field, instead of closing on a copy the agent would refuse.
        var named = identifier && identifier.toLowerCase() !== DEFAULT_REVIEWER_NAME
        if (!named && getReviewerName() === DEFAULT_REVIEWER_NAME) {
          // The name field lives on the Copy tab: show it, or the press looks ignored.
          selectExportTab(modal, 'send')
          showReviewerRequired(modal, identifierInput)
          return
        }
        if (named) setReviewerName(identifier)
        modal.dismiss()
        // The dialog closes with the press, so the result is said where the person still is:
        // the console's own toast.
        Promise.resolve(
          copyPendingChangeset(doc, state, {
            identifier: identifier || getReviewerName(),
          }),
        ).then(function (res) {
          if (res && res.ok) {
            saveSnapshot(doc, state)
          }
        })
      })
    }
    // Nothing is copied by opening the dialog: its Copy button is the one way to copy, so a
    // "copied" message never appears before a copy, and the clipboard is never overwritten
    // by a dialog the person only opened to read.

    // Discard Changes: the store already supports a bulk clear; the confirmation is
    // the only new bit, because the drafts are gone for good.
    var discardAllBtn = modal.querySelector('[data-nn="discard-all"]')
    if (discardAllBtn && !discardAllBtn.getAttribute('data-nn-bound')) {
      discardAllBtn.setAttribute('data-nn-bound', '1')
      discardAllBtn.addEventListener('click', function () {
        var pending = state && state.store ? state.store.drafts() : []
        if (!pending.length) return
        var win = doc.defaultView || (typeof window !== 'undefined' ? window : null)
        if (win && typeof win.confirm === 'function') {
          var ok = win.confirm(
            'Discard ' + pending.length + ' unsent change(s)? This cannot be undone.',
          )
          if (!ok) return
        }
        var ids = pending
          .map(function (d) {
            return d && d.id
          })
          .filter(Boolean)
        if (state && state.store && typeof state.store.clearDrafts === 'function') {
          state.store.clearDrafts(ids)
        }
        if (state && typeof state.refreshUi === 'function') state.refreshUi()
        updateExportPreview(doc, state)
      })
    }

    // The dialog's Send closes first, so the saved document never bakes in an open
    // dialog; the header's Send writes without opening anything.
  }

