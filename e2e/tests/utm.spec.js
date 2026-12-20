// #40: UTM and source attribution survive the jump from mtcottages.com to
// stay.mtcottages.com and reach the body the stay form forwards to the Function
// (and from there the Logic App). Nothing is submitted: the stay host is routed
// to the checked-in form, and the forwarded body is read from the form itself.
const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("@playwright/test");

const formHtml = fs
  .readFileSync(path.join(__dirname, "../../infra/azure/apply-proxy/index.html"), "utf8")
  .replaceAll("__INLINE_SCRIPT_NONCE__", "e2e");

const serveStayForm = async (context) => {
  await context.route("https://stay.mtcottages.com/**", (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() !== "GET" || url.pathname.startsWith("/api/")) {
      return route.fulfill({ status: 202, body: "" });
    }
    return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: formHtml });
  });
  await context.route("https://challenges.cloudflare.com/**", (route) => route.abort());
};

const UTM = "utm_source=google&utm_medium=gbp&utm_campaign=spring-2027";

test("utm parameters on a marketing page ride every stay link", async ({ page, context }) => {
  await serveStayForm(context);
  await page.goto(`/?${UTM}&gclid=private-click-id`);
  const hrefs = await page.$$eval('a[href^="https://stay.mtcottages.com"]', (links) => links.map((link) => link.href));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) {
    const params = new URL(href).searchParams;
    expect(params.get("utm_source")).toBe("google");
    expect(params.get("utm_medium")).toBe("gbp");
    expect(params.get("utm_campaign")).toBe("spring-2027");
    expect(params.has("gclid")).toBe(false);
  }
});

test("the stay form forwards utm and src in the attribution field", async ({ page, context }) => {
  await serveStayForm(context);
  await page.goto(`https://stay.mtcottages.com/?${UTM}&src=home&email=ada%40example.com`);
  const body = await page.evaluate(() => {
    const form = document.querySelector("[data-application-form]");
    return new URLSearchParams(new FormData(form)).get("attribution");
  });
  expect(body).toBe(`${UTM}&src=home`);
});

test("a visit with no campaign forwards an empty attribution", async ({ page, context }) => {
  await serveStayForm(context);
  await page.goto("https://stay.mtcottages.com/");
  const value = await page.locator('[name="attribution"]').inputValue();
  expect(value).toBe("");
});
