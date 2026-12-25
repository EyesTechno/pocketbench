import { defineConfig, devices } from "@playwright/test";

const port = process.env.PORT || 8417;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  use: { baseURL: `http://localhost:${port}`, locale: "en-US" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "narrow", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 } } },
  ],
  webServer: { command: `python3 -m http.server ${port}`, url: `http://localhost:${port}`, stderr: "ignore" },
});
