  // ---- Media preview (lightbox) --------------------------------------------
  // The editor has a NodeMedia gallery with a lightbox; the console only showed
  // an inline thumbnail. Collect the image fields of an element and open them in
  // one dialog with prev/next, using the native <dialog> element.

  var IMAGE_REF_RE = /\.(png|jpe?g|gif|webp|svg|avif|bmp)(?:[?#]|$)/i

  function isImageRefValue(v) {
    if (typeof v !== 'string') return false
    var s = v.trim().toLowerCase()
    if (!s) return false
    if (s.indexOf('data:image/') === 0 || s.indexOf('blob:') === 0) return true
    return IMAGE_REF_RE.test(s)
  }

  // The image thumbnail and the image fields of a card open the media lightbox.
  function wireCardMedia(doc, card, element, hexColor) {
    var mediaItems = collectMediaItems(element)
    var thumbEl = card.querySelector('.nn-card-thumb')
    if (thumbEl && thumbEl.classList && thumbEl.classList.contains('nn-card-thumb--concept')) {
      thumbEl.style.color = hexColor
      thumbEl.style.borderColor =
        'color-mix(in srgb, ' + hexColor + ' 38%, var(--nn-border, #e5e5e5))'
      thumbEl.style.backgroundColor = 'color-mix(in srgb, ' + hexColor + ' 12%, #ffffff)'
    }
    if (mediaItems.length && thumbEl && thumbEl.tagName === 'IMG') {
      thumbEl.classList.add('nn-card-thumb--zoom')
      thumbEl.setAttribute('role', 'button')
      thumbEl.setAttribute('tabindex', '0')
      thumbEl.setAttribute('title', 'View media preview')
      thumbEl.setAttribute('aria-label', 'View media preview')
      thumbEl.addEventListener('click', function (ev) {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation()
        renderMediaDialog(doc, mediaItems, 0)
      })
      thumbEl.addEventListener('keydown', function (ev) {
        if (ev && (ev.key === 'Enter' || ev.key === ' ')) {
          if (ev.preventDefault) ev.preventDefault()
          renderMediaDialog(doc, mediaItems, 0)
        }
      })
    }
    if (mediaItems.length) {
      card.addEventListener('click', function (ev) {
        var t = ev && ev.target
        if (t && typeof t.closest === 'function') {
          var fImg = t.closest('.nn-field-image')
          if (fImg) {
            if (ev.stopPropagation) ev.stopPropagation()
            renderMediaDialog(doc, mediaItems, 0)
          }
        }
      })
    }
  }

  function collectMediaItems(element) {
    var items = []
    var fields = element && isObject(element.fields) ? element.fields : {}
    Object.keys(fields).forEach(function (name) {
      var val = fields[name]
      var list = Array.isArray(val) ? val : [val]
      list.forEach(function (v) {
        if (isImageRefValue(v)) items.push({ name: name, value: String(v) })
      })
    })
    return items
  }

  function renderMediaDialog(doc, items, start) {
    if (!doc || !Array.isArray(items) || !items.length) return
    var dialog = doc.getElementById('nn-media-dialog')
    if (!dialog) {
      dialog = doc.createElement('dialog')
      dialog.id = 'nn-media-dialog'
      dialog.setAttribute('aria-label', 'Media preview')
      if (doc.body) doc.body.appendChild(dialog)
    }
    var index = typeof start === 'number' && start >= 0 && start < items.length ? start : 0

    function render() {
      dialog.innerHTML = ''
      var item = items[index] || { name: '', value: '' }
      var head = el('div', 'nn-ref-head')
      var h = el('h2', null, item.name || 'Media')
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

      var body = el('div', 'nn-media-body')
      var img = doc.createElement('img')
      var rawSrc = String(item.value || '')
      var normMatch = rawSrc
        .replace(/\\/g, '/')
        .match(/^.+?\/((?:sources|kNNowledge|assets|evidence)\/.+)$/)
      img.setAttribute('src', normMatch ? normMatch[1] : rawSrc)
      img.setAttribute('alt', item.name || '')
      img.className = 'nn-media-image'
      img.addEventListener('error', function () {
        var cur = img.getAttribute('src') || ''
        var relMatch = !img.getAttribute('data-retried') && cur.match(/^.+?(\bsources\/.+)$/)
        if (relMatch) {
          img.setAttribute('data-retried', '1')
          img.setAttribute('src', relMatch[1])
        }
      })
      if (body) body.appendChild(img)

      var bar = el('div', 'nn-media-bar')
      if (items.length > 1 && bar) {
        var prev = el('button', 'nn-media-nav', '‹')
        prev.setAttribute('type', 'button')
        prev.setAttribute('aria-label', 'Previous media')
        if (index === 0) prev.setAttribute('disabled', 'disabled')
        prev.addEventListener('click', function () {
          if (index > 0) {
            index -= 1
            render()
          }
        })
        var counter = el('span', 'nn-media-count', index + 1 + ' / ' + items.length)
        var next = el('button', 'nn-media-nav', '›')
        next.setAttribute('type', 'button')
        next.setAttribute('aria-label', 'Next media')
        if (index === items.length - 1) next.setAttribute('disabled', 'disabled')
        next.addEventListener('click', function () {
          if (index < items.length - 1) {
            index += 1
            render()
          }
        })
        bar.appendChild(prev)
        bar.appendChild(counter)
        bar.appendChild(next)
      }
      var dl = doc.createElement('a')
      dl.className = 'nn-media-download'
      dl.setAttribute('href', item.value)
      dl.setAttribute('download', '')
      dl.textContent = 'Open / download'
      if (bar) bar.appendChild(dl)
      if (body) body.appendChild(bar)

      dialog.appendChild(head)
      dialog.appendChild(body)
    }

    if (!dialog.__innfoMediaKeys) {
      dialog.__innfoMediaKeys = true
      dialog.addEventListener('keydown', function (e) {
        if (!e) return
        if (e.key === 'ArrowLeft' && index > 0) {
          index -= 1
          render()
        } else if (e.key === 'ArrowRight' && index < items.length - 1) {
          index += 1
          render()
        }
      })
    }
    render()
    try {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', 'open')
    } catch {
      dialog.setAttribute('open', 'open')
    }
  }

  // Read-only field-detail dialog, opened by double-clicking a table cell
  // (parity with the editor's FieldDetailModal). Renders the full value with the
  // type-aware FieldValue renderer.
  function renderFieldDetailDialog(doc, field) {
    if (!doc || !field) return
    var dialog = doc.getElementById('nn-field-dialog')
    if (!dialog) {
      dialog = doc.createElement('dialog')
      dialog.id = 'nn-field-dialog'
      dialog.setAttribute('aria-label', 'Field detail')
      if (doc.body) doc.body.appendChild(dialog)
    }
    dialog.innerHTML = ''
    var head = el('div', 'nn-ref-head')
    var h = el('h2', null, String(field.name || 'Field'))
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
    var body = el('div', 'nn-field-detail-body')
    if (field.elementName)
      body.appendChild(el('p', 'nn-field-detail-meta', String(field.elementName)))
    var valueNode =
      UI && typeof UI.FieldValue === 'function'
        ? UI.FieldValue({ value: field.value, type: field.type, name: field.name }, { doc: doc })
        : null
    if (UI && typeof UI.Ku === 'function' && field.model && field.element) {
      var detailUnit = UI.Ku(
        'value',
        {
          model: field.model,
          element: field.element,
          field: field.name,
          label: displayCellText(field.value),
          vtype: field.type,
        },
        { doc: doc, valueNode: valueNode || undefined },
      )
      body.appendChild(detailUnit)
    } else if (valueNode) {
      body.appendChild(valueNode)
    } else {
      var textVal = displayCellText(field.value)
      body.appendChild(el('pre', 'nn-field-detail-value', textVal !== '' ? textVal : '(empty)'))
    }
    dialog.appendChild(head)
    dialog.appendChild(body)
    try {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', 'open')
    } catch {
      dialog.setAttribute('open', 'open')
    }
  }

  // Lightweight metamodel map: concepts as circular nodes, matrices as edges.
  // Hand-built SVG (no Mermaid dependency) so it ships inside the single-file,
  // offline console bundle.
  function metamodelConceptNames(schema, elements) {
    if (schema && Array.isArray(schema.concepts) && schema.concepts.length) {
      return schema.concepts
        .map(function (c) {
          return typeof c === 'string' ? c : c && c.name
        })
        .filter(function (name, i, all) {
          // A domaiNN schema keeps one concept per bluepriNNt, so a name can repeat.
          return name && all.indexOf(name) === i
        })
    }
    var seen = {}
    var out = []
    ;(Array.isArray(elements) ? elements : []).forEach(function (e) {
      if (e && e.concept && !seen[e.concept]) {
        seen[e.concept] = true
        out.push(e.concept)
      }
    })
    return out
  }

