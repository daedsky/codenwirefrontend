const apiOrigin = import.meta.env?.VITE_API_ORIGIN?.trim() || globalThis.location?.origin

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.status = status
  }
}

export async function request(path, {
  method = 'GET', body, authorization, signal, credentials = 'omit', headers: extraHeaders,
} = {}) {
  const headers = { Accept: 'application/json', ...extraHeaders }
  if (authorization) headers.Authorization = authorization
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }

  let response
  try {
    response = await fetch(new URL(path, apiOrigin), {
      method, headers, body, signal, credentials,
      cache: authorization || credentials === 'include' ? 'no-store' : 'default',
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new ApiError('Could not connect to the guide server. Please try again.')
  }

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    let message = 'The server could not complete the request. Please try again.'
    if (typeof data?.detail === 'string') message = data.detail
    if (Array.isArray(data?.detail)) {
      message = data.detail.map(({ loc, msg }) => `${loc.slice(1).join(' › ')}: ${msg}`).join(' · ')
    }
    throw new ApiError(message, response.status)
  }
  if (data === null) throw new ApiError('The guide server returned an unexpected response.')
  return data
}

export function webUrl(value, base) {
  if (!value?.trim()) return ''
  try {
    const url = new URL(value, base)
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href
  } catch {
    return ''
  }
  return ''
}

export const imageUrl = (value, base = apiOrigin) => webUrl(value, base)

export function youtubeEmbed(value) {
  const safeUrl = webUrl(value)
  if (!safeUrl) return ''
  const url = new URL(safeUrl)
  const [, page, id] = url.pathname.split('/')
  let video
  if (url.hostname === 'youtu.be') video = page
  if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com'].includes(url.hostname)) {
    if (page === 'watch') video = url.searchParams.get('v')
    if (['embed', 'shorts', 'live'].includes(page)) video = id
  }
  return /^[\w-]{11}$/.test(video || '') ? `https://www.youtube-nocookie.com/embed/${video}` : ''
}
