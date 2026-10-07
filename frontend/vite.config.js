import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: false,
    // Longer than Testing Library's 5 s wait (test/setup.js), so a failing
    // query reports what it could not find instead of a bare timeout.
    testTimeout: 15000,
  },
})
