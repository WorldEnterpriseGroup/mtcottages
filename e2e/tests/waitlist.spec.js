// #63: "Tell me when a home opens". The squeeze page (/waitlist.html), the call to
// action on pages with no availability, and the short waitlist mode of the stay form.
//
// The stay form is served from the checked-in infra/azure/apply-proxy/index.html
// through page routing, and every /api/ call is answered by the test, so nothing
// ever reaches the live stay host or the Logic App.
const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("@playwright/test");
const AxeBuilder = require("@axe-core/playwright").default;

const STAY = "https://stay.mtcottages.com/";
const formHtml = fs
  .readFileSync(path.join(__dirname, "../../infra/azure/apply-proxy/index.html"), "utf8")
  .replaceAll("__INLINE_SCRIPT_NONCE__", "e2e");

const SENSITIVE = ["employment", "monthlyBudget", "furnishedNeeds", "pets", "screeningConsent", "message", "homeSize", "occupants", "stayType", "duration", "termsAccepted"];

async function serveStayForm(context, posts) {
  await context.route("https://stay.mtcottages.com/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "POST" && url.pathname === "/api/apply") {
      posts.push(Object.fromEntries(new URLSearchParams(request.postData() || "")));
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, message: "ok" }) });
    }
    if (request.method() !== "GET" || url.pathname.startsWith("/api/")) return route.fulfill({ status: 202, body: "" });
    return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: formHtml });
  });
  await context.route("https://challenges.cloudflare.com/**", (route) => route.abort());
}

test.describe("the squeeze page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/waitlist.html");
  });

  test("has the SEO basics and says Marietta, Ohio", async ({ page }) => {
    const title = await page.title();
    expect(title.length).toBeLessThanOrEqual(60);
    expect(title).toContain("Tell me when a home opens");
    expect((await page.locator('meta[name="description"]').getAttribute("content")).length).toBeGreaterThan(50);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://mtcottages.com/waitlist.html");
    await expect(page.locator("main")).toContainText("Marietta, Ohio");
  });

  test("explains consent and the unsubscribe path before the form opens", async ({ page }) => {
    const main = page.locator("main");
    await expect(main).toContainText("Unsubscribe any time");
    await expect(main).toContainText("stay@mtcottages.com");
    await expect(main).toContainText("reply STOP");
    await expect(main).toContainText("What you are agreeing to");
    await expect(main).toContainText("No pets, budget, employer, health or payment details");
  });

  test("sends the visitor to the stay form in waitlist mode and links at least two homes", async ({ page }) => {
    const join = page.locator(`main a[href^="${STAY}?"][href*="intent=waitlist"]`).first();
    await expect(join).toBeVisible();
    expect(await join.getAttribute("href")).toContain("src=waitlist");
    const homeLinks = await page.locator('main a[href*="-cottage/"], main a[href*="/frederick/"]').evaluateAll((links) => new Set(links.map((link) => link.getAttribute("href"))).size);
    expect(homeLinks).toBeGreaterThanOrEqual(2);
  });

  test("is listed in the sitemap and in the Cottages menu", async ({ page, request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain("https://mtcottages.com/waitlist.html");
    await expect(page.locator('.primary-nav a[href="/waitlist.html"]').first()).toHaveCount(1);
  });

  test("has no axe violations", async ({ page }) => {
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});

test.describe("the no-availability call to action", () => {
  for (const pagePath of ["/available.html", "/marietta/frederick/index.html", "/living.html"]) {
    test(`${pagePath} offers the waitlist`, async ({ page }) => {
      await page.goto(pagePath);
      const cta = page.locator('a[href="/waitlist.html"]:visible', { hasText: "Tell me when a home opens" });
      expect(await cta.count()).toBeGreaterThanOrEqual(1);
    });
  }
});

test.describe("the stay form in waitlist mode", () => {
  let posts;
  test.beforeEach(async ({ context }) => {
    posts = [];
    await serveStayForm(context, posts);
  });

  test("shows only the short field set and no sensitive field", async ({ page }) => {
    await page.goto(`${STAY}?intent=waitlist&src=waitlist`);
    await expect(page.locator("h1")).toHaveText("Tell me when a home opens.");
    for (const name of ["firstName", "lastName", "email", "phone", "preferredLocation", "moveInDate", "audience", "stayLength", "waitlistConsent"]) {
      await expect(page.locator(`[name="${name}"]`), name).toBeVisible();
    }
    for (const name of SENSITIVE) {
      await expect(page.locator(`[name="${name}"]`), name).toBeHidden();
      await expect(page.locator(`[name="${name}"]`), name).toBeDisabled();
    }
    await expect(page.locator("textarea:visible")).toHaveCount(0);
    await expect(page.locator('[name="phone"]')).not.toHaveAttribute("required", "");
    await expect(page.locator('[name="waitlistConsent"]')).toHaveAttribute("required", "");
    await expect(page.locator("[data-waitlist-consent]")).toContainText("unsubscribe");
    await expect(page.locator("[data-waitlist-consent] a[href^='mailto:stay@mtcottages.com']")).toBeVisible();
  });

  test("will not send without consent, then sends only the allowed fields", async ({ page }) => {
    await page.goto(`${STAY}?intent=waitlist&src=available&audience=healthcare`);
    await page.fill('[name="firstName"]', "Ada");
    await page.fill('[name="lastName"]', "Lovelace");
    await page.fill('[name="email"]', "ada@example.com");
    await page.selectOption('[name="preferredLocation"]', "Marietta, OH");
    await page.fill('[name="moveInDate"]', "2027-02-01");
    // The human check is stubbed: the real widget is blocked in tests.
    await page.evaluate(() => {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = "cf-turnstile-response";
      input.value = "token";
      document.querySelector("[data-application-form]").append(input);
    });
    await page.click('button[type="submit"]');
    expect(posts, "no consent, nothing sent").toHaveLength(0);
    expect(await page.locator('[name="waitlistConsent"]').evaluate((input) => input.validity.valueMissing)).toBe(true);

    await page.check('[name="waitlistConsent"]');
    await page.click('button[type="submit"]');
    await expect(page.locator("[data-form-status]")).toContainText("you are on the waitlist");
    await expect(page.locator("[data-form-status]")).toContainText("unsubscribe");
    expect(posts).toHaveLength(1);
    const sent = posts[0];
    expect(sent.intent).toBe("waitlist");
    expect(sent.waitlistConsent).toBe("yes");
    expect(sent.email).toBe("ada@example.com");
    expect(sent.attribution).toContain("src=available");
    for (const name of SENSITIVE) expect(sent, name).not.toHaveProperty(name);
  });

  test("has no axe violations", async ({ page }) => {
    await page.goto(`${STAY}?intent=waitlist`);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });

  test("the ordinary inquiry form is unchanged", async ({ page }) => {
    await page.goto(STAY);
    await expect(page.locator("h1")).toHaveText("Find a cottage that feels like home.");
    // The optional details are folded away (#77); open them like a guest who shares more.
    await page.click("[data-form-more] > summary");
    for (const name of ["phone", "occupants", "duration", "stayType", "message", "termsAccepted"]) {
      await expect(page.locator(`[name="${name}"]`), name).toBeVisible();
      await expect(page.locator(`[name="${name}"]`), name).toBeEnabled();
    }
    await expect(page.locator('[name="waitlistConsent"]')).toBeHidden();
    await expect(page.locator('[name="intent"]')).toHaveValue("");
  });
});
