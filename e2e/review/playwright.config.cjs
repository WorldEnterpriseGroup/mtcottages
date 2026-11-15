// Playwright checks for report/review.html (#10). Separate from the site suite: no baseURL,
// the tests open the generated file directly or through a throwaway in-process HTTP server.
const path = require("node:path");
const { defineConfig, devices } = require("@playwright/test");

const reportDir = path.resolve(__dirname, "..", "..", "report");

module.exports = defineConfig({
  testDir: __dirname,
  testMatch: /review-page\.spec\.cjs$/,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: [["list"], ["html", { outputFolder: path.join(reportDir, "review-tests"), open: "never" }]],
  outputDir: path.join(reportDir, "review-test-results"),
  use: { trace: "retain-on-failure", screenshot: "only-on-failure" },
  // Android Chrome and iPhone Safari, the two phones the page must work on (note 369549).
  projects: [
    { name: "android-chrome", use: { ...devices["Pixel 7"], browserName: "chromium" } },
    { name: "iphone-safari", use: { ...devices["iPhone 13"], browserName: "webkit" } },
  ],
});
