import { defineConfig, devices } from '@playwright/test'

// a11y runs against the demo build. real.spec needs the docker compose stack on :3000.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  workers: 1,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
  projects: [
    { name: 'demo', testMatch: 'a11y.spec.ts', use: { baseURL: 'http://localhost:4173' } },
    { name: 'real', testMatch: 'real.spec.ts', use: { baseURL: process.env.BASE_URL ?? 'http://localhost:3000' } },
  ],
  webServer: {
    command: 'npx vite build --mode demo --outDir dist-demo && npx vite preview --mode demo --outDir dist-demo --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
