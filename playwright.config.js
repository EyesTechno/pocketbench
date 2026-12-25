import { defineConfig, devices } from "@playwright/test";

const port = process.env.PORT || 8417;
const narrow = { width: 360, height: 740 };

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  use: { baseURL: `http://localhost:${port}`, locale: "en-US", serviceWorkers: "block" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "narrow", use: { ...devices["Desktop Chrome"], viewport: narrow } },
    { name: "firefox", use: { ...devices["Desktop Firefox"], viewport: narrow } },
    { name: "webkit", use: { ...devices["Desktop Safari"], viewport: narrow } },
  ],
  webServer: { command: `python3 -m http.server ${port}`, url: `http://localhost:${port}`, stderr: "ignore" },
});
