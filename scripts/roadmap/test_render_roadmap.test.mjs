// Tests for render_roadmap.mjs. Run: node --test scripts/roadmap/
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as rr from "./render_roadmap.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(HERE, "fixtures");
const load = async (name) => JSON.parse(await readFile(join(FIXTURES, name), "utf8"));
const NOW = new Date(Date.UTC(2026, 10, 15));

// ---- RICE

test("parses the hidden RICE line", () => {
  const rice = rr.parseRice("text\n<!-- rice: reach=400 impact=2 confidence=0.8 effort=2 -->");
  assert.ok(rice);
  assert.ok(Math.abs(rice.score - 320) < 1e-9);
  assert.equal(rice.band, "high");
});

test("bands", () => {
  assert.equal(new rr.Rice(100, 1, 0.5, 1).band, "mid");
  assert.equal(new rr.Rice(10, 1, 0.5, 1).band, "low");
  assert.equal(new rr.Rice(100, 1, 1.0, 1).band, "high");
});

test("missing line is null", () => {
  assert.equal(rr.parseRice("no rice here"), null);
  assert.equal(rr.parseRice(null), null);
});

test("zero effort is an error", () => {
  assert.throws(() => new rr.Rice(1, 1, 1, 0).score, rr.RoadmapError);
});

test("unreadable RICE number is an error", () => {
  assert.throws(() => rr.parseRice("<!-- rice: reach=1.2.3 impact=1 confidence=1 effort=1 -->"), rr.RoadmapError);
});

// ---- grouping and render

test("grouping and order", async () => {
  const epics = rr.groupByEpic(await load("issues.json"), await load("epics.json"));
  assert.deepEqual(epics.map((e) => e.title), ["Growth: Conversion funnels", "Growth: Measurement", rr.NO_EPIC]);
  assert.equal(epics[0].kpi, "qualified inquiries per month");
  assert.equal(epics[0].items[0].workflow, "ready");
});

test("title score fallback", async () => {
  const epics = rr.groupByEpic(await load("issues.json"), await load("epics.json"));
  const funnels = epics[0];
  assert.deepEqual(funnels.items.map((i) => i.iid), [101, 104]);
  assert.equal(funnels.items[1].rice, null);
  assert.equal(funnels.items[1].score, 120);
  assert.ok(Math.abs(funnels.totalScore - 440) < 1e-9);
  assert.equal(epics[epics.length - 1].items[0].score, null);
});

test("html is escaped and complete", async () => {
  const epics = rr.groupByEpic(await load("issues.json"), await load("epics.json"));
  const page = rr.render(epics, NOW, null);
  assert.ok(page.includes("Top 10 by RICE"));
  assert.ok(page.includes("&lt;script&gt; &amp; escaping"));
  assert.ok(!page.includes("<script>"));
  assert.ok(page.includes('content="width=device-width,initial-scale=1"'));
  assert.ok(page.includes(">320<"));
});

// ---- metrics block

test("snapshot numbers come from the stats model", async () => {
  const epics = rr.groupByEpic(await load("issues.json"), await load("epics.json"));
  const stats = rr.parseStats(await load("stats.json"));
  assert.ok(stats);
  const page = rr.render(epics, NOW, stats);
  assert.ok(page.includes("Last 7 days"));
  assert.ok(page.includes("<b>412</b>"), "visits");
  assert.ok(page.includes("<b>37</b>"), "CTA clicks");
  assert.ok(page.includes("<b>6</b>"), "inquiries");
  assert.ok(page.indexOf("healthcare") < page.indexOf("travel-nurse"));
  assert.ok(!page.includes("no data"));
});

test("metrics block says no data when the API is unreachable", async () => {
  const unreachable = async () => { throw new TypeError("fetch failed"); };
  const stats = await rr.loadStats({ key: "k", fetchImpl: unreachable });
  assert.equal(stats, null);
  const epics = rr.groupByEpic(await load("issues.json"), await load("epics.json"));
  assert.ok(rr.render(epics, NOW, stats).includes("no data"));
});

test("metrics block says no data on HTTP error, bad JSON or no key", async () => {
  const forbidden = async () => new Response("no", { status: 403 });
  assert.equal(await rr.loadStats({ key: "k", fetchImpl: forbidden }), null);
  const junk = async () => new Response("<html>", { status: 200 });
  assert.equal(await rr.loadStats({ key: "k", fetchImpl: junk }), null);
  let called = false;
  const spy = async () => { called = true; return new Response("{}"); };
  assert.equal(await rr.loadStats({ key: "", fetchImpl: spy }), null);
  assert.equal(called, false, "no key means no request");
});

test("the function key goes in a header, never in the URL", async () => {
  let seen = null;
  const capture = async (url, init) => { seen = { url: String(url), init }; return new Response(JSON.stringify(await load("stats.json"))); };
  const stats = await rr.loadStats({ key: "secret-key-value", fetchImpl: capture });
  assert.ok(stats);
  assert.ok(seen.url.includes("format=json") && seen.url.includes("days=7"));
  assert.ok(!seen.url.includes("secret-key-value"));
  assert.equal(seen.init.headers["x-functions-key"], "secret-key-value");
});

// ---- CLI

test("cli offline mode writes the page", async () => {
  const tmp = await mkdtemp(join(tmpdir(), "roadmap-"));
  const out = join(tmp, "r", "index.html");
  const code = await rr.main([
    "--issues", join(FIXTURES, "issues.json"),
    "--epics", join(FIXTURES, "epics.json"),
    "--out", out,
  ]);
  assert.equal(code, 0);
  assert.ok((await readFile(out, "utf8")).startsWith("<!doctype html>"));
});

test("min issues gate fails the job", async () => {
  const tmp = await mkdtemp(join(tmpdir(), "roadmap-"));
  const code = await rr.main([
    "--issues", join(FIXTURES, "issues.json"),
    "--epics", join(FIXTURES, "epics.json"),
    "--out", join(tmp, "x.html"),
    "--min-issues", "50",
  ]);
  assert.equal(code, 1);
});
