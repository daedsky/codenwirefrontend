import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

function origin(value, name) {
  if (!value?.trim()) return undefined
  const url = new URL(value.trim())
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
    || url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`${name} must be an HTTP or HTTPS origin without a path.`)
  }
  return url.origin
}

export function siteConfig(env) {
  const publicApi = origin(env.VITE_API_ORIGIN, 'VITE_API_ORIGIN')
  return {
    siteUrl: origin(env.SITE_URL, 'SITE_URL'),
    publicApi,
    apiTarget: origin(env.CODENWIRE_PROXY_TARGET, 'CODENWIRE_PROXY_TARGET') || publicApi || 'http://127.0.0.1:8000',
  }
}

export async function builtSite(outDir) {
  const [template, data] = await Promise.all([
    readFile(resolve(outDir, 'index.html'), 'utf8'),
    readFile(resolve(outDir, '.vite/manifest.json'), 'utf8'),
  ])
  const hero = JSON.parse(data)['src/assets/workbench.webp']?.file
  if (!hero) throw new Error('Missing the built workbench image. Run npm run build.')
  return { template: () => template, heroImage: `/${hero}` }
}
