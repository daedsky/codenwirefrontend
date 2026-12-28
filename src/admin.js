import { request } from './api.js'
import { richTextHtml } from './instructions.js'
import { adminGuideList, frame, html, icon, loading, stateCard } from './ui.js'

const sections = {
  guides: { label: 'Guides', singular: 'guide', symbol: 'book' },
  categories: { label: 'Categories', singular: 'category', symbol: 'grid' },
  components: { label: 'Components', singular: 'component', symbol: 'chip' },
}

export function renderAdmin(app) {
  document.title = 'Admin · Code & Wire'
  app.innerHTML = frame('admin', '')
  const main = app.querySelector('main')
  let authorization
  let panel
  let currentView = 0
  let activeEditor

  function keepChanges(event) {
    if (!activeEditor?.isDirty()) return
    event.preventDefault()
    event.returnValue = true
  }

  function allowLeave() {
    return !activeEditor?.isDirty() || window.confirm('Discard your unsaved changes?')
  }

  function closeEditor() {
    activeEditor?.destroy()
    activeEditor = undefined
    window.removeEventListener('beforeunload', keepChanges)
  }

  function signInPage(message = '') {
    authorization = undefined
    currentView++
    closeEditor()
    main.innerHTML = `<div class="shell login-page">
      <form class="login-card" id="admin-login">
        <span class="section-icon">${icon('lock')}</span>
        <h1>Admin sign in</h1>
        <p class="muted">Sign in to edit and publish project guides.</p>
        <label class="field">Username<input name="username" autocomplete="username" required></label>
        <label class="field">Password<input name="password" type="password" autocomplete="current-password" required></label>
        <button class="button primary" type="submit">Sign in ${icon('arrow')}</button>
        <p class="form-message" role="alert">${html(message)}</p>
      </form>
    </div>`
    const form = main.querySelector('form')
    const feedback = form.querySelector('.form-message')
    const submit = form.querySelector('button')
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      const { username, password } = form.elements
      if (username.value.includes(':') || /[^\x20-\x7e]/.test(username.value + password.value)) {
        feedback.textContent = 'Use printable ASCII credentials and a username without a colon.'
        return
      }
      const candidate = `Basic ${btoa(`${username.value}:${password.value}`)}`
      submit.disabled = true
      feedback.textContent = ''
      try {
        const guides = await request('/api/admin/guides', { authorization: candidate })
        authorization = candidate
        workspace()
        showSection('guides', guides)
      } catch (error) {
        feedback.textContent = error.message
        submit.disabled = false
      }
    })
  }

  async function adminRequest(path, options) {
    const session = authorization
    try {
      return await request(`/api/admin${path}`, { ...options, authorization: session })
    } catch (error) {
      if (error.status === 401 && authorization === session) signInPage('Sign in again to continue.')
      throw error
    }
  }

  function workspace() {
    main.innerHTML = `<div class="shell workspace">
      <aside class="workspace-nav">
        <h1>Admin</h1>
        <nav aria-label="Admin sections">
          ${Object.entries(sections).map(([key, section]) =>
            `<button type="button" data-section="${key}">${icon(section.symbol)} ${section.label}</button>`).join('')}
        </nav>
        <button type="button" class="sign-out" id="sign-out">Sign out ${icon('external')}</button>
      </aside>
      <div class="workspace-panel" id="workspace-panel"></div>
    </div>`
    panel = main.querySelector('#workspace-panel')
    main.querySelector('.workspace-nav nav').addEventListener('click', (event) => {
      const button = event.target.closest('[data-section]')
      if (button && allowLeave()) showSection(button.dataset.section)
    })
    main.querySelector('#sign-out').addEventListener('click', () => {
      if (!allowLeave()) return
      signInPage()
      main.querySelector('input').focus()
    })
  }

  async function showSection(key, initialItems, message = '') {
    const view = ++currentView
    closeEditor()
    selectSection(key)
    const section = sections[key]
    panel.innerHTML = loading(`Loading ${section.label.toLowerCase()}…`)
    let items
    try {
      items = initialItems ?? await adminRequest(`/${key}`)
    } catch (error) {
      if (view === currentView) {
        panel.innerHTML = stateCard(`Couldn’t load ${section.label.toLowerCase()}`, error.message, {
          symbol: 'warn', action: '<button type="button" class="button secondary">Try again</button>',
        })
        panel.querySelector('button').addEventListener('click', () => showSection(key))
      }
      return
    }
    if (view !== currentView) return

    const list = key === 'guides' ? adminGuideList(items)
      : `<ul class="management-list">${items.map(libraryListItem).join('')}</ul>`
    panel.innerHTML = `<div class="workspace-heading">
      <h2>${section.label}</h2>
      <button type="button" class="button primary" id="new-${section.singular}">${icon('plus')} New ${section.singular}</button>
    </div>
    ${message ? `<p class="save-notice" role="status">${html(message)}</p>` : ''}
    ${items.length ? list
      : stateCard(`No ${section.label.toLowerCase()} yet`, `Create a ${section.singular} to get started.`, { symbol: section.symbol })}`

    const newButton = panel.querySelector(`#new-${section.singular}`)
    newButton.addEventListener('click', () => openEditor(key))
    panel.querySelectorAll('[data-guide]').forEach((button) => {
      button.addEventListener('click', () => openEditor(key, Number(button.dataset.guide)))
    })
    panel.querySelectorAll('[data-library-item]').forEach((button) => {
      button.addEventListener('click', () => openEditor(key, Number(button.dataset.libraryItem)))
    })
    return newButton
  }

  function selectSection(key) {
    for (const button of main.querySelectorAll('[data-section]')) {
      if (button.dataset.section === key) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
    }
  }

  async function openEditor(key, id, parent) {
    const view = ++currentView
    closeEditor()
    selectSection(key)
    const section = sections[key]
    async function returnToList(message) {
      const button = await showSection(key, undefined, message)
      if (!button) return
      const dataKey = key === 'guides' ? 'data-guide' : 'data-library-item'
      const previous = id ? panel.querySelector(`[${dataKey}="${id}"]`) : null
      const target = previous || button
      target.focus()
    }
    function goBack() {
      if (parent) openEditor(parent.key, parent.id)
      else returnToList()
    }
    panel.innerHTML = loading('Loading editor…')
    try {
      const options = {
        adminRequest,
        tieSlugToTitle,
        returnToList: () => { if (allowLeave()) goBack() },
      }
      if (key === 'guides') {
        const [categories, components, guide, { renderEditor }] = await Promise.all([
          adminRequest('/categories'),
          adminRequest('/components'),
          id ? adminRequest(`/guides/${id}`) : null,
          import('./editor.js'),
        ])
        if (view !== currentView) return
        activeEditor = renderEditor(panel, {
          ...options, id, guide, categories, components,
          backLabel: parent ? `Back to ${sections[parent.key].singular}` : undefined,
        })
      } else {
        const [{ renderLibraryEditor }, item] = await Promise.all([
          import('./library-editor.js'),
          id ? adminRequest(`/${key}/${id}`) : null,
        ])
        if (view !== currentView) return
        activeEditor = renderLibraryEditor(panel, {
          ...options, key, section, item,
          onSaved: (item) => { if (view === currentView) returnToList(`${item.name} created.`) },
          onOpenGuide: (guideId) => { if (allowLeave()) openEditor('guides', guideId, { key, id }) },
        })
      }
      for (const event of ['input', 'change', 'editorchange']) {
        activeEditor.form.addEventListener(event, () => window.addEventListener('beforeunload', keepChanges))
      }
    } catch (error) {
      if (view !== currentView) return
      panel.innerHTML = stateCard('Couldn’t load the editor', error.message, {
        symbol: 'warn',
        action: `<button type="button" class="button secondary">Back to ${parent ? sections[parent.key].singular : section.label.toLowerCase()}</button>`,
      })
      panel.querySelector('button').addEventListener('click', goBack)
    }
  }

  signInPage()
}

function tieSlugToTitle(title, slug) {
  let manual = Boolean(slug.value)
  slug.addEventListener('input', () => { manual = Boolean(slug.value) })
  title.addEventListener('input', () => {
    if (!manual) {
      slug.value = title.value.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').slice(0, slug.maxLength).replace(/^-|-$/g, '')
    }
  })
}

function libraryListItem(item) {
  return `<li class="management-item">
    <button class="manage-guide manage-library" type="button" data-library-item="${item.id}" aria-label="Edit ${html(item.name)}">
      <span><strong>${html(item.name)}</strong>${item.slug ? `<small>${html(item.slug)}</small>` : ''}</span>
      ${icon('edit')}
    </button>
    ${item.description ? `<div class="management-description instruction-text">${richTextHtml(item.description)}</div>` : ''}
  </li>`
}
