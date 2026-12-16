const { defineConfig } = require('@playwright/test');

const PORT = Number(process.env.PA_TEST_PORT || 4321);
const baseURL = `http://127.0.0.1:${PORT}`;

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'Desktop', use: { viewport: { width: 1280, height: 720 } } },
    { name: 'Mobile 390px', use: { viewport: { width: 390, height: 844 }, isMobile: true } },
  ],
  webServer: {
    command: `node tests/server.js`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 30000,
    env: { PORT: String(PORT) },
  },
});
