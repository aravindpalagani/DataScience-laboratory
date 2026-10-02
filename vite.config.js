import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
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
})
