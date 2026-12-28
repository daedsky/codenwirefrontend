import { parseHTML } from 'linkedom'
import { webUrl } from '../src/api.js'
import {
  catalogPage, catalogQuery, guidePageContent, guideProblem, notFoundPage,
} from '../src/public-content.js'
import { frame, guideHref, html } from '../src/ui.js'

const siteName = 'Code & Wire'
const homeTitle = 'Electronics & robotics project guides · Code & Wire'
const homeDescription = 'Build hands-on electronics and robotics projects with step-by-step instructions, parts lists, and video walkthroughs.'
const privateTitles = {
  '/admin': 'Admin',
  '/login': 'Sign in',
  '/signup': 'Create an account',
  '/account': 'Your account',
}

function compactDescription(value) {
  const text = value.trim().replace(/\s+/g, ' ')
  if (text.length <= 160) return text
  const short = text.slice(0, 159)
  const lastSpace = short.lastIndexOf(' ')
  return `${lastSpace > 100 ? short.slice(0, lastSpace) : short}…`
}

function metadata({ title, headline = title, description, canonical, image, structured, privatePage, article }) {
  const lines = [`<title>${html(title)}</title>`]
  const meta = (attribute, name, content) => {
    if (content) lines.push(`<meta ${attribute}="${name}" content="${html(content)}">`)
  }
  meta('name', 'description', description)
  if (privatePage) meta('name', 'robots', 'noindex, follow')
  if (canonical) {
    lines.push(`<link rel="canonical" href="${html(canonical)}">`)
    meta('property', 'og:type', article ? 'article' : 'website')
    meta('property', 'og:site_name', siteName)
    meta('property', 'og:title', headline)
    meta('property', 'og:description', description)
    meta('property', 'og:url', canonical)
    meta('property', 'og:image', image)
    meta('name', 'twitter:card', image ? 'summary_large_image' : 'summary')
    meta('name', 'twitter:title', headline)
    meta('name', 'twitter:description', description)
    meta('name', 'twitter:image', image)
  }
  if (structured) {
    const json = JSON.stringify(structured).replaceAll('<', '\\u003c')
    lines.push(`<script type="application/ld+json">${json}</script>`)
  }
  return lines.join('\n    ')
}

function articleData(guide, url, home, description, image) {
  const date = Date.parse(guide.updated_at)
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: guide.title,
        description,
        mainEntityOfPage: url,
        publisher: { '@type': 'Organization', name: siteName, url: home },
        ...(Number.isFinite(date) ? { dateModified: new Date(date).toISOString() } : {}),
        ...(image ? { image } : {}),
        ...(guide.category ? { articleSection: guide.category.name } : {}),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Project guides', item: home },
          { '@type': 'ListItem', position: 2, name: guide.title, item: url },
        ],
      },
    ],
  }
}

function send(request, response, status, body, type, headers = {}) {
  response.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, ...headers })
  response.end(request.method === 'HEAD' ? undefined : body)
}

async function apiRead(path, target) {
  const response = await fetch(new URL(path, target), {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000),
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Guide API returned ${response.status}`)
  return response.json()
}

function decodeSlug(segment) {
  try {
    const slug = decodeURIComponent(segment)
    return slug && !/[\/\\]/.test(slug) && slug !== '.' && slug !== '..' ? slug : null
  } catch {
    return null
  }
}

const unavailable = { 'Retry-After': '60' }

export function isBackendPath(pathname) {
  return /^\/(api|media)(\/|$)/.test(pathname)
}

export function siteMiddleware({ siteUrl, publicApi, apiTarget, template, heroImage }) {
  return async (request, response, next) => {
    if (!['GET', 'HEAD'].includes(request.method)) return next()
    const host = request.headers.host || 'localhost'
    const protocol = request.socket.encrypted ? 'https' : 'http'
    let localUrl
    try {
      localUrl = new URL(request.url, `${protocol}://${host}`)
    } catch {
      return send(request, response, 400, 'Invalid request URL', 'text/plain')
    }

    const pathname = localUrl.pathname.replace(/\/+$/, '') || '/'
    const guideRoute = pathname.match(/^\/guides\/([^/]+)$/)
    const siteFiles = ['/sitemap.xml', '/robots.txt', '/index.html']
    if (!guideRoute && (isBackendPath(pathname)
      || /^\/(assets\/|src\/|node_modules\/|@|\.vite\/)/.test(pathname)
      || (/^\/[^/]+\.[a-z0-9]+$/i.test(pathname) && !siteFiles.includes(pathname)))) {
      return next()
    }

    const origin = siteUrl || `${protocol}://${host}`
    const home = new URL('/', origin).href
    const read = (path) => apiRead(path, apiTarget).catch(() => undefined)
    const respond = async (status, page, content = '') => {
      const shell = await template(request.url)
      const body = shell
        .replace(/<!--page-head-->[\s\S]*?<!--\/page-head-->/, () => metadata(page))
        .replace('<!--page-html-->', () => content)
      const headers = { 'Cache-Control': page.privatePage || status >= 500 ? 'no-store' : 'no-cache' }
      if (status === 503) Object.assign(headers, unavailable)
      return send(request, response, status, body, 'text/html', headers)
    }

    try {
      if (pathname === '/robots.txt') {
        return send(request, response, 200, `User-agent: *\nDisallow: /api/\nSitemap: ${new URL('/sitemap.xml', origin).href}\n`,
          'text/plain', { 'Cache-Control': 'no-cache' })
      }
      if (pathname === '/sitemap.xml') {
        const guides = await read('/api/guides')
        if (!Array.isArray(guides)) {
          return send(request, response, 503, 'Guide catalog temporarily unavailable', 'text/plain', unavailable)
        }
        const urls = new Set([home])
        for (const guide of guides) urls.add(new URL(guideHref(guide.slug), origin).href)
        const entries = Array.from(urls, (url) => `  <url><loc>${html(url)}</loc></url>`).join('\n')
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`
        return send(request, response, 200, xml, 'application/xml', { 'Cache-Control': 'no-cache' })
      }
      if (pathname === '/guides' || pathname === '/index.html') {
        response.writeHead(308, { Location: `/${localUrl.search}` })
        return response.end()
      }
      if (pathname === '/') {
        const { query, category } = catalogQuery(localUrl.searchParams)
        const filters = new URLSearchParams()
        if (query) filters.set('q', query)
        if (category) filters.set('category', category)
        const [guides, categories] = await Promise.all([
          read(`/api/guides${filters.size ? `?${filters}` : ''}`),
          read('/api/categories'),
        ])
        const available = Array.isArray(guides)
        const content = catalogPage({
          heroImage, query, category, categories: Array.isArray(categories) ? categories : null,
          guides: available ? guides : null, unavailable: !available,
        }, { imageBase: publicApi || origin })
        return await respond(available ? 200 : 503, {
          title: homeTitle, description: homeDescription, canonical: home,
          image: new URL(heroImage, origin).href,
          privatePage: Boolean(filters.size),
          structured: { '@context': 'https://schema.org', '@type': 'WebSite', name: siteName, url: home },
        }, content)
      }
      if (guideRoute) {
        const slug = decodeSlug(guideRoute[1])
        const guide = slug ? await read(`/api/guides/${encodeURIComponent(slug)}`) : null
        if (!guide) {
          const missing = guide === null
          return await respond(missing ? 404 : 503, {
            title: `${missing ? 'Guide not found' : 'Guide unavailable'} · ${siteName}`,
            privatePage: missing,
          }, frame('guide', `<div class="shell page-state" id="guide-page">${guideProblem(missing,
            `<a class="button secondary" href="${html(guideHref(slug))}">Try again</a>`)}</div>`))
        }
        const canonical = new URL(guideHref(guide.slug), origin).href
        const imageBase = publicApi || origin
        const image = webUrl(guide.cover_image_url, imageBase)
        const description = compactDescription(guide.summary)
        const { document: dom } = parseHTML('<html><head></head><body></body></html>')
        return await respond(200, {
          title: `${guide.title} · ${siteName}`, headline: guide.title, description, canonical, image, article: true,
          structured: articleData(guide, canonical, home, description, image),
        }, frame('guide', guidePageContent(guide, { imageBase, dom })))
      }
      if (Object.hasOwn(privateTitles, pathname)) {
        return await respond(200, { title: `${privateTitles[pathname]} · ${siteName}`, privatePage: true })
      }
      return await respond(404, { title: `Page not found · ${siteName}`, privatePage: true }, notFoundPage())
    } catch (error) {
      console.error('Could not render page:', error.message)
      return send(request, response, 503, 'Page temporarily unavailable', 'text/plain', unavailable)
    }
  }
}
