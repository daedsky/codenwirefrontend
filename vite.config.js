import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import { builtSite, siteConfig } from './server/config.js'
import { siteMiddleware } from './server/seo.js'

export default defineConfig(({ mode }) => {
  const config = siteConfig(loadEnv(mode, process.cwd(), ''))
  const proxy = {
    '/api/': { target: config.apiTarget, changeOrigin: true },
    '/media/': { target: config.apiTarget, changeOrigin: true },
  }

  return {
    build: { manifest: true },
    server: { proxy },
    preview: { proxy },
    plugins: [{
      name: 'codenwire-pages',
      configureServer(server) {
        server.middlewares.use(siteMiddleware({
          ...config,
          heroImage: '/src/assets/workbench.webp',
          template: async (url) => server.transformIndexHtml(
            url, await readFile(resolve(server.config.root, 'index.html'), 'utf8'),
          ),
        }))
      },
      async configurePreviewServer(server) {
        const directory = resolve(server.config.root, server.config.build.outDir)
        server.middlewares.use(siteMiddleware({ ...config, ...await builtSite(directory) }))
      },
    }],
  }
})
