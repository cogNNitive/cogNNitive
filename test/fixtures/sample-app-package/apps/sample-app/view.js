// Test fixture: the smallest app view. It only talks to the console through ctx.app.
registerView({
  title: 'Sample app',
  icon: 'folder',
  order: 900,
  kind: 'readonly',
  mount(ctx) {
    var body = ctx.doc.createElement('div')
    body.setAttribute('data-role', 'sample-body')
    body.textContent = 'Sample app body'
    ctx.container.appendChild(body)
    return {}
  },
})
