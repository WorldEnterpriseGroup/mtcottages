#!/usr/bin/env node
// Render the Mt Cottages growth roadmap: open issues ranked by RICE, by epic,
// with a last-7-days metrics block from the analytics API.
//
// The page is a single static HTML file the CEO can read on a phone. CI runs it
// (job `roadmap` in .gitlab-ci.yml) and keeps the output as a job artifact.
//
// Live mode reads the GitLab API with a read_api token from ROADMAP_API_TOKEN and
// the stats API with ANALYTICS_FUNCTION_KEY (a masked CI variable, never printed):
//
//     node scripts/roadmap/render_roadmap.mjs --out roadmap/index.html
//
// Offline mode renders saved API responses, which is how the merge-request
// pipeline tests the renderer without a token. With no key the metrics block
// reads "no data":
//
//     node scripts/roadmap/render_roadmap.mjs \
//         --issues scripts/roadmap/fixtures/issues.json --epics scripts/roadmap/fixtures/epics.json --out roadmap/index.html
//
// RICE comes from a machine line each growth issue carries in its description:
//
//     <!-- rice: reach=400 impact=2 confidence=0.8 effort=2 -->
//
// score = reach * impact * confidence / effort, recomputed here rather than
// trusted from a typed number. Port of the former Python renderer; design in
// docs/marketing/roadmap-renderer-ts-design.md.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RICE_RE = /<!--\s*rice:\s*reach=([\d.]+)\s+impact=([\d.]+)\s+confidence=([\d.]+)\s+effort=([\d.]+)\s*-->/i;
// Fallback for issues filed outside the growth template: "... (RICE 120)".
const TITLE_RICE_RE = /\(RICE\s+(\d+(?:\.\d+)?)\)/i;
const KPI_RE = /^\s*\*\*KPI:?\*\*:?\s*(.+)$/m;
export const EPIC_LABEL = "mtc-growth";
export const WORKFLOW_ORDER = ["doing", "review", "ready", "backlog", "todo", "done"];
export const NO_EPIC = "No epic yet";
export const DEFAULT_STATS_BASE = "https://stay.mtcottages.com";
export const STATS_DAYS = 7;
export const NO_DATA = "no data";

export class RoadmapError extends Error {}

export class Rice {
  constructor(reach, impact, confidence, effort) {
    this.reach = reach;
    this.impact = impact;
    this.confidence = confidence;
    this.effort = effort;
  }
  get score() {
    if (this.effort <= 0) throw new RoadmapError("RICE effort must be greater than zero");
    return (this.reach * this.impact * this.confidence) / this.effort;
  }
  get band() {
    return bandOf(this.score);
  }
}

export function bandOf(score) {
  if (score >= 100) return "high";
  if (score >= 30) return "mid";
  return "low";
}

export function parseRice(description) {
  if (!description) return null;
  const m = RICE_RE.exec(description);
  if (!m) return null;
  const [reach, impact, confidence, effort] = [m[1], m[2], m[3], m[4]].map(Number);
  if ([reach, impact, confidence, effort].some(Number.isNaN)) {
    throw new RoadmapError("unreadable RICE line: " + m[0]);
  }
  return new Rice(reach, impact, confidence, effort);
}

export function workflowOf(labels) {
  for (const label of labels) {
    if (label.startsWith("workflow::")) return label.split("::", 2)[1];
  }
  return "backlog";
}

export function toItem(raw) {
  const labels = (raw.labels || []).map(String);
  const milestone = raw.milestone || {};
  const titleMatch = TITLE_RICE_RE.exec(String(raw.title ?? ""));
  const rice = parseRice(raw.description);
  const titleScore = titleMatch ? Number(titleMatch[1]) : null;
  return {
    iid: Number(raw.iid),
    title: String(raw.title ?? ""),
    url: String(raw.web_url ?? ""),
    rice,
    titleScore,
    score: rice ? rice.score : titleScore,
    workflow: workflowOf(labels),
    milestone: String(milestone.title || "No milestone"),
    milestoneDue: String(milestone.due_date || ""),
    assignees: (raw.assignees || []).map((a) => String(a.username ?? "")),
    labels,
  };
}

export function itemScore(item) {
  return item.score;
}

function scoreOf(item) {
  const s = itemScore(item);
  return s === null ? -1 : s;
}

export function totalScore(epic) {
  return epic.items.reduce((sum, i) => sum + (itemScore(i) ?? 0), 0);
}

export function groupByEpic(issues, epics) {
  const byTitle = new Map();
  for (const raw of epics) {
    const kpiMatch = KPI_RE.exec(String(raw.description || ""));
    const title = String(raw.title);
    byTitle.set(title, { title, url: String(raw.web_url ?? ""), kpi: kpiMatch ? kpiMatch[1].trim() : "", items: [] });
  }
  for (const raw of issues) {
    const item = toItem(raw);
    const epicRaw = raw.epic || {};
    const title = String(epicRaw.title || NO_EPIC);
    if (!byTitle.has(title)) {
      let url = String(epicRaw.web_url || epicRaw.url || "");
      if (url.startsWith("/")) {
        url = (process.env.CI_SERVER_URL || "https://git.developerdojo.org").replace(/\/+$/, "") + url;
      }
      byTitle.set(title, { title, url, kpi: "", items: [] });
    }
    byTitle.get(title).items.push(item);
  }
  for (const epic of byTitle.values()) {
    epic.items.sort((a, b) => scoreOf(b) - scoreOf(a) || a.iid - b.iid);
    epic.totalScore = totalScore(epic);
  }
  const ordered = [...byTitle.values()].sort((a, b) => {
    const aNo = a.title === NO_EPIC ? 1 : 0;
    const bNo = b.title === NO_EPIC ? 1 : 0;
    return aNo - bNo || b.totalScore - a.totalScore || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
  });
  return ordered.filter((e) => e.items.length > 0 || e.title !== NO_EPIC);
}

// ------------------------------------------------------------------ stats

// Validates the dashboard JSON (infra/azure/apply-proxy/analytics.py summarise()).
// Anything that is not that shape is "no data", never a partial page.
export function parseStats(json) {
  if (!json || typeof json !== "object") return null;
  const totals = json.totals;
  if (!totals || typeof totals !== "object") return null;
  if (!Array.isArray(json.funnel_by_audience)) return null;
  return {
    visits: Number(totals.pageview) || 0,
    ctaClicks: Number(totals.cta_click) || 0,
    inquiries: Number(totals.form_submit) || 0,
    byAudience: json.funnel_by_audience.map((row) => ({
      key: String(row.key ?? "(none)"),
      inquiries: Number(row.form_submit) || 0,
    })),
  };
}

// Reads the last-7-days snapshot. Any failure (no key, network error, timeout,
// non-200, bad JSON, wrong shape) resolves to null, which the page shows as "no data".
// The key travels in a header so it never lands in a URL, log or error message.
export async function loadStats({ key, base = DEFAULT_STATS_BASE, fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  if (!key) return null;
  const url = base.replace(/\/+$/, "") + "/api/stats?format=json&days=" + STATS_DAYS;
  try {
    const res = await fetchImpl(url, {
      headers: { "x-functions-key": key, accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return parseStats(await res.json());
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------- render

const CSS = `
:root{--bg:#f7f3ec;--card:#fffdf9;--ink:#1f2933;--muted:#5b6672;--line:#e3dccf;
--river:#1d4e6e;--brick:#a8442f;--high:#1f7a4d;--mid:#9a6a00;--low:#6b7280;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#12171c;--card:#1a2128;--ink:#e8edf1;
--muted:#a3adb7;--line:#2c353e;--river:#7fb6da;--brick:#e58a74;--high:#5cc28d;--mid:#e0b54a;
--low:#9aa3ad;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);
font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:860px;margin:0 auto;padding:20px 16px 48px}
h1{font:600 1.6rem/1.2 Georgia,"Times New Roman",serif;color:var(--river);margin:0 0 4px}
h2{font:600 1.2rem/1.3 Georgia,"Times New Roman",serif;margin:0}
.meta{color:var(--muted);font-size:.9rem;margin:0 0 20px}
section{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin:0 0 16px}
.kpi{color:var(--muted);font-size:.9rem;margin:4px 0 12px}
ol{list-style:none;margin:0;padding:0}li{border-top:1px solid var(--line);padding:10px 0}
li:first-child{border-top:0}a{color:var(--river)}
.row{display:flex;gap:10px;align-items:baseline}
.score{flex:0 0 auto;min-width:3.6em;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
.high{color:var(--high)}.mid{color:var(--mid)}.low{color:var(--low)}
.t{flex:1 1 auto}.chips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 0 4.2em}
.chip{font-size:.75rem;border:1px solid var(--line);border-radius:999px;padding:1px 8px;color:var(--muted)}
.chip.ready{border-color:var(--high);color:var(--high)}.chip.doing,.chip.review{border-color:var(--brick);color:var(--brick)}
.top li .t{font-weight:600}
.stats{display:flex;gap:24px;flex-wrap:wrap;margin:8px 0 12px;padding:0}
.stats b{display:block;font-size:1.6rem;color:var(--river);font-variant-numeric:tabular-nums}
.stats span{color:var(--muted);font-size:.85rem}
`;

export function esc(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function fmtScore(item) {
  const score = itemScore(item);
  if (score === null) return '<span class="score low" title="No RICE line in the description">?</span>';
  return '<span class="score ' + bandOf(score) + '">' + Math.round(score) + "</span>";
}

function fmtReachEffort(n) {
  return String(n);
}

function renderItem(item, showEpic = "") {
  const chips = ['<span class="chip ' + esc(item.workflow) + '">' + esc(item.workflow) + "</span>"];
  chips.push(
    '<span class="chip">' + esc(item.milestone) +
      (item.milestoneDue ? " · due " + esc(item.milestoneDue) : "") + "</span>",
  );
  if (showEpic) chips.push('<span class="chip">' + esc(showEpic) + "</span>");
  if (item.assignees.length) chips.push('<span class="chip">@' + esc(item.assignees.join(", @")) + "</span>");
  if (item.rice) {
    const r = item.rice;
    chips.push(
      '<span class="chip">R ' + fmtReachEffort(r.reach) + " · I " + fmtReachEffort(r.impact) +
        " · C " + Math.round(r.confidence * 100) + "% · E " + fmtReachEffort(r.effort) + "</span>",
    );
  }
  return (
    '<li><div class="row">' + fmtScore(item) + '<span class="t"><a href="' + esc(item.url) + '">#' + item.iid +
    "</a> " + esc(item.title) + '</span></div><div class="chips">' + chips.join("") + "</div></li>"
  );
}

function renderMetrics(stats) {
  const head = '<section class="metrics"><h2>Last ' + STATS_DAYS + " days</h2>";
  if (!stats) return head + '<p class="kpi">' + NO_DATA + "</p></section>";
  const rows = stats.byAudience.length
    ? "<ol>" + stats.byAudience.map((r) =>
        '<li><div class="row"><span class="t">' + esc(r.key) + '</span><span class="score">' + r.inquiries + "</span></div></li>",
      ).join("") + "</ol>"
    : '<p class="kpi">no inquiries by audience yet</p>';
  return (
    head +
    '<div class="stats"><div><b>' + stats.visits + "</b><span>visits</span></div>" +
    "<div><b>" + stats.ctaClicks + "</b><span>inquiry clicks</span></div>" +
    "<div><b>" + stats.inquiries + "</b><span>inquiries</span></div></div>" +
    '<p class="kpi">Inquiries by audience</p>' + rows + "</section>"
  );
}

function fmtUtc(date) {
  const iso = date.toISOString(); // 2026-12-11T01:02:03.000Z
  return iso.slice(0, 10) + " " + iso.slice(11, 16) + " UTC";
}

export function render(epics, generated, stats = null) {
  const allItems = [];
  for (const e of epics) for (const i of e.items) allItems.push([e.title, i]);
  const scored = allItems.filter((p) => itemScore(p[1]) !== null).sort((a, b) => scoreOf(b[1]) - scoreOf(a[1]));
  const counts = new Map();
  for (const [, item] of allItems) counts.set(item.workflow, (counts.get(item.workflow) || 0) + 1);
  const countText = WORKFLOW_ORDER.filter((w) => counts.has(w)).map((w) => counts.get(w) + " " + w).join(" · ");
  const parts = [
    '<!doctype html><html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="robots" content="noindex">',
    "<title>Mt Cottages growth roadmap</title>",
    "<style>" + CSS + "</style></head><body><main>",
    "<h1>Mt Cottages growth roadmap</h1>",
    '<p class="meta">' + allItems.length + " open issues · " + esc(countText) + " · rendered " +
      fmtUtc(generated) + " · score = reach × impact × confidence ÷ effort</p>",
    renderMetrics(stats),
    '<section class="top"><h2>Top 10 by RICE</h2><ol>',
  ];
  for (const [title, item] of scored.slice(0, 10)) parts.push(renderItem(item, title));
  parts.push("</ol></section>");
  for (const epic of epics) {
    const heading = epic.url
      ? '<a href="' + esc(epic.url) + '">' + esc(epic.title) + "</a>"
      : esc(epic.title);
    parts.push("<section><h2>" + heading + "</h2>");
    parts.push(
      '<p class="kpi">' + epic.items.length + " open · total RICE " + Math.round(epic.totalScore) +
        (epic.kpi ? " · KPI: " + esc(epic.kpi) : "") + "</p>",
    );
    if (epic.items.length) parts.push("<ol>" + epic.items.map((i) => renderItem(i)).join("") + "</ol>");
    parts.push("</section>");
  }
  parts.push("</main></body></html>\n");
  return parts.join("");
}

// -------------------------------------------------------------------- CLI

async function loadFile(path) {
  let data;
  try {
    data = JSON.parse(await readFile(path, "utf8"));
  } catch (exc) {
    throw new RoadmapError(path + " is not readable JSON: " + exc.message);
  }
  if (!Array.isArray(data)) throw new RoadmapError(path + " must hold a JSON list");
  return data;
}

async function apiGetAll(base, path, token, params) {
  const results = [];
  let page = 1;
  for (;;) {
    const query = new URLSearchParams({ ...params, per_page: "100", page: String(page) });
    let res;
    try {
      res = await fetch(base + "/" + path + "?" + query, { headers: { "PRIVATE-TOKEN": token }, signal: AbortSignal.timeout(30000) });
    } catch (exc) {
      throw new RoadmapError("GET " + path + " failed: " + exc.message);
    }
    if (!res.ok) throw new RoadmapError("GET " + path + " failed with HTTP " + res.status);
    let chunk;
    try {
      chunk = await res.json();
    } catch {
      throw new RoadmapError("GET " + path + " returned invalid JSON");
    }
    if (!Array.isArray(chunk)) throw new RoadmapError("GET " + path + " returned a non-list");
    results.push(...chunk);
    const next = res.headers.get("x-next-page") || "";
    if (!next) return results;
    page = Number(next);
  }
}

async function loadLive() {
  const token = process.env.ROADMAP_API_TOKEN || "";
  if (!token) {
    throw new RoadmapError("ROADMAP_API_TOKEN is not set: the live render needs a read_api token (see docs/marketing/roadmap.md)");
  }
  const base = (process.env.CI_API_V4_URL || "https://git.developerdojo.org/api/v4").replace(/\/+$/, "");
  const project = encodeURIComponent(process.env.CI_PROJECT_PATH || "WorldEnterpriseGroup/mtcottages");
  const group = encodeURIComponent(process.env.CI_PROJECT_ROOT_NAMESPACE || "WorldEnterpriseGroup");
  const issues = await apiGetAll(base, "projects/" + project + "/issues", token, { state: "opened" });
  const epics = await apiGetAll(base, "groups/" + group + "/epics", token, { state: "opened", labels: EPIC_LABEL });
  return { issues, epics };
}

function arg(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : undefined;
}

export async function main(argv = process.argv.slice(2), { fetchImpl = fetch } = {}) {
  const out = arg(argv, "--out") || "roadmap/index.html";
  const minIssues = Number(arg(argv, "--min-issues") || 0);
  const issuesArg = arg(argv, "--issues");
  const epicsArg = arg(argv, "--epics");
  const statsArg = arg(argv, "--stats");
  try {
    let issues;
    let epicsRaw;
    if (issuesArg || epicsArg) {
      if (!(issuesArg && epicsArg)) throw new RoadmapError("offline mode needs both --issues and --epics");
      issues = await loadFile(issuesArg);
      epicsRaw = await loadFile(epicsArg);
    } else {
      ({ issues, epics: epicsRaw } = await loadLive());
    }
    let stats = null;
    if (statsArg) {
      stats = parseStats(JSON.parse(await readFile(statsArg, "utf8")));
    } else if (!issuesArg) {
      stats = await loadStats({ key: process.env.ANALYTICS_FUNCTION_KEY || "", fetchImpl });
    }
    const epics = groupByEpic(issues, epicsRaw);
    const total = epics.reduce((n, e) => n + e.items.length, 0);
    if (total < minIssues) throw new RoadmapError("found " + total + " open issues, expected at least " + minIssues);
    const page = render(epics, new Date(), stats);
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, page, "utf8");
    console.log("roadmap: wrote " + out + " with " + total + " issues in " + epics.length + " epics");
    const missing = epics.flatMap((e) => e.items).filter((i) => itemScore(i) === null).map((i) => "#" + i.iid);
    if (missing.length) console.log("roadmap: " + missing.length + " issues have no RICE line: " + missing.join(" "));
    if (!stats) console.log("roadmap: metrics block: " + NO_DATA);
    return 0;
  } catch (exc) {
    if (!(exc instanceof RoadmapError)) throw exc;
    console.error("roadmap: " + exc.message);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main();
}
