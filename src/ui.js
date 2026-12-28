import { imageUrl } from './api.js'

const icons = {
  logo: '<path d="M4 6h4l3 6h5m-5 0-3 6H4"/><circle cx="4" cy="6" r="1.5"/><circle cx="4" cy="18" r="1.5"/><circle cx="18" cy="12" r="2"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  down: '<path d="M12 4v15m-6-6 6 6 6-6"/>',
  back: '<path d="M20 12H5m6-6-6 6 6 6"/>',
  up: '<path d="M12 20V5m-6 6 6-6 6 6"/>',
  external: '<path d="M7 17 17 7M7 7h10v10"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3m6-3v3M9 18v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3"/><rect x="10" y="10" width="4" height="4" rx=".5"/>',
  book: '<path d="M12 6c-2-2-6-3-9-2v14c3-1 7 0 9 2 2-2 6-3 9-2V4c-3-1-7 0-9 2Zm0 0v14"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 17v3h16v-3"/>',
  play: '<path d="m9 5 11 7-11 7z"/>',
  warn: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3h.01"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  chevron: '<path d="m8 10 4 4 4-4"/>',
  moon: '<path d="M20.6 14.7A8.8 8.8 0 0 1 9.3 3.4 8.8 8.8 0 1 0 20.6 14.7Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-14-2 16"/>',
  'ordered-list': '<path d="M11 6h9m-9 6h9m-9 6h9M4 3h1v6m-2 0h4m-4 5a2 2 0 0 1 4 0c0 2-4 3-4 6h4"/>',
  link: '<path d="m10 13 4-4m-6 6-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m2 1 1-1a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0" transform="translate(1.5 1.5)"/>',
  undo: '<path d="M9 5 4 10l5 5m-5-5h10a5 5 0 0 1 0 10h-2"/>',
  redo: '<path d="m15 5 5 5-5 5m5-5H10a5 5 0 0 0 0 10h2"/>',
  edit: '<path d="m15 5 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15z"/>',
  person: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1"/>',
}

export function icon(name) {
  return `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`
}

const escaped = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export function html(value = '') {
  return String(value ?? '').replace(/[&<>"']/g, (character) => escaped[character])
}

export const guideHref = (slug) => `/guides/${encodeURIComponent(slug)}`

export function adminGuideList(guides) {
  return `<ul class="management-list">${guides.map((guide) => `
    <li><button type="button" class="manage-guide" data-guide="${guide.id}">
      <span><strong>${html(guide.title)}</strong><small>${html(guide.slug)}</small></span>
      <span class="tag ${guide.is_published ? 'status-live' : ''}">${guide.is_published ? 'Published' : 'Draft'}</span>
      ${icon('arrow')}
    </button></li>`).join('')}</ul>`
}

export function brand() {
  return `<a class="brand" href="/" aria-label="Code &amp; Wire home">
    <span class="brand-mark">${icon('logo')}</span><span>Code <span class="brand-and">&amp;</span> Wire</span>
  </a>`
}

export function frame(page, content) {
  return `<a class="skip-link" href="#main">Skip to content</a>
    <header class="site-header">
      <div class="shell header-inner">
        ${brand()}
        <nav aria-label="Main navigation">
          <a href="/#guides" class="nav-guides"${page === 'home' ? ' aria-current="page"' : ''}>Project guides</a>
          <a href="/login" class="account-link"${['account', 'login'].includes(page) ? ' aria-current="page"' : ''}>Sign in</a>
          <a class="admin-link" href="/admin"${page === 'admin' ? ' aria-current="page"' : ''}>${icon('lock')} Admin</a>
          <button class="theme-toggle" type="button" aria-label="Dark mode" aria-pressed="false">
            <span class="theme-moon">${icon('moon')}</span><span class="theme-sun">${icon('sun')}</span>
          </button>
        </nav>
      </div>
    </header>
    <main id="main" tabindex="-1">${content}</main>
    <footer class="site-footer"><div class="shell footer-inner">${brand()}<span>Hands-on electronics &amp; robotics.</span><a href="/#guides">Explore guides ${icon('external')}</a></div></footer>`
}

export function stateCard(title, description, { symbol = 'chip', action = '' } = {}) {
  return `<div class="state-card"><span class="state-icon">${icon(symbol)}</span>
    <h3>${html(title)}</h3><p>${html(description)}</p>${action}</div>`
}

export function loading(message) {
  return `<p class="loading" role="status"><span class="spinner"></span>${html(message)}</p>`
}

export function photo(value, { eager = false, base } = {}) {
  const url = imageUrl(value, base)
  return url ? `<img class="api-photo" src="${html(url)}" alt="" decoding="async"${eager ? '' : ' loading="lazy"'} referrerpolicy="no-referrer">` : ''
}
