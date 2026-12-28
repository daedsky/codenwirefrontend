import './style.css'
import { renderCatalog, renderGuide } from './public.js'
import { renderAdmin } from './admin.js'
import { loadAccount, renderAccountPage, setupAccountNavigation } from './account.js'
import { setupTheme } from './theme.js'
import { notFoundPage } from './public-content.js'

const app = document.querySelector('#app')
const path = location.pathname.replace(/\/+$/, '')
const guide = path.match(/^\/guides\/([^/]+)$/)
const session = loadAccount()

if (!path || path === '/guides') {
  renderCatalog(app)
} else if (path === '/admin') {
  renderAdmin(app)
} else if (['/login', '/signup', '/account'].includes(path)) {
  renderAccountPage(app, path.slice(1), session)
} else if (guide) {
  let slug
  try { slug = decodeURIComponent(guide[1]) } catch { /* Leave invalid paths unresolved. */ }
  if (slug) renderGuide(app, slug)
  else renderNotFound()
} else {
  renderNotFound()
}

setupTheme(app.querySelector('.theme-toggle'))
setupAccountNavigation(app.querySelector('.account-link'), session)

function renderNotFound() {
  document.title = 'Page not found · Code & Wire'
  if (!app.querySelector('main')) app.innerHTML = notFoundPage()
}

app.addEventListener('error', (event) => {
  if (event.target.matches?.('img.api-photo')) event.target.hidden = true
}, true)
