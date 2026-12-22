import { defineConfig, devices } from '@playwright/test';

// `npm run journeys`: the finished website walked like a visitor, on a laptop and on a phone (tests/journeys/README.md).
// The website is built and started here; one that already answers on the port is used as it stands.
const port = Number(process.env.JOURNEYS_PORT ?? 4530);
const site = `http://localhost:${port}`;

export default defineConfig({
  testDir: 'tests/journeys',
  globalSetup: './tests/journeys/booking-system/docker.ts',
  outputDir: 'test-results',
  fullyParallel: true,
  retries: 0,
  workers: Number(process.env.JOURNEYS_WORKERS ?? 4),
  timeout: 60_000,
  expect: { timeout: 8_000 },
  reporter: [['list', { printSteps: false }]],
  use: { baseURL: site, trace: 'off', locale: 'en-IN', timezoneId: 'Asia/Kolkata' },
  projects: [
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } } },
    // the visible part of a Pixel's browser
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 393, height: 660 }, deviceScaleFactor: 1 } },
  ],
  webServer: {
    command: 'npm run build && node dist/server/entry.mjs',
    env: { MEASURE: '1', HOST: '127.0.0.1', PORT: String(port) },
    url: site,
    reuseExistingServer: true,
    timeout: 10 * 60_000,
  },
});
