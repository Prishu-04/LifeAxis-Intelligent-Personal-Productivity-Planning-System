import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3197';
export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'compact', use: { viewport: { width: 1024, height: 768 } } },
    { name: 'tablet', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'small', use: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: 'next start --hostname 127.0.0.1 --port 3197',
    url: baseURL,
    reuseExistingServer: false,
  },
});
