// Playwright's test with a `request` fixture that retries dropped reads (#105).
// A spec that uses `request` imports test from here.
const base = require("@playwright/test");
const { retryReads } = require("./retry-reads");

const test = base.test.extend({
  request: async ({ request }, use) => {
    await use(retryReads(request));
  }
});

module.exports = { test, expect: base.expect };
