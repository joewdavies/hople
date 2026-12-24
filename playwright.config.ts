import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4372);
const url = `http://localhost:${port}/hople/`;

// The smallest phone. Set PW_CHANNEL=msedge to use an installed browser.
export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Pixel 7'],
    viewport: { width: 360, height: 640 },
    channel: process.env.PW_CHANNEL,
    baseURL: url,
    locale: 'en-GB',
    timezoneId: 'Europe/Madrid',
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run preview -- --port ${port} --strictPort`,
    url,
    reuseExistingServer: !process.env.CI,
  },
});
