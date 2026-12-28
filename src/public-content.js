import { richTextHtml } from './instructions.js'
import { webUrl, youtubeEmbed } from './api.js'
import { frame, guideHref, html, icon, loading, photo, stateCard } from './ui.js'

export function catalogQuery(params) {
  return {
    query: (params.get('q') || '').slice(0, 120).trim(),
    category: (params.get('category') || '').slice(0, 140),
  }
}

export function catalogPage({ heroImage, query, category, categories, guides, unavailable }, context) {
  return frame('home', `
    <section class="hero shell" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="eyebrow"><span class="signal-dot"></span> Electronics &amp; robotics</p>
        <h1 id="hero-title"><span>Build something</span> <em>that works.</em></h1>
        <p class="hero-description">Go from your first circuit to your next robot with hands-on projects you can build at your own pace.</p>
        <a class="button primary hero-button" href="#guides">Explore the guides ${icon('down')}</a>
      </div>
      <figure class="hero-figure">
        <img src="${heroImage}" alt="A microcontroller wired to a breadboard on a green cutting mat" width="1448" height="1086" fetchpriority="high">
        <figcaption>${icon('chip')} Microcontroller prototyping</figcaption>
      </figure>
    </section>
    <ul class="shell guide-features" aria-label="What you’ll find in the guides">
      <li>${icon('list')} Step-by-step instructions</li>
      <li>${icon('chip')} Parts lists &amp; buying links</li>
      <li>${icon('play')} Video walkthroughs</li>
    </ul>
    <section class="library" id="guides" aria-labelledby="library-title" tabindex="-1">
      <div class="shell">
        <div class="library-heading">
          <h2 id="library-title">Project guides</h2>
          <form class="search-box" action="/" role="search" id="catalog-search">
            ${icon('search')}<label class="sr-only" for="query">Search project guides</label>
            <input id="query" type="search" name="q" placeholder="Search guides…" maxlength="120" autocomplete="off" value="${html(query)}">
            <button class="icon-button search-submit" type="submit" aria-label="Search">${icon('arrow')}</button>
          </form>
        </div>
        <div class="library-toolbar">
          <div class="filter-list" id="category-filters" role="group" aria-label="Filter by category"${categories ? ' data-categories-ready' : ''}>${categoryButtons(categories ?? [], category)}</div>
          <p class="result-count" id="result-count" role="status">${guideCount(guides)}</p>
        </div>
        <div id="guide-results"${guides ? ' data-catalog-ready' : unavailable ? '' : ' aria-busy="true"'}>${guides
          ? catalogResults(guides, query || category, context)
          : unavailable ? catalogUnavailable() : loading('Loading guides…')}</div>
      </div>
    </section>`)
}

export function categoryButtons(categories, category) {
  const options = [{ slug: '', name: 'All projects' }, ...categories]
  if (category && !options.some(({ slug }) => slug === category)) {
    options.push({ slug: category, name: category, unlisted: true })
  }
  return options.map(({ slug, name, unlisted }) => `
    <button type="button" class="filter" data-category="${html(slug)}" aria-pressed="${slug === category}"${unlisted ? ' data-unlisted' : ''}>
      ${slug === '' ? icon('grid') : ''}${html(name)}
    </button>`).join('')
}

export function guideCount(guides) {
  return guides ? `${guides.length} ${guides.length === 1 ? 'guide' : 'guides'}` : ''
}

export function catalogResults(guides, filtered, context) {
  if (guides.length) return `<div class="guide-grid">${guides.map((guide) => guideCard(guide, context)).join('')}</div>`
  if (filtered) {
    return stateCard('No matching guides', 'Try a different search or browse all projects.', {
      symbol: 'search', action: '<a class="button secondary" href="/#guides" data-reset>Clear filters</a>',
    })
  }
  return stateCard('No guides published yet', 'New projects will appear here when they’re ready.')
}

export function catalogUnavailable() {
  return stateCard('Couldn’t load guides', 'The guide server is currently unavailable.', {
    symbol: 'warn', action: '<a class="button secondary" href="/" data-retry>Try again</a>',
  })
}

export function guidePageContent(guide, context) {
  return `<div class="shell" id="guide-page">
    <a href="/#guides" class="back-link">${icon('back')} All project guides</a>
    ${guideContent(guide, context)}
  </div>`
}

export function guideProblem(missing, retry) {
  return stateCard(missing ? 'Guide not found' : 'Couldn’t load this guide',
    missing ? 'This guide may have moved or is no longer published.' : 'The guide server is currently unavailable.', {
      symbol: missing ? 'book' : 'warn',
      action: missing ? '<a class="button primary" href="/#guides">All project guides</a>' : retry,
    })
}

export function notFoundPage() {
  return frame('', `<div class="shell page-state">${stateCard('Page not found', 'The page you’re looking for isn’t available.', {
    action: '<a class="button primary" href="/#guides">Explore project guides</a>',
  })}</div>`)
}

function guideCard(guide, { imageBase } = {}) {
  return `<article class="guide-card">
    <a href="${html(guideHref(guide.slug))}" class="card-link">
      <div class="card-photo">${icon('chip')}${photo(guide.cover_image_url, { base: imageBase })}</div>
      <div class="card-body">
        ${guideTags(guide)}
        <h3>${html(guide.title)}</h3>
        <p>${html(guide.summary)}</p>
        <span class="card-action">View guide ${icon('arrow')}</span>
      </div>
    </a>
  </article>`
}

function guideTags(guide) {
  return `<div class="tags">
    ${guide.category ? `<span class="tag">${html(guide.category.name)}</span>` : ''}
    ${guide.difficulty ? `<span class="tag difficulty">${html(guide.difficulty)}</span>` : ''}
  </div>`
}

export function guideContent(guide, { imageBase, dom } = {}) {
  const embed = youtubeEmbed(guide.youtube_url)
  const videoLink = webUrl(guide.youtube_url)
  const cover = photo(guide.cover_image_url, { eager: true, base: imageBase })
  return `<article class="guide-detail">
    <header class="guide-intro">
      ${guideTags(guide)}
      <h1>${html(guide.title)}</h1>
      <p>${html(guide.summary)}</p>
    </header>
    ${cover ? `<div class="guide-cover">${cover}</div>` : ''}
    <div class="guide-layout">
      <aside class="parts-panel" aria-labelledby="parts-title">
        <span class="section-icon">${icon('chip')}</span>
        <h2 id="parts-title">What you’ll need</h2>
        ${guide.components.length
          ? `<ul class="parts-list">${guide.components.map((component) => componentRow(component, dom)).join('')}</ul>`
          : '<p class="muted">This guide has no parts listed.</p>'}
      </aside>
      <div class="guide-instructions">
        ${embed || videoLink ? `<section class="guide-video" aria-labelledby="video-title">
          <h2 id="video-title">Video walkthrough</h2>
          ${embed ? `<iframe class="video-frame" src="${html(embed)}" title="${html(`${guide.title} video walkthrough`)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>` : ''}
          <a class="text-link" href="${html(videoLink)}" target="_blank" rel="noopener noreferrer">Open video ${icon('external')}</a>
        </section>` : ''}
        <section aria-labelledby="steps-title">
          <h2 id="steps-title">Build steps</h2>
          ${guide.steps.length
            ? `<ol class="step-list">${guide.steps.map(({ title, body, image_url }, index) => `
              <li>
                <span class="step-number" aria-hidden="true">${index + 1}</span>
                <div><h3>${html(title)}</h3><div class="step-body instruction-text">${richTextHtml(body, dom)}</div>${photo(image_url, { base: imageBase })}</div>
              </li>`).join('')}</ol>`
            : '<p class="muted">This guide has no steps listed.</p>'}
        </section>
      </div>
    </div>
  </article>`
}

function componentRow(component, dom) {
  const link = webUrl(component.purchase_url)
  return `<li>
    <div class="part-heading"><strong>${html(component.name)}</strong><span class="quantity">${html(component.quantity)}</span></div>
    ${component.description ? `<div class="part-description instruction-text">${richTextHtml(component.description, dom)}</div>` : ''}
    ${component.notes ? `<p>${html(component.notes)}</p>` : ''}
    ${link ? `<a class="text-link" href="${html(link)}" target="_blank" rel="noopener noreferrer">Buy component <span class="sr-only">${html(component.name)}</span>${icon('external')}</a>` : ''}
  </li>`
}
