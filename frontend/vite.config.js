import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // The API serves /sitemap.xml and /robots.txt; in development the storefront forwards them.
  const apiOrigin = new URL(loadEnv(mode, process.cwd(), '').VITE_API_BASE_URL || 'http://localhost:5000/api').origin

  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: { '/sitemap.xml': apiOrigin, '/robots.txt': apiOrigin },
    },
    build: {
      rolldownOptions: {
        output: {
          // Libraries change less often than our code, so browsers keep this
          // file cached across releases.
          advancedChunks: {
            groups: [{ name: 'vendor', test: /node_modules/ }],
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/test/setup.js',
      css: false,
      // Longer than Testing Library's 5 s wait (test/setup.js), so a failing
      // query reports what it could not find instead of a bare timeout.
      testTimeout: 15000,
    },
  }
})
