const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("@playwright/test");

// The monthly-cost estimator on /stays/monthly/ (#78). Figures come from
// src/data/terms.json: only a "confirmed" monthly rate is multiplied into an
// estimate, every other home says it has no confirmed rate, and the form opens
// the stay form with the home and stay length with or without JavaScript.
const HUB = "/stays/monthly/";
const STAY = "https://stay.mtcottages.com/";
const terms = JSON.parse(fs.readFileSync(path.join(__dirname, "../../src/data/terms.json"), "utf8")).homes;
const confirmed = Object.entries(terms).filter(([, entry]) => entry.monthlyRate.status === "confirmed");
const unconfirmed = Object.entries(terms).filter(([, entry]) => entry.monthlyRate.status !== "confirmed");
const dollars = (value) => `$${value.toLocaleString("en-US")}`;

test("the estimator multiplies only owner-confirmed rates", async ({ page }) => {
  expect(confirmed.length).toBeGreaterThan(0);
  await page.goto(HUB);
  const result = page.locator("[data-estimate-result]");
  for (const [id, entry] of confirmed) {
    await page.locator("[data-estimate-home]").selectOption(id);
    for (const months of [1, 3, 12]) {
      await page.locator("[data-estimate-length]").selectOption({ label: months === 1 ? "1 month" : `${months} months` });
      const rate = Number(entry.monthlyRate.value);
      await expect(result).toContainText(`${dollars(rate)} a month for ${months === 1 ? "1 month" : `${months} months`} is about ${dollars(rate * months)}, utilities included.`);
    }
  }
});

test("a home without a confirmed rate shows no estimate", async ({ page }) => {
  await page.goto(HUB);
  const result = page.locator("[data-estimate-result]");
  for (const [id] of unconfirmed) {
    await page.locator("[data-estimate-home]").selectOption(id);
    await expect(result).toContainText("has no confirmed monthly rate yet, so there is no estimate");
    expect(await result.textContent()).not.toContain("$");
  }
});

for (const javaScriptEnabled of [true, false]) {
  test(`the estimator opens the stay form with the home and stay length (JavaScript ${javaScriptEnabled ? "on" : "off"})`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, javaScriptEnabled });
    const page = await context.newPage();
    await page.route(`${STAY}**`, (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>stay form</title>" }));
    await page.goto(HUB);
    const [id] = confirmed[0];
    await page.locator("[data-estimate-home]").selectOption(id);
    await page.locator("[data-estimate-length]").selectOption({ label: "6 months" });
    await Promise.all([page.waitForURL(`${STAY}**`), page.locator("[data-estimate] button[type=submit]").click()]);
    const url = new URL(page.url());
    expect(url.searchParams.get("property")).toBe(id);
    expect(url.searchParams.get("duration")).toBe("Three to twelve months");
    expect(url.searchParams.get("src")).toBe("stays-monthly");
    await context.close();
  });
}
