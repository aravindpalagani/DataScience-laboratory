import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { createContentWriteHandler } from './server/contentWrite.js'

/**
 * Serves /api/content from the dev server.
 *
 * The point is that there is ONE implementation of the write rules, in
 * server/contentWrite.js. The Vercel function wraps it for production and this
 * plugin wraps it for development, so what the suites exercise locally is the code
 * that will run in production rather than a lookalike of it.
 *
 * The credentials come from `loadEnv(mode, root, '')` - the empty prefix is
 * deliberate, because it returns the un-prefixed variables too. Vite only exposes
 * `VITE_*` to the browser, so a service-role key read here stays on the server; the
 * build scan in verify-write-protection.mjs proves it.
 */
function contentWriteEndpoint(env) {
  const handleContentWrite = createContentWriteHandler({
    remoteAddress: (req) => req.socket?.remoteAddress || 'unknown',
  })

  return {
    name: 'content-write-endpoint',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/content', async (req, res, next) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ error: 'method_not_allowed', message: 'Use POST.' }))
          return
        }

        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        const bodyText = Buffer.concat(chunks).toString('utf8')

        const result = await handleContentWrite({
          method: req.method,
          headers: req.headers,
          bodyText,
          env,
        })

        res.statusCode = result.status
        res.setHeader('content-type', 'application/json')
        res.setHeader('cache-control', 'no-store')
        res.end(JSON.stringify(result.body))
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), contentWriteEndpoint(env)],
    server: {
      port: 5173,
      strictPort: false,
    },
    preview: {
      port: 4173,
    },
    build: {
      // Matches the browsers the lab machines realistically run.
      target: 'es2020',
      cssTarget: 'chrome90',
      outDir: 'dist',
      assetsDir: 'assets',
      // Keep small assets (icons, the logo) inlined to cut request count.
      assetsInlineLimit: 2048,
      reportCompressedSize: false,
      rollupOptions: {
        output: {
          // Split the framework out of the app chunk so a content-only change
          // does not invalidate ~150 kB of vendor JS in the browser cache.
          manualChunks: {
            vendor: ['react', 'react-dom', 'react-router-dom'],
          },
        },
      },
    },
  }
})