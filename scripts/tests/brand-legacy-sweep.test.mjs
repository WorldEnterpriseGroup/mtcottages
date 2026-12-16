// Repo-wide sweep (#59): no pre-brand token value survives anywhere the site or the stay form is styled.
// The per-file list in brand-applied.test.mjs names the files we migrated; this one walks every source file so a new page cannot bring an old token back.
// Run: node --test scripts/tests/brand-legacy-sweep.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../../", import.meta.url).pathname;
const exts = /\.(astro|css|ts|js|mjs|html|svg)$/;
// Not shipped styling: the tests that name the old values, the logo (the brand decision keeps it), the internal analytics page.
const skip = new Set(["assets/images/logo-mtcottages.svg", "infra/azure/apply-proxy/analytics.py"]);

function* walk(dir) {
  for (const name of readdirSync(join(root, dir))) {
    const rel = join(dir, name);
    if (statSync(join(root, rel)).isDirectory()) yield* walk(rel);
    else if (exts.test(name) && !skip.has(rel)) yield rel;
  }
}

const hex = ["f3f4ee", "fffefa", "252525", "5e685f", "dfe2d9", "c77b59", "3f4d3c", "9a4f2e", "e4b482", "e5ebe2", "ece8de", "161616", "52614e", "a85a3a", "40503d", "173a38"];
const rgbTriplets = [[31, 40, 34], [18, 37, 34], [63, 77, 60], [199, 123, 89], [37, 37, 37], [22, 22, 22]];
const files = [...walk("src"), "infra/azure/apply-proxy/index.html", "infra/azure/apply-proxy/intake_notify.py"].filter((f) => !f.endsWith(".py"));

test("no pre-brand hex value in any source file", () => {
  const hits = [];
  for (const file of files) {
    const text = readFileSync(join(root, file), "utf8").toLowerCase();
    for (const value of hex) if (text.includes("#" + value)) hits.push(`${file}: #${value}`);
  }
  assert.deepEqual(hits, []);
});

test("no pre-brand rgb triplet in any source file", () => {
  const hits = [];
  for (const file of files) {
    const text = readFileSync(join(root, file), "utf8");
    for (const [r, g, b] of rgbTriplets) {
      if (new RegExp(`rgba?\\(\\s*${r}[ ,]+${g}[ ,]+${b}\\b`).test(text)) hits.push(`${file}: rgb(${r} ${g} ${b})`);
    }
  }
  assert.deepEqual(hits, []);
});

test("no page asks for Open Sans or a third-party font host", () => {
  const hits = [];
  for (const file of files) {
    const text = readFileSync(join(root, file), "utf8");
    if (/open sans/i.test(text)) hits.push(`${file}: Open Sans`);
    if (/fonts\.(googleapis|gstatic)\.com/.test(text)) hits.push(`${file}: third-party font host`);
  }
  assert.deepEqual(hits, []);
});
