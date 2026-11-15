// Checks for report/review.html (#10, notes 369549 and 369556): answer two cards at phone width
// and assert the copied text, keep answers across a reload (also with storage blocked), reopen a saved filled copy, render
// fully with JavaScript off, load nothing from the network, and never embed a banned frame.
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { test, expect, devices } = require("@playwright/test");

// The phone this project emulates (Pixel 7 on Chromium, iPhone 13 on WebKit), as context options.
const phone = (testInfo) => devices[testInfo.project.name === "iphone-safari" ? "iPhone 13" : "Pixel 7"];

const reviewFile = process.env.REVIEW_HTML || path.resolve(__dirname, "..", "..", "report", "review.html");
const TOTAL = 30;
const HEADER = "Mt Cottages photo review (#10) · Suzanne Conejos";
const NOTE = "Second bath is off the bedroom";
// Phone screenshots of the page itself, kept in the job artifacts for review before posting.
const screensDir = path.resolve(path.dirname(reviewFile), "review-screens");
// WebKit cannot capture images over 32767 px, and this page is taller than that at 3x on an
// iPhone, so there the "full" shot covers the send section instead of the whole page.
const shoot = (page, testInfo, name, fullPage = false) => {
  const file = path.join(screensDir, `${testInfo.project.name}-${name}.png`);
  if (fullPage && testInfo.project.name === "iphone-safari") return page.locator(".send").screenshot({ path: file });
  return page.screenshot({ path: file, fullPage });
};

let server;
let origin;

test.beforeAll(async () => {
  if (!fs.existsSync(reviewFile)) throw new Error(`Build review.html first: ${reviewFile} is missing`);
  const body = fs.readFileSync(reviewFile);
  server = http.createServer((request, response) => {
    if (request.url === "/review.html") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(body);
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

function trackOutsideRequests(page, allowedOrigin) {
  const outside = [];
  page.on("request", (request) => {
    const url = request.url();
    if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("file:")) return;
    if (allowedOrigin && url.startsWith(`${allowedOrigin}/review.html`)) return;
    outside.push(url);
  });
  return outside;
}

async function expectNoSideways(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "page must not scroll sideways at phone width").toBeLessThanOrEqual(0);
}

test("answers two cards at phone width and copies them as chat lines", async ({ browser, browserName }, testInfo) => {
  const context = await browser.newContext({ ...phone(testInfo), acceptDownloads: true });
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  const page = await context.newPage();
  const outside = trackOutsideRequests(page, origin);

  await page.goto(`${origin}/review.html`);
  expect(page.viewportSize().width).toBeLessThanOrEqual(412);
  await expect(page.locator("h1")).toHaveText("Mt Cottages photo review");
  await expect(page.locator(".for")).toContainText("For Suzanne Conejos");
  await expect(page.locator(".how")).toContainText("How to answer");
  await expect(page.locator(".card[data-id]")).toHaveCount(TOTAL);
  await expect(page.locator("#progress")).toHaveText(`0 of ${TOTAL} answered`);
  await expect(page.locator("#copy")).toBeVisible();
  await expect(page.locator("#save")).toBeVisible();
  await expectNoSideways(page);
  await shoot(page, testInfo, "js-top");

  await page.locator("#q-B1 label.tile", { hasText: "photo-49" }).click();
  await page.locator('#q-B4 input[value="Two"]').check();
  await page.locator("#q-B4 textarea.note-input").fill(NOTE);
  await expect(page.locator("#progress")).toHaveText(`2 of ${TOTAL} answered`);

  const expected = [HEADER, "B1: photo-49", `B4: Two | note: ${NOTE}`].join("\n");
  await page.locator("#copy").click();
  await page.locator("#q-B1").scrollIntoViewIfNeeded();
  await shoot(page, testInfo, "js-answered-b1");
  await expect(page.locator("#answers")).toHaveValue(expected);
  if (browserName === "chromium") {
    await expect(page.locator("#status")).toHaveText(/Copied 2 answers/);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
  } else {
    // WebKit has no scriptable clipboard permission; either path leaves the text ready to paste.
    await expect(page.locator("#status")).toHaveText(/Copied 2 answers|answers below are selected/);
  }

  await page.reload();
  await expect(page.locator("#progress")).toHaveText(`2 of ${TOTAL} answered`);
  await expect(page.locator('#q-B1 input[value="photo-49"]')).toBeChecked();
  await expect(page.locator("#q-B4 textarea.note-input")).toHaveValue(NOTE);

  const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#save").click()]);
  expect(download.suggestedFilename()).toMatch(/^mt-cottages-review-suzanne-conejos-\d{4}-\d{2}-\d{2}\.html$/);
  const saved = testInfo.outputPath("filled-copy.html");
  await download.saveAs(saved);
  expect(outside, "review.html must not load anything from the network").toEqual([]);
  await context.close();

  // A fresh browser profile: the answers must come from the saved file itself.
  const reopened = await browser.newContext({ ...phone(testInfo) });
  const copy = await reopened.newPage();
  await copy.goto(pathToFileURL(saved).href);
  await expect(copy.locator('#q-B1 input[value="photo-49"]')).toBeChecked();
  await expect(copy.locator('#q-B4 input[value="Two"]')).toBeChecked();
  await expect(copy.locator("#q-B4 textarea.note-input")).toHaveValue(NOTE);
  await expect(copy.locator("#progress")).toHaveText(`2 of ${TOTAL} answered`);
  await expect(copy.locator("#answers")).toHaveValue(expected);
  await shoot(copy, testInfo, "saved-copy-full", true);
  await reopened.close();
});

test("keeps answers across a reload where storage is blocked, and says '1 answer'", async ({ browser, browserName }, testInfo) => {
  const context = await browser.newContext({ ...phone(testInfo) });
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  // Mimic an in-app browser or private tab that refuses localStorage.
  await context.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() { throw new DOMException("The operation is insecure.", "SecurityError"); },
    });
  });
  const page = await context.newPage();
  const outside = trackOutsideRequests(page, origin);
  await page.goto(`${origin}/review.html`);
  await expect(page.locator("#storage-warning")).toBeVisible();
  await expect(page.locator("#storage-warning")).toContainText("Copy my answers");

  await page.locator('#q-B4 input[value="Two"]').check();
  await page.locator("#q-B4 textarea.note-input").fill(NOTE);
  await expect(page.locator("#progress")).toHaveText(`1 of ${TOTAL} answered`);
  await page.locator("#copy").click();
  if (browserName === "chromium") await expect(page.locator("#status")).toHaveText("Copied 1 answer. Paste it into the Tao Precision chat.");
  else await expect(page.locator("#status")).toHaveText(/^Copied 1 answer\. Paste it |answers below are selected/);
  await shoot(page, testInfo, "no-storage-answered");

  await page.reload();
  await expect(page.locator("#progress")).toHaveText(`1 of ${TOTAL} answered`);
  await expect(page.locator('#q-B4 input[value="Two"]')).toBeChecked();
  await expect(page.locator("#q-B4 textarea.note-input")).toHaveValue(NOTE);
  await expect(page.locator("#storage-warning")).toBeVisible();
  expect(outside).toEqual([]);
  await context.close();
});

test("works with JavaScript off: content, inputs and the copy box render", async ({ browser }, testInfo) => {
  const context = await browser.newContext({ ...phone(testInfo), javaScriptEnabled: false });
  const page = await context.newPage();
  const outside = trackOutsideRequests(page, null);
  await page.goto(pathToFileURL(reviewFile).href);

  await expect(page.locator(".how")).toBeVisible();
  await expect(page.locator(".how")).toContainText("reply in the chat with ID + choice");
  await expect(page.locator(".card[data-id]")).toHaveCount(TOTAL);
  await expect(page.locator(".card[data-id] input[type=radio]").first()).toBeVisible();
  expect(await page.locator(".card[data-id] input").count()).toBeGreaterThan(100);
  await expect(page.locator("#copy")).toBeHidden();
  await expect(page.locator("#save")).toBeHidden();
  await expect(page.locator("#progress")).toHaveText(`${TOTAL} questions`);

  const box = page.locator("#answers");
  await expect(box).toBeVisible();
  await expect(box).toHaveJSProperty("readOnly", true);
  const template = await box.inputValue();
  expect(template.startsWith("Mt Cottages photo review (#10) · name:")).toBe(true);
  expect(template).toContain("B1: photo-49 / photo-24 cropped / Reshoot the front");
  expect(template).toContain("M6: Looks right / Needs changes (see note)");

  const porch = page.locator('#q-B2 input[value="Add photo-45"]');
  await porch.check();
  await expect(porch).toBeChecked();

  const images = page.locator("img");
  const count = await images.count();
  expect(count).toBeGreaterThan(30);
  for (let i = 0; i < count; i += 1) {
    await expect(images.nth(i)).toHaveJSProperty("complete", true);
    expect(await images.nth(i).evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  }
  await expectNoSideways(page);
  await shoot(page, testInfo, "nojs-top");
  await shoot(page, testInfo, "nojs-full", true);
  expect(outside).toEqual([]);
  await context.close();
});

test("never embeds an address-revealing or maintenance frame", async () => {
  const html = fs.readFileSync(reviewFile, "utf8");
  const alts = [...html.matchAll(/<img [^>]*alt="([^"]*)"/g)].map((m) => m[1]);
  expect(alts.length).toBeGreaterThan(30);
  const banned = /photo-24\b|photo-448|photo-468|ext-2|photo-(?:52|54|62|107|09|48|77)\b/;
  expect(alts.filter((alt) => banned.test(alt))).toEqual([]);
  expect(html).toContain("Review only, not published");
  expect(html).not.toMatch(/https?:\/\/(?!mtcottages\.com)[a-z0-9.-]+\//i);
});
