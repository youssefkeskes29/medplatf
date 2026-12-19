import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { configDefaults } from 'vitest/config'

export default defineConfig(({ mode }) => {
  // Loaded without the VITE_ prefix filter, so API_KEY stays on the server side of the dev proxy.
  const env = loadEnv(mode, process.cwd(), '')
  const headers = { 'X-API-Key': env.API_KEY ?? 'dev-api-key' }

  return {
    plugins: [react(), tailwindcss()],
    build: { target: 'es2022' },
    server: {
      port: 5173,
      proxy: {
        '/api/appointments': { target: 'http://localhost:5000', headers },
        '/api': { target: 'http://localhost:8081', headers },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/test/setup.ts',
      exclude: [...configDefaults.exclude, 'e2e/**'],
    },
  }
})
