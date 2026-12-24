#!/usr/bin/env node
// Lighthouse gate for the home page and every home microsite.
// Runs Lighthouse (mobile emulation, the default) on the home page and on each
// microsite's overview, photo tour, location and resident guide page, and fails when a category drops below its threshold. The pages come
// from the built sitemap, so a new home is gated the day it ships.
// Run from the e2e folder so its dependencies resolve:
//   BASE_URL=https://mtcottages.com npm --prefix e2e run perf
// Chrome comes from CHROME_PATH, or from the Playwright Chromium install.
// LH_REPORT=<file> also writes every page's scores as JSON (CI keeps it as an artifact).
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { describeLoadFailure } from "./lib/lighthouse-load.mjs";
import { gatePages, missed } from "./lib/lighthouse-rounds.mjs";

const require = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), "../e2e/package.json"));
const lighthouse = (await import(require.resolve("lighthouse"))).default;
const chromeLauncher = await import(require.resolve("chrome-launcher"));

const base = (process.env.BASE_URL || "https://mtcottages.com").replace(/\/+$/, "");
const minimum = (name, fallback) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${name} must be a score between 0 and 1, got ${process.env[name]}`);
  return value;
};
const thresholds = {
  performance: minimum("LH_PERFORMANCE_MIN", 0.95),
  accessibility: minimum("LH_ACCESSIBILITY_MIN", 0.95),
  "best-practices": minimum("LH_BEST_PRACTICES_MIN", 0.95),
  seo: minimum("LH_SEO_MIN", 0.95),
};
// Best of five: a CPU-starved CI runner adds blocking time to a run (the same page scored 100 on a quiet runner
// and 0.94 on a starved one, #98). Attempts stop at the first pass, so a healthy runner pays for one. A page
// that misses only performance gets a second round after all other pages (#105, lib/lighthouse-rounds.mjs).
const attempts = Number(process.env.LH_ATTEMPTS || 5);

/**
 * The town landing (money) pages from Growth M1 (#24, #28) and the travel-nurse
 * hub with its hospital landings (#29, #33, #45), the corporate and crew hub (#34), the accessibility statement (#75) and the book-safely page (#62) are gated alongside the microsites.
 */
const townLandingPages = ["/parkersburg/index.html", "/marietta/index.html", "/ravenswood/index.html", "/travel-nurses/", "/travel-nurses/memorial-health-marietta/", "/travel-nurses/jackson-general/", "/corporate-housing/", "/corporate-housing/washington-works/", "/corporate-housing/constellium-ravenswood/", "/insurance-housing/", "/accessibility/", "/book-safely/"];

/** Microsite roots are the sitemap's two-level directory URLs with a tour page, e.g. /marietta/frederick/. */
async function micrositePages() {
  if (process.env.LH_PAGES) return process.env.LH_PAGES.split(",").map((page) => page.trim()).filter(Boolean);
  const sitemapUrl = `${base}/sitemap.xml`;
  let xml;
  try {
    const response = await fetch(sitemapUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    xml = await response.text();
  } catch (error) {
    throw new Error(`Could not read ${sitemapUrl} to find the microsites: ${error.message}`);
  }
  const paths = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname));
  // A two-level directory is a home microsite only when its tour page is listed
  // too: /travel-nurses/memorial-health-marietta/ and /guides/<slug>/ have the same shape but no tour.
  const roots = [...paths]
    .filter((pathname) => /^\/[a-z0-9-]+\/[a-z0-9-]+\/$/.test(pathname) && paths.has(`${pathname}tour.html`))
    .sort();
  if (roots.length === 0) throw new Error(`${sitemapUrl} lists no home microsites`);
  // Guides (#47): the index and every guide, since each carries charts and diagrams.
  const guidePages = [...paths].filter((pathname) => pathname === "/guides/" || /^\/guides\/[a-z0-9-]+\/$/.test(pathname)).sort();
  if (!guidePages.includes("/guides/")) throw new Error(`${sitemapUrl} does not list /guides/`);
  // The home page (#21) is the most visited page, so it is gated with the microsites.
  // The location page carries the drive-time chart and table (#25); the town
  // landing (money) pages are gated too (#24, #28). A home's resident guide is
  // gated whenever the sitemap lists it (#89).
  const homePages = (root) => [root, `${root}tour.html`, `${root}location.html`, ...(paths.has(`${root}guide.html`) ? [`${root}guide.html`] : [])];
  return ["/", ...roots.flatMap(homePages), ...townLandingPages, ...guidePages];
}

if (!process.env.CHROME_PATH) {
  try {
    const { chromium } = require("@playwright/test");
    process.env.CHROME_PATH = chromium.executablePath();
  } catch (error) {
    console.warn(`Playwright Chromium not found (${error.message}); chrome-launcher will look for a system Chrome.`);
  }
}

const pages = await micrositePages();
console.log(`Lighthouse gate: ${pages.length} pages, minimums ${JSON.stringify(thresholds)}`);
// --disable-dev-shm-usage: a CI Pod's small /dev/shm crashes Chrome's renderer (#97),
// the same flag launch-sequence's own Lighthouse job passes.
const chrome = await chromeLauncher.launch({ chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] });
const failures = [];
// Filled page by page, so a run that dies partway still writes what it measured.
const report = new Map();

function record(page, result, round, again) {
  const { scores, ...measured } = result;
  const earlier = report.get(page);
  const firstRound = earlier && { ...earlier };
  report.set(page, { page, ...scores, ...measured, pass: missed(scores, thresholds).length === 0, ...(round === 2 && { firstRound }) });
  print(page, result, round, again);
}

async function measure(route) {
  const url = `${base}${route}`;
  const result = await lighthouse(url, { port: chrome.port, output: "json", logLevel: "error", onlyCategories: Object.keys(thresholds) });
  if (!result?.lhr) throw new Error(`Lighthouse returned no result for ${url}`);
  if (result.lhr.runtimeError) throw new Error(describeLoadFailure(url, result));
  const scores = Object.fromEntries(Object.entries(result.lhr.categories).map(([id, category]) => [id, category.score]));
  const lcp = result.lhr.audits["largest-contentful-paint"]?.displayValue ?? "n/a";
  const cls = result.lhr.audits["cumulative-layout-shift"]?.displayValue ?? "n/a";
  // These two decide nothing. They tell a slow node (low benchmarkIndex) from a slow page in one read (#105).
  const tbtMs = result.lhr.audits["total-blocking-time"]?.numericValue ?? null;
  const benchmarkIndex = result.lhr.environment?.benchmarkIndex ?? null;
  // Name what moved when a page shifts, so a CLS regression is a one-run diagnosis.
  const shifted = result.lhr.audits["layout-shift-elements"]?.details?.items ?? [];
  if (Number.parseFloat(cls) > 0.05 && shifted.length > 0) {
    console.log(`  layout shift on ${route}: ${shifted.map((item) => `${item.node?.selector ?? "?"} (${(item.score ?? 0).toFixed(3)})`).join(", ")}`);
  }
  return { scores, lcp, cls, tbtMs, benchmarkIndex };
}

function print(route, { scores, lcp, cls, tbtMs, benchmarkIndex }, round, again) {
  const verdict = again ? "AGAIN" : missed(scores, thresholds).length ? "FAIL" : "PASS";
  const line = Object.entries(scores).map(([id, score]) => `${id} ${Math.round((score ?? 0) * 100)}`).join("  ");
  const tbt = tbtMs === null ? "n/a" : `${Math.round(tbtMs)} ms`;
  console.log(`${verdict} ${route}  ${line}  LCP ${lcp}  CLS ${cls}  TBT ${tbt}  benchmarkIndex ${benchmarkIndex ?? "n/a"}${round === 2 ? "  (second round)" : ""}`);
}

try {
  const rows = await gatePages({ pages, measure, thresholds, attempts, onResult: record });
  for (const { page, result, failed } of rows) {
    for (const id of failed) failures.push(`${base}${page} ${id} ${result.scores[id]} < ${thresholds[id]}`);
  }
} finally {
  await chrome.kill();
  if (process.env.LH_REPORT) {
    await writeFile(process.env.LH_REPORT, `${JSON.stringify({ base, thresholds, pages: [...report.values()] }, null, 2)}\n`);
    console.log(`Scores written to ${process.env.LH_REPORT}`);
  }
}
if (failures.length) {
  console.error(`\nLighthouse gate failed:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("\nLighthouse gate passed.");
