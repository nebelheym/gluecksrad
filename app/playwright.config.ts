import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  use: {
    baseURL: 'http://localhost:4173/gluecksrad/',
    launchOptions: { executablePath: process.env.PW_CHROMIUM },
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'projector', use: { viewport: { width: 1920, height: 1080 } } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/gluecksrad/',
    reuseExistingServer: true,
    // e2e builds talk to a fake sync Worker (tests/sync.spec.ts routes it)
    env: { VITE_SYNC_URL: 'https://sync.flinki.test' },
  },
});
