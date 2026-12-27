import { defineConfig, devices } from '@playwright/test';
import chrome from './playwright.config.ts';

// The same journeys in Safari's engine and in Firefox (tests/journeys/README.md, "The other browsers").
// The browsers run in Playwright's own container and are reached at BROWSERS_AT.
const safari = { ignoreHTTPSErrors: true };   // its bookings run over https, with a certificate made for the run (booking-system/)
const phone = { viewport: { width: 393, height: 660 }, deviceScaleFactor: 1 };
const laptop = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };

export default defineConfig({
  ...chrome,
  timeout: 120_000,
  use: { ...chrome.use, connectOptions: { wsEndpoint: process.env.BROWSERS_AT ?? 'ws://127.0.0.1:4540/' } },
  projects: [
    { name: 'safari-laptop', use: { ...devices['Desktop Safari'], ...laptop, ...safari } },
    { name: 'safari-phone', use: { ...devices['iPhone 15'], ...phone, ...safari } },
    { name: 'firefox-laptop', use: { ...devices['Desktop Firefox'], ...laptop } },
    // Playwright's Firefox can't imitate a phone's page scaling: a narrow window and a finger are as near as it comes
    { name: 'firefox-phone', use: { ...devices['Desktop Firefox'], ...phone, hasTouch: true } },
  ],
});
