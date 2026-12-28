  var CHANGES_VERSION_MISSING =
    'The console payload carries no changes bluepriNNt version; regenerate the console.'

  function formatChangesetValue(val) {
    if (val === undefined || val === null) return '""'
    var str = typeof val === 'object' ? JSON.stringify(val) : String(val)
    if (
      str.indexOf('"') !== -1 ||
      str.indexOf('\n') !== -1 ||
      str.indexOf(':') !== -1 ||
      str.indexOf(' ') !== -1
    ) {
      return JSON.stringify(str)
    }
    return str
  }

  // Builds the `## NN Change` blocks of one draft, addressed the way `apply_change`
  // resolves them: `<file stem>@<element slug>[&field]`. The draft carries
  // `knowledge_id` (the knowledge document's file stem) and `element_slug`;
  // `fallbackModel` only covers drafts that lack them. A `kind: 'new'` draft with
  // filled fields yields the `add_element` block plus ONE `set_fields` block (one
  // `update_field` when a single field is filled; a change carries no inline `fields`).
  function oneLine(v) {
    return String(v).replace(new RegExp('[\\r\\n\\u2028\\u2029]+', 'g'), ' ').trim()
  }

  // A one-line JSON value: JSON.stringify escapes CR/LF, and U+2028/U+2029 (which
  // it leaves raw) are escaped too, so no value can open a second line.
  function jsonLine(value) {
    var sep = [String.fromCharCode(0x2028), String.fromCharCode(0x2029)]
    return JSON.stringify(value).split(sep[0]).join('\\u2028').split(sep[1]).join('\\u2029')
  }

  /**
   * The canonical address a draft names, derived once so the summary table and the
   * normative changeset cannot disagree. The payload's element records are the authority
   * — each carries its own `modelId` and immutable `slug` — so a draft that records an
   * `element_id` but no `element_slug` (what the console UI itself does) still resolves.
   * A draft nothing resolves yields NO element part: the old `elem`/`unit` placeholders
   * looked like addresses an agent could apply, and pointed at nothing. `elementFound`
   * reports whether the slug came from a payload record or only from the draft's own text.
   */
  function draftIdentity(draft, fallbackModel, elements) {
    var d = isObject(draft) ? draft : {}
    var list = Array.isArray(elements) ? elements : []
    var elementId = String(d.element_id || '')
    var at = elementId.indexOf('@')
    var idModel = at > 0 ? elementId.slice(0, at) : ''
    var idSlug = at > 0 ? elementId.slice(at + 1).split('&')[0] : ''
    // A caller may hand over a ready-made canonical address instead of the parts.
    var address = String(d.address || '')
    var addressAt = address.indexOf('@')
    var addressModel = addressAt > 0 ? address.slice(0, addressAt) : ''
    var addressRest = addressAt > 0 ? address.slice(addressAt + 1) : ''
    var addressAmp = addressRest.indexOf('&')
    var addressSlug = addressAmp === -1 ? addressRest : addressRest.slice(0, addressAmp)
    var addressField = addressAmp === -1 ? '' : addressRest.slice(addressAmp + 1)
    var wantedSlug = String(d.element_slug || addressSlug || '')
    var rec = null
    var i
    if (elementId) {
      for (i = 0; i < list.length && !rec; i++) {
        if (list[i] && String(list[i].id || '') === elementId) rec = list[i]
      }
    }
    // A `new` draft creates its element, so it names a slug nothing holds yet: matching the
    // slug against the payload would graft it onto another model's element of the same name
    // (every run numbers its Step Requests q-001, q-002 ...) and mis-address the export.
    if (!rec && wantedSlug && d.kind !== 'new') {
      for (i = 0; i < list.length && !rec; i++) {
        var e = list[i]
        if (!e || String(e.slug || '') !== wantedSlug) continue
        if (idModel && e.modelId && String(e.modelId) !== idModel) continue
        rec = e
      }
    }
    if (!rec && elementId) rec = findElementForTarget(list, elementId)
    var model =
      (rec && rec.modelId) || idModel || addressModel || d.knowledge_id || fallbackModel || 'model'
    var slug = (rec && rec.slug) || wantedSlug || idSlug || ''
    var field = d.field || addressField
    return {
      model: oneLine(model),
      element: slug ? oneLine(slug) : '',
      field: field ? oneLine(field) : '',
      // Whether the payload actually holds the element this draft names. A slug the payload
      // does not carry still reaches the target verbatim (the console must not rewrite what
      // the reviewer typed), so callers get the fact instead of re-scanning `elements`.
      elementFound: !!rec,
    }
  }

  /** The operations that address one element, so their target must name one that exists. */
  function isElementScopedOp(op) {
    return (
      op === 'update_field' ||
      op === 'update_element_text' ||
      op === 'remove_element' ||
      op === 'rename_element' ||
      op === 'update_matrix_cell'
    )
  }

  // Why a draft cannot be exported as an applicable change, or '' when it can. Only the
  // operations that address one element are checked: a model-level comment/verdict has
  // no element by design.
  function draftTargetProblem(identity, op) {
    if (identity.element) return ''
    if (isElementScopedOp(op)) {
      return 'no element slug resolves for this draft, so its target names no element'
    }
    return ''
  }

  // Why an element-scoped draft names an element this console holds no record of, or '' when it
  // does. A changeset addressing a nonexistent element is rejected by `apply_change`, and the
  // reviewer only finds out after copying the export. Only a model the payload lists in
  // `meta.models` is checked: that list is what proves the payload carries the model's full
  // element set, so an absent record is real absence and never a partial payload. A `kind: 'new'`
  // draft creates its element (`add_element`), and a draft that resolves no element at all is
  // already reported by `draftTargetProblem`.
  function draftElementProblem(identity, op, coveredModels) {
    if (!isElementScopedOp(op)) return ''
    if (!identity.element || identity.elementFound) return ''
    var ids = Array.isArray(coveredModels) ? coveredModels : []
    if (ids.indexOf(identity.model) === -1) return ''
    return (
      'element `' +
      identity.element +
      '` is not one of the elements this console holds for `' +
      identity.model +
      '`, so `apply_change` rejects this target'
    )
  }

  /** A model's record in the console meta `models[]`, or null when it lists none by that id. */
  function modelRecordOf(meta, modelId) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    for (var i = 0; i < models.length; i++) {
      if (models[i] && String(models[i].id || '') === String(modelId)) return models[i]
    }
    return null
  }

  /**
   * The ids of the models a payload's `meta.models` lists. Only those models are known to carry
   * their full element set in the payload, which is what lets an absent element record prove
   * absence instead of a partial payload.
   */
  function coveredModelIdsOf(meta) {
    var models = Array.isArray(meta && meta.models) ? meta.models : []
    return models.map(function (m) {
      return String((m && m.id) || '')
    })
  }

  // ---- What is pending, and what one Send carries ----
  //
  // A `run_start` / `run_handoff` is an ACTION (the agent must start or answer a run);
  // everything else is a CHANGE to the model. That split exists only to label the one
  // button — it is never a decision the person has to make, because the file carries both.

  function isPendingAction(draft) {
    return Boolean(draft && (draft.kind === 'run_start' || draft.kind === 'run_handoff'))
  }

  /** What a Step Request draft does, in the words of the step's button. */
  var STEP_REQUEST_WHAT = { start: 'started', fail: 'failed', wait: 'waiting' }

  /**
   * "Confirm invoice facts: done": the step a pending Step Request answers and what it
   * records, or '' for a draft that is not one. The step's name comes from the payload's
   * procedure graphs through the run (or, for a run the person is starting, through the
   * run_start draft that names its procedure); the slug stands in when neither is known.
   */
  function stepRequestLabel(state, draft) {
    var request = UI && typeof UI.stepRequestOfDraft === 'function' ? UI.stepRequestOfDraft(draft) : null
    if (!request || !request.step) return ''
    var graphs = (state && Array.isArray(state.procedureGraphs) && state.procedureGraphs) || []
    var runId = String(draft.knowledge_id || '')
    var entry = null
    graphs.forEach(function (candidate) {
      var runs = (candidate && Array.isArray(candidate.runs) && candidate.runs) || []
      if (
        !entry &&
        runs.some(function (run) {
          return run && String(run.id) === runId
        })
      )
        entry = candidate
    })
    if (!entry) {
      var started = (state && state.store && typeof state.store.drafts === 'function'
        ? state.store.drafts()
        : []
      ).filter(function (d) {
        return d && d.kind === 'run_start' && String(d.run) === runId && d.procedure
      })[0]
      if (started) {
        var wanted = String(started.procedure)
        graphs.forEach(function (candidate) {
          var file = String(candidate && candidate.file)
          if (!entry && file && (file === wanted || wanted.slice(-file.length) === file || file.slice(-wanted.length) === wanted))
            entry = candidate
        })
      }
    }
    var step = entry && entry.graph && entry.graph.steps && entry.graph.steps[request.step]
    var what =
      request.action === 'complete'
        ? request.requested_outcome || 'done'
        : STEP_REQUEST_WHAT[request.action] || String(request.action || 'requested')
    return ((step && step.name) || request.step) + ': ' + what
  }

  /** One line per pending item: the preview of what Send will carry. */
  function pendingItemLabel(draft, elements, fallbackModel, state) {
    var d = isObject(draft) ? draft : {}
    var stepAnswer = stepRequestLabel(state, d)
    if (stepAnswer) return 'answer step ' + oneLine(stepAnswer)
    if (d.kind === 'run_start') return 'start run ' + oneLine(d.procedure || 'a procedure')
    if (d.kind === 'run_handoff') return 'answer run ' + oneLine(d.run || 'a run')
    if (d.kind === 'domain_alert_ack') return 'acknowledge a local diagnostic in ' + oneLine(d.target || 'this domaiNN')
    var identity = draftIdentity(d, fallbackModel, elements)
    var address = identity.model + (identity.element ? '@' + identity.element : '')
    if (d.kind === 'new') {
      return 'add ' + oneLine(d.concept || 'element') + ' ' + oneLine(d.element || '')
    }
    if (d.kind === 'delete') return 'delete ' + address
    if (d.kind === 'verdict') return 'record a verdict on ' + address
    if (d.kind === 'accept_warnings') {
      return 'accept warnings on ' + oneLine(d.target || d.knowledge_id || identity.model)
    }
    if (d.matrix) return 'change a matrix cell in ' + oneLine(d.matrix)
    var field = identity.field && identity.field !== '__name' ? identity.field : ''
    return 'change ' + address + (field ? '&' + field : '')
  }

  /** "Copy 2 changes + 1 action" — the label of the one export action. */
  function pendingSendLabel(changes, actions) {
    if (!changes && !actions) return 'Nothing to copy'
    var parts = []
    if (changes) parts.push(changes + (changes === 1 ? ' change' : ' changes'))
    if (actions) parts.push(actions + (actions === 1 ? ' action' : ' actions'))
    return 'Copy ' + parts.join(' + ')
  }

  /**
   * The whole pending set, summarised once: the counts, the label of the Send button, and
   * one line per item for the preview. Every surface (header, review dialog, run banner)
   * reads this, so the label and the file can never disagree about what is being sent.
   */
  function pendingSummaryOf(state) {
    var drafts =
      state && state.store && typeof state.store.drafts === 'function' ? state.store.drafts() : []
    var elements = state && Array.isArray(state.elements) ? state.elements : []
    var fallbackModel =
      (state && (state.modelId || (state.meta && (state.meta.modelId || state.meta.model)))) || ''
    var items = drafts.map(function (draft) {
      return {
        kind: isPendingAction(draft) ? 'action' : 'change',
        label: pendingItemLabel(draft, elements, fallbackModel, state),
      }
    })
    var actions = items.filter(function (item) {
      return item.kind === 'action'
    }).length
    var changes = items.length - actions
    return {
      changes: changes,
      actions: actions,
      total: items.length,
      items: items,
      label: pendingSendLabel(changes, actions),
    }
  }

  /**
   * Why this pending set cannot be sent as-is, or '' when it can. Sending a file the agent
   * would reject is the failure this guards: the reason is shown instead of the file.
   */
  function pendingBlockingProblem(state) {
    var drafts =
      state && state.store && typeof state.store.drafts === 'function' ? state.store.drafts() : []
    if (!drafts.length) return ''
    return (
      verdictDraftProblem(drafts) ||
      acceptWarningsDraftProblem(drafts) ||
      absentElementProblem(
        drafts,
        state && state.modelId,
        state && state.elements,
        coveredModelIdsOf(state && state.meta),
      ) ||
      ''
    )
  }

  // The one plan a draft becomes: its blocks, the canonical target they share, and the
  // reason it cannot be applied as-is ('' when it can). `draftToChanges` is the block list
  // of this same plan, so a caller that also renders a summary reads the identical target.
  // `coveredModels` (optional) names the models this console covers; the element-existence
  // check reads it, because only a covered model's payload is known to hold every element.
  function draftPlan(draft, index, fallbackModel, author, elements, coveredModels) {
    var d = isObject(draft) ? draft : {}
    // A run request is not a model change: the owner's agent starts the run (import_console).
    if (d.kind === 'run_start' || d.kind === 'run_handoff')
      return { id: '', model: '', blocks: [], target: '', problem: '' }
    var id = oneLine(d.id || 'c-' + String(index + 1).padStart(2, '0'))
    var identity = draftIdentity(d, fallbackModel, elements)
    var model = identity.model
    if (d.kind === 'domain_alert_ack') {
      var ackTarget = oneLine(d.target || d.address || fallbackModel || '')
      var ackNotes = 'Domain diagnostic acknowledgement: ' + encodeURIComponent(String(d.fingerprint || ''))
      var ackBlock = [
        '## NN Change: ' + id,
        'op:: comment',
        'target:: ' + ackTarget,
        'notes:: ' + formatChangesetValue(ackNotes),
        'evidence:: decision',
      ].join('\n')
      return {
        id: id,
        model: ackTarget,
        blocks: [ackBlock],
        items: [{ id: id, op: 'comment', target: ackTarget, notes: ackNotes, evidence: 'decision' }],
        target: ackTarget,
        problem: '',
      }
    }
    // A verdict is not a mutation: it records a human decision on a gate. It carries no
    // evidence (its authority is the changeset frontmatter) and never a base_hash.
    if (d.kind === 'accept_warnings' || d.op === 'accept_warnings') {
      var acceptTarget = oneLine(d.target || d.knowledge_id || model || 'model')
      var acceptCodes = Array.isArray(d.codes)
        ? d.codes.map(oneLine).filter(Boolean)
        : []
      var acceptChangeIds = Array.isArray(d.change_ids)
        ? d.change_ids.map(oneLine).filter(Boolean)
        : []
      var acceptNotes = d.notes != null ? oneLine(d.notes) : d.comment != null ? oneLine(d.comment) : ''
      var acceptEv = d.evidence || d.sources || d.source || 'decision'
      if (Array.isArray(acceptEv)) acceptEv = acceptEv.join(', ')
      var acceptLines = [
        '## NN Change: ' + id,
        'op:: accept_warnings',
        'target:: ' + acceptTarget,
        'codes:: [' + acceptCodes.join(', ') + ']',
      ]
      if (acceptChangeIds.length > 0) {
        acceptLines.push('change_ids:: [' + acceptChangeIds.join(', ') + ']')
      }
      acceptLines.push('author:: ' + oneLine(author || 'reviewer'))
      if (acceptNotes) acceptLines.push('notes:: ' + formatChangesetValue(acceptNotes))
      acceptLines.push('evidence:: ' + oneLine(acceptEv))
      return {
        id: id,
        model: acceptTarget,
        blocks: [acceptLines.join('\n')],
        items: [
          {
            id: id,
            op: 'accept_warnings',
            target: acceptTarget,
            codes: acceptCodes,
            change_ids: acceptChangeIds.length > 0 ? acceptChangeIds : '',
            notes: acceptNotes,
            evidence: oneLine(acceptEv),
            author: oneLine(author || 'reviewer'),
          },
        ],
        target: acceptTarget,
        problem: '',
        elementProblem: '',
      }
    }
    if (d.kind === 'verdict' || d.op === 'review_gate') {
      var gate = oneLine(d.gate || 'script')
      var verdict = oneLine(d.verdict || 'approved')
      var reviewedHash = oneLine(d.reviewed_hash || '')
      var planHash = d.plan_hash ? oneLine(d.plan_hash) : ''
      if (gate === 'budget' && !planHash) planHash = reviewedHash
      // A scene verdict targets `<file stem>@<scene slug>`; a budget verdict targets the
      // episode model itself (there is no element_slug).
      var verdictTarget = oneLine(
        d.target ||
          (identity.element
            ? model + '@' + identity.element
            : d.knowledge_id || fallbackModel || 'model'),
      )
      var verdictLines = [
        '## NN Change: ' + id,
        'op:: review_gate',
        'target:: ' + verdictTarget,
        'gate:: ' + gate,
        'verdict:: ' + verdict,
        'reviewed_hash:: ' + reviewedHash,
      ]
      if (planHash) verdictLines.push('plan_hash:: ' + planHash)
      if (d.notes) verdictLines.push('notes:: ' + oneLine(d.notes))
      return {
        id: id,
        model: model,
        blocks: [verdictLines.join('\n')],
        // The proposal item the seal covers: the same fields the engine reads from the
        // document, empty where the draft left them out.
        items: [
          {
            id: id,
            op: 'review_gate',
            target: verdictTarget,
            gate: gate,
            verdict: verdict,
            reviewed_hash: reviewedHash,
            plan_hash: planHash,
            notes: d.notes ? oneLine(d.notes) : '',
          },
        ],
        target: verdictTarget,
        problem: '',
      }
    }
    // The element part of a target is always the element slug: never the display name
    // or an element id. It is '' when the draft names no element this payload holds, so
    // the target stays visibly incomplete instead of pointing at a placeholder.
    var elementTarget = identity.element
    var elementPart = elementTarget ? '@' + elementTarget : ''
    var matrixName = d.matrix != null && d.matrix !== '' ? oneLine(d.matrix) : ''
    var isMatrix = !!matrixName
    var canUpdate =
      (!!d.field && d.proposed !== undefined) || (isMatrix && d.proposed !== undefined)
    var isRename = !isMatrix && canUpdate && String(d.field).toLowerCase() === 'name'
    var isProse = !isMatrix && canUpdate && String(d.field).toLowerCase() === 'description'
    var op = isMatrix ? 'update_matrix_cell' : 'update_field'
    var target = isMatrix
      ? model + '@' + matrixName + '&' + oneLine(d.row) + '&' + oneLine(d.col)
      : model + elementPart + (identity.field ? '&' + identity.field : '')
    if (isRename) {
      // Element display name is identity, not a field — the engine rejects
      // update_field on &name (PRECONDITION_FAILED). Emit rename_element.
      op = 'rename_element'
      target = model + elementPart
    } else if (isProse) {
      op = 'update_element_text'
      target = model + elementPart
    } else if (d.kind === 'delete') {
      op = 'remove_element'
      target = model + elementPart
    } else if (d.kind === 'new') {
      if (d.concept && d.element) {
        // A new element is addressed by its concept; the engine reads name/fields below.
        op = 'add_element'
        target = model + '@' + oneLine(d.concept)
      } else {
        op = 'comment'
      }
    } else if (d.kind === 'comment' || !canUpdate) {
      op = 'comment'
    }
    var problem = ''
    var elementProblem = ''
    if (!matrixName) {
      // A matrix-cell draft addresses a matrix coordinate (`model@matrix&row&col`), not an
      // element unit: its element is the matrix definition, which lives in the payload's
      // `matrices`, never in `elements`. It names a complete target by construction, so
      // neither the element-slug nor the element-record problem applies to it.
      problem = draftTargetProblem(identity, op)
      elementProblem = draftElementProblem(identity, op, coveredModels)
      if (!problem) problem = elementProblem
    }
    // Every branch below returns this same plan. `problem` is everything the prompt reports;
    // `elementProblem` is only the provable-absence finding, which is what the modal export
    // refuses on: it is the one class where the payload itself contradicts the draft.
    var plan = {
      id: id,
      model: model,
      target: target,
      problem: problem,
      elementProblem: elementProblem,
      // The proposal item the seal covers, built from the SAME locals as the lines above
      // and below, so the sealed fields and the printed document cannot drift apart.
      items: [
        {
          id: id,
          op: op,
          target: target,
          evidence: oneLine(ev),
          base_hash:
            (op === 'update_field' ||
              op === 'update_element_text' ||
              op === 'remove_element' ||
              op === 'rename_element') &&
            d.base_hash
              ? oneLine(d.base_hash)
              : '',
          from:
            d.original !== undefined && op !== 'add_element' ? oneLine(formatChangesetValue(d.original)) : '',
          to:
            d.proposed !== undefined &&
            (op === 'update_field' ||
              op === 'update_element_text' ||
              op === 'update_matrix_cell')
              ? oneLine(formatChangesetValue(d.proposed))
              : '',
          name:
            op === 'rename_element' || op === 'add_element'
              ? oneLine(formatChangesetValue(op === 'rename_element' ? d.proposed : d.element))
              : '',
          concept: op === 'add_element' ? oneLine(d.concept) : '',
          notes: d.comment ? oneLine(formatChangesetValue(d.comment)) : '',
          author: oneLine(author || 'reviewer'),
        },
      ],
    }

    var lines = []
    lines.push('## NN Change: ' + id)
    lines.push('op:: ' + op)
    lines.push('target:: ' + target)
    // C: every change carries mandatory evidence. A draft may name a citation; a
    // reviewer correction that names none is an explicit `decision`.
    var ev = d.evidence || d.sources || d.source || 'decision'
    if (Array.isArray(ev)) ev = ev.join(', ')
    lines.push('evidence:: ' + oneLine(ev))
    // The engine rejects the change if the element's content hash moved on since the draft.
    if (
      (op === 'update_field' ||
        op === 'update_element_text' ||
        op === 'remove_element' ||
        op === 'rename_element') &&
      d.base_hash
    ) {
      lines.push('base_hash:: ' + oneLine(d.base_hash))
    }
    if (op === 'rename_element') {
      if (d.original !== undefined) lines.push('from:: ' + formatChangesetValue(d.original))
      lines.push('name:: ' + formatChangesetValue(d.proposed))
    } else if (op === 'update_field' || op === 'update_element_text') {
      if (d.original !== undefined) lines.push('from:: ' + formatChangesetValue(d.original))
      lines.push('to:: ' + formatChangesetValue(d.proposed))
    } else if (op === 'update_matrix_cell') {
      if (d.original !== undefined && d.original !== '')
        lines.push('from:: ' + formatChangesetValue(d.original))
      lines.push('to:: ' + formatChangesetValue(d.proposed))
    } else if (op === 'add_element') {
      lines.push('concept:: ' + oneLine(d.concept))
      lines.push('name:: ' + formatChangesetValue(d.element))
    }
    // Every exported block names its author so a field citing the applied change
    // resolves to a human author. `oneLine` folds CR/LF/U+2028 so a name cannot
    // inject a second `key:: value` line.
    lines.push('author:: ' + oneLine(author || 'reviewer'))
    if (d.comment) {
      lines.push('notes:: ' + formatChangesetValue(d.comment))
    }
    if (op !== 'add_element') return Object.assign({}, plan, { blocks: [lines.join('\n')] })
    // A caller that already holds the element's fields as one JSON value (the procedure
    // runner builds its `Step Run` that way) emits them verbatim: `apply_change`
    // writes `to` in the same `add_element` mutation, so element and values are one change.
    if (!isObject(d.proposed)) {
      if (typeof d.proposed === 'string' && d.proposed.trim() !== '') {
        // The payload is already one JSON object (`apply_change` parses `to` as JSON). It
        // must reach the file as JSON, not quoted a second time, or the parser's
        // quote-stripping unwraps the object back into a string.
        var raw = d.proposed.trim()
        var asJson = null
        try {
          asJson = JSON.parse(raw)
        } catch {
          asJson = null
        }
        lines.push('to:: ' + (isObject(asJson) ? jsonLine(asJson) : formatChangesetValue(raw)))
        return Object.assign({}, plan, { blocks: [lines.join('\n')] })
      }
      return Object.assign({}, plan, { blocks: [lines.join('\n')] })
    }
    if (Object.keys(d.proposed).length === 0)
      return Object.assign({}, plan, { blocks: [lines.join('\n')] })
    // A change carries no inline fields. The filled fields share the draft's one
    // evidence, so they are set by ONE `set_fields` (a single field stays an
    // `update_field`), with no `from`: the fields do not exist yet.
    var slug = oneLine(d.element_slug || slugify(d.element || '') || 'elem')
    var blocks = [lines.join('\n')]
    var filled = Object.keys(d.proposed).sort()
    var filledTarget = model + '@' + slug
    if (filled.length > 1) {
      var payload = {}
      filled.forEach(function (field) {
        var v = d.proposed[field]
        payload[oneLine(field)] =
          v === undefined || v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
      })
      blocks.push(
        [
          '## NN Change: ' + id + '-fields',
          'op:: set_fields',
          'target:: ' + filledTarget,
          'evidence:: ' + oneLine(ev),
          'to:: ' + jsonLine(payload),
          'author:: ' + oneLine(author || 'reviewer'),
        ].join('\n'),
      )
      return Object.assign({}, plan, {
        blocks: blocks,
        target: filledTarget,
        problem: '',
      })
    }
    filled.forEach(function (field) {
      blocks.push(
        [
          '## NN Change: ' + id + '-' + slugify(field),
          'op:: update_field',
          'target:: ' + filledTarget + '&' + oneLine(field),
          'evidence:: ' + oneLine(ev),
          'to:: ' + formatChangesetValue(d.proposed[field]),
          'author:: ' + oneLine(author || 'reviewer'),
        ].join('\n'),
      )
    })
    return Object.assign({}, plan, { blocks: blocks, target: filledTarget, problem: '' })
  }

  // The blocks of one draft; the plan's own target is what the summary table shows.
  function draftToChanges(draft, index, fallbackModel, author, elements, coveredModels) {
    return draftPlan(draft, index, fallbackModel, author, elements, coveredModels).blocks
  }

  /**
   * The first draft whose target names an element the payload itself says does not exist, as a
   * sentence, or null. The modal export refuses on it rather than hand over a file
   * `apply_change` rejects atomically: a rejection that only surfaces after the reviewer pasted
   * the document is far from the draft that caused it. Only this finding refuses, because it is
   * the one the payload proves; every other plan problem reaches the prompt's
   * `## Blocking Problems`, where the reader can still correct the draft before copying.
   */
  function absentElementProblem(drafts, fallbackModel, elements, coveredModels) {
    for (var i = 0; i < drafts.length; i++) {
      var plan = draftPlan(drafts[i], i, fallbackModel, '', elements, coveredModels)
      if (!plan.elementProblem) continue
      var id = plan.id || 'c-' + String(i + 1).padStart(2, '0')
      return 'change "' + id + '" cannot be applied: ' + plan.elementProblem
    }
    return null
  }

  /** The first reason an accept_warnings draft cannot be exported, or null. */
  function acceptWarningsDraftProblem(drafts) {
    for (var i = 0; i < drafts.length; i++) {
      var d = drafts[i]
      if (!d || (d.kind !== 'accept_warnings' && d.op !== 'accept_warnings')) continue
      var id = d.id || 'c-' + String(i + 1).padStart(2, '0')
      if (!d.target && !d.knowledge_id) return 'accept_warnings change "' + id + '" requires target'
      if (!Array.isArray(d.codes) || d.codes.length === 0) {
        return 'accept_warnings change "' + id + '" requires codes'
      }
      var notes = d.notes != null ? d.notes : d.comment
      if (!notes || String(notes).trim() === '') {
        return 'accept_warnings change "' + id + '" requires notes'
      }
    }
    return null
  }

  /** The first reason a verdict draft cannot be exported, or null. */
  function verdictDraftProblem(drafts) {
    for (var i = 0; i < drafts.length; i++) {
      var d = drafts[i]
      if (!d || (d.kind !== 'verdict' && d.op !== 'review_gate')) continue
      var id = d.id || 'c-' + String(i + 1).padStart(2, '0')
      if (!d.reviewed_hash) return 'review_gate change "' + id + '" requires reviewed_hash'
      if (d.gate === 'preview' && !d.plan_hash) {
        return 'preview verdict "' + id + '" requires plan_hash (the scene slice hash)'
      }
      if (d.gate === 'budget' && !(d.plan_hash || d.reviewed_hash)) {
        return 'budget verdict "' + id + '" requires the episode plan hash'
      }
    }
    return null
  }

  /** Build a verdict draft the view hands to the store (console-side validation only). */
  function verdictDraft(input) {
    var d = isObject(input) ? input : {}
    return {
      kind: 'verdict',
      id: d.id,
      gate: String(d.gate || 'script'),
      target: String(d.target || d.knowledge_id || ''),
      verdict: String(d.verdict || 'approved'),
      reviewed_hash: String(d.reviewed_hash || ''),
      plan_hash: d.plan_hash ? String(d.plan_hash) : '',
      notes: d.notes ? String(d.notes) : '',
    }
  }

