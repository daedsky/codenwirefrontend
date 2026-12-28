# Code & Wire frontend

Code & Wire is a public catalog of electronics and robotics projects with a private editor at `/admin`.

## Local development

1. Start the FastAPI backend in the sibling `codenwire` folder using its README. It serves the API on port 8000 by default.
2. Run `npm ci` and `npm run dev` in this folder.
3. Open the URL printed by Vite. For the editor, use the username and password configured on the backend.

Vite proxies `/api/` and `/media/` to `http://127.0.0.1:8000`. For a different development backend, set `CODENWIRE_PROXY_TARGET` in `.env.local`. Admin credentials are held in browser memory, so refreshing the admin page requires signing in again.

Formatted build steps and descriptions use versioned rich text in the API’s existing string fields. Older plain-text content still renders as text. The category editor counts formatting toward the backend’s 500-character description limit.

## Production

Build the frontend and run the Node server behind your public HTTPS origin.

```sh
npm ci
npm run build
SITE_URL=https://example.com npm start
```

Set `SITE_URL` to the public website origin. The server listens on `127.0.0.1:4173` by default. Set `HOST` and `PORT` if your hosting environment requires them. Route public requests to this server so guides return rendered HTML and proper HTTP statuses.

- **Same origin** — The Node server proxies `/api/` and `/media/` to FastAPI. Set `CODENWIRE_PROXY_TARGET` if FastAPI runs somewhere other than `http://127.0.0.1:8000`.
- **Separate origins** — Use frontend and API origins on the same site so the browser can send the reader session cookie. Set `VITE_API_ORIGIN` at build time and at server runtime, then include the exact frontend origin in the backend’s `CORS_ORIGINS`. Set `CODENWIRE_PROXY_TARGET` if the Node server should use a different internal API origin.

The server generates `/robots.txt` and `/sitemap.xml` from the configured origin and current published guides. The sitemap updates as guides are published or unpublished. Once the site is online, submit its sitemap in [Google Search Console](https://search.google.com/search-console).

Configure the admin username and password on the backend. The public catalog only shows published guides.
