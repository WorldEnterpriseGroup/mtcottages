const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  // The suite runs only in CI pods, on runners shared with other merge requests, where a page load
  // can take tens of seconds. One budget for every run: it used to hang on process.env.CI, which the
  // e2e:site-live pod does not set, so the live run got half the time of site-check and timed out.
  // Real hangs still fail, just later.
  timeout: 90_000,
  expect: {
    timeout: 10_000
  },
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }]
  ],
  use: {
    baseURL: process.env.BASE_URL || "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure"
  }
});
