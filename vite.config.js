import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { createContentWriteHandler } from './server/contentWrite.js'
import { createAssetUploadHandler, PROXY_MAX_BYTES } from './server/assetUpload.js'
import { createHackathonRegistrationHandler } from './server/hackathonRegistration.js'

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

/**
 * Serves /api/upload from the dev server.
 *
 * Same reasoning as the content endpoint: one implementation of the upload rules,
 * so what the suites exercise locally is the code that runs in production.
 */
function assetUploadEndpoint(env) {
  const handleAssetUpload = createAssetUploadHandler({
    remoteAddress: (req) => req.socket?.remoteAddress || 'unknown',
  })

  const readBody = async (req, limit) => {
    const chunks = []
    let total = 0
    for await (const chunk of req) {
      total += chunk.length
      if (total > limit) return { tooLarge: true, buffer: null }
      chunks.push(chunk)
    }
    return { tooLarge: false, buffer: Buffer.concat(chunks) }
  }

  return {
    name: 'asset-upload-endpoint',
    apply: 'serve',
    configureServer(server) {
      const url = new URL(server.config.base || '/', 'http://localhost')
      const handle = async (req, res, next) => {
        const parsed = new URL(req.url, 'http://localhost')
        if (parsed.pathname !== '/api/upload' && parsed.pathname !== '/api/upload/blob') return next()

        const query = Object.fromEntries(parsed.searchParams.entries())

        let bodyText = ''
        let bodyBuffer = null

        if (req.method === 'PUT') {
          const read = await readBody(req, PROXY_MAX_BYTES + 1024)
          if (read.tooLarge) {
            res.statusCode = 413
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify({
              error: 'too_large_for_proxy',
              message: 'That file is too large to send through the server.',
            }))
            return
          }
          bodyBuffer = read.buffer
        } else if (req.method === 'POST' && query.path === undefined) {
          bodyText = (await readBody(req, 64 * 1024)).buffer.toString('utf8')
        }

        const result = await handleAssetUpload({
          method: req.method,
          headers: req.headers,
          query,
          bodyText,
          bodyBuffer,
          env,
        })

        res.statusCode = result.status
        res.setHeader('content-type', 'application/json')
        res.setHeader('cache-control', 'no-store')
        res.end(JSON.stringify(result.body))
      }

      server.middlewares.use(handle)
      void url
    },
  }
}

/**
 * Serves one of the small JSON endpoints from the dev server.
 *
 * Hackathon registration has exactly one implementation in server/, wrapped by
 * Vercel in production and by this plugin locally. Only the adapter differs.
 */
function jsonEndpointPlugin(mount, route, handler, env) {
  return {
    name: `json-endpoint-${mount.replace(/\W+/g, '-')}`,
    apply: 'serve',
    configureServer(server) {
      /*
       * Mounted at the root, not at `mount`: Connect strips a mount prefix from
       * req.url, so `use('/api/content', …)` would compare '/api/content'
       * against a stripped '/'. Matching the whole path here keeps the adapter
       * identical in development and production.
       */
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || ''
        const pathname = url.split('?')[0]
        if (pathname !== route) return next()

        let bodyText = ''
        if (req.method === 'POST' || req.method === 'PUT') {
          const chunks = []
          let size = 0
          for await (const chunk of req) {
            size += chunk.length
            if (size > 64 * 1024) {
              res.statusCode = 413
              res.setHeader('content-type', 'application/json')
              res.end(JSON.stringify({ error: 'too_large', message: 'That request is too large.' }))
              return
            }
            chunks.push(chunk)
          }
          bodyText = Buffer.concat(chunks).toString('utf8')
        }

        const result = await handler({
          method: req.method,
          url,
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
  /*
   * `loadEnv` reads the .env files. NODE_ENV is added explicitly because the
   * registration list is local-development-only: in a production deployment the
   * private records must not be readable by an unauthenticated browser.
   */
  const env = {
    ...loadEnv(mode, process.cwd(), ''),
    NODE_ENV: process.env.NODE_ENV || mode,
  }

  return {
    plugins: [
      react(),
      contentWriteEndpoint(env),
      assetUploadEndpoint(env),
      jsonEndpointPlugin(
        '/api/hackathon-registration',
        '/api/hackathon-registration',
        createHackathonRegistrationHandler({
          remoteAddress: (req) => req.socket?.remoteAddress || 'unknown',
        }),
        env,
      ),
    ],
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