import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { createProxyMiddleware } from 'http-proxy-middleware'
import sirv from 'sirv'
import { builtSite, siteConfig } from './config.js'
import { isBackendPath, siteMiddleware } from './seo.js'

const config = siteConfig(process.env)
if (!config.siteUrl) throw new Error('Set SITE_URL to the public website origin before running npm start.')

const directory = fileURLToPath(new URL('../dist/', import.meta.url))
const pages = siteMiddleware({ ...config, ...await builtSite(directory) })
const staticFiles = sirv(directory, { etag: true, extensions: [] })
const proxy = createProxyMiddleware({ target: config.apiTarget, changeOrigin: true })
const notFound = (response) => {
  response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  response.end('Not found')
}

const server = createServer((request, response) => {
  const path = request.url.split('?')[0]
  if (isBackendPath(path)) {
    return proxy(request, response, () => notFound(response))
  }
  if (path.startsWith('/.')) return notFound(response)
  return pages(request, response, () => staticFiles(request, response, () => notFound(response)))
})

const port = Number(process.env.PORT || 4173)
const host = process.env.HOST || '127.0.0.1'
server.listen(port, host, () => console.log(`Code & Wire listening on ${host}:${port}`))
