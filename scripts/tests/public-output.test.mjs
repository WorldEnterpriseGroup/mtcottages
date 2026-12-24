import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { checkPublicOutput } from "../check-public-output.mjs";

function site(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), "public-output-"));
  const files = { "index.html": "<p>hello</p>", CNAME: "example.com", ".nojekyll": "", ...extra };
  for (const [name, content] of Object.entries(files)) {
    if (content === null) continue;
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

function run(extra) {
  const dir = site(extra);
  try {
    return checkPublicOutput(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Built from parts so this file never holds a string the check would flag.
const host = ["git", "developerdojo", "org"].join(".");
const ref = ["WorldEnterpriseGroup/example", "1"].join("#");

test("a clean site passes", () => {
  assert.deepEqual(run({ "a/page.html": '<a href="/a/page#1">x</a>', "s.css": "a{color:#123}" }), []);
});

test("root files are required", () => {
  for (const name of ["index.html", "CNAME", ".nojekyll"]) {
    assert.match(run({ [name]: null }).join(), /missing at the root/);
  }
});

test("agent files are refused", () => {
  assert.match(run({ "x/CLAUDE.md": "" }).join(), /agent instruction/);
});

test("internal hosts and item references are refused, without echoing them", () => {
  const problems = run({ "app.js": `// ${host}`, "data.json": JSON.stringify({ note: ref }) }).join("\n");
  assert.match(problems, /app\.js: internal host/);
  assert.match(problems, /data\.json: work item reference/);
  assert.ok(!problems.includes(host) && !problems.includes(ref));
});
