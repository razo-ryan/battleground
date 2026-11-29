import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Dev only: serves the Vercel functions in api/ from the Vite dev server, so
// `npm run dev` runs the real verdict and image calls without `vercel dev`.
// Each /api/<name> request runs the default export of api/<name>.js with a
// small Vercel-style req/res (req.body parsed, res.status().json()). Files and
// folders starting with _ are never routed, just like on Vercel.
function vercelApiDev() {
  return {
    name: 'vercel-api-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        const notFound = () => {
          res.statusCode = 404
          res.end('Not found')
        }

        // Only /api/<name> routes; never serve the source files in api/
        // (prompts, schemas, helpers) to the browser, just like Vercel.
        const route = req.url.match(/^\/api\/([a-z0-9-]+)\/?(?:\?.*)?$/i)?.[1]
        if (!route) return notFound()

        let handler
        try {
          handler = (await server.ssrLoadModule(`/api/${route}.js`)).default
        } catch {
          return notFound()
        }

        let raw = ''
        for await (const chunk of req) raw += chunk
        try {
          req.body = raw ? JSON.parse(raw) : undefined
        } catch {
          req.body = undefined
        }

        res.status = (code) => {
          res.statusCode = code
          return res
        }
        res.json = (body) => {
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
          return res
        }

        try {
          await handler(req, res)
        } catch (error) {
          console.error(`/api/${route} crashed:`, error)
          if (!res.headersSent) res.status(500).json({ error: 'Server error' })
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Server-side keys for the dev API above (the KV_* pair is optional: without
  // it, the rate limit uses an in-memory store). Copied into the Node process only,
  // never into the browser bundle (Vite exposes only VITE_* variables).
  const env = loadEnv(mode, process.cwd(), '')
  for (const key of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'KV_REST_API_URL', 'KV_REST_API_TOKEN']) {
    if (env[key] && !process.env[key]) process.env[key] = env[key]
  }

  return {
    plugins: [react(), vercelApiDev()],
  }
})
