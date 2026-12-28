import workbench from './assets/workbench.webp'
import { request } from './api.js'
import {
  catalogPage, catalogQuery, catalogResults, catalogUnavailable, categoryButtons, guideCount, guidePageContent, guideProblem,
} from './public-content.js'
import { frame, loading } from './ui.js'

export function renderCatalog(app) {
  const initial = catalogQuery(new URLSearchParams(location.search))
  if (!app.querySelector('#catalog-search')) {
    app.innerHTML = catalogPage({ ...initial, heroImage: workbench })
  }

  const form = app.querySelector('#catalog-search')
  const input = form.elements.q
  const filters = app.querySelector('#category-filters')
  const results = app.querySelector('#guide-results')
  const count = app.querySelector('#result-count')
  let category = initial.category
  let categories = Array.from(filters.querySelectorAll('[data-category]:not([data-category=""], [data-unlisted])'), (button) => ({
    slug: button.dataset.category, name: button.textContent.trim(),
  }))
  let activeRequest
  let timer

  function renderFilters() {
    filters.innerHTML = categoryButtons(categories, category)
  }

  async function loadCategories() {
    try {
      categories = await request('/api/categories')
      const focused = document.activeElement
      const focusedCategory = filters.contains(focused) ? focused.dataset.category : undefined
      renderFilters()
      if (focusedCategory !== undefined) {
        Array.from(filters.querySelectorAll('button')).find((button) => button.dataset.category === focusedCategory)?.focus()
      }
    } catch {
      // Guide search can work even when the category request fails.
    }
  }

  async function loadGuides() {
    clearTimeout(timer)
    activeRequest?.abort()
    const controller = new AbortController()
    activeRequest = controller
    const query = new URLSearchParams()
    if (input.value.trim()) query.set('q', input.value.trim())
    if (category) query.set('category', category)
    const suffix = query.size ? `?${query}` : ''
    history.replaceState(null, '', `${location.pathname}${suffix}${location.hash}`)
    count.textContent = ''
    results.setAttribute('aria-busy', 'true')
    results.innerHTML = loading('Loading guides…')

    try {
      const guides = await request(`/api/guides${suffix}`, { signal: controller.signal })
      if (controller.signal.aborted) return
      count.textContent = guideCount(guides)
      results.innerHTML = catalogResults(guides, query.size)
    } catch {
      if (controller.signal.aborted) return
      results.innerHTML = catalogUnavailable()
    } finally {
      if (!controller.signal.aborted) results.removeAttribute('aria-busy')
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault()
    loadGuides()
  })
  input.addEventListener('input', () => {
    clearTimeout(timer)
    activeRequest?.abort()
    timer = setTimeout(loadGuides, 250)
  })
  filters.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-category]')
    if (!button || category === button.dataset.category) return
    category = button.dataset.category
    filters.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false')
    button.setAttribute('aria-pressed', 'true')
    loadGuides()
  })
  results.addEventListener('click', (event) => {
    if (event.target.closest('[data-reset]')) {
      event.preventDefault()
      category = ''
      input.value = ''
      renderFilters()
      input.focus()
      loadGuides()
    }
    if (event.target.closest('[data-retry]')) {
      event.preventDefault()
      loadCategories()
      loadGuides()
      input.focus()
    }
  })
  if (!filters.hasAttribute('data-categories-ready')) loadCategories()
  if (!results.hasAttribute('data-catalog-ready')) loadGuides()
}

export async function renderGuide(app, slug) {
  if (app.querySelector('#guide-page')) return
  app.innerHTML = frame('guide', `<div class="shell page-state" data-guide-loading>${loading('Loading guide…')}</div>`)
  const page = app.querySelector('[data-guide-loading]')
  try {
    const guide = await request(`/api/guides/${encodeURIComponent(slug)}`)
    document.title = `${guide.title} · Code & Wire`
    page.outerHTML = guidePageContent(guide)
  } catch (error) {
    const missing = error.status === 404
    document.title = `${missing ? 'Guide not found' : 'Guide unavailable'} · Code & Wire`
    page.innerHTML = guideProblem(missing,
      '<button class="button secondary" type="button" id="retry-guide">Try again</button>')
    page.querySelector('#retry-guide')?.addEventListener('click', () => renderGuide(app, slug))
  }
}
