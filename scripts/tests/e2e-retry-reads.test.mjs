// End-to-end reads retry a dropped connection and nothing else (#105).
// Run: node --test scripts/tests/e2e-retry-reads.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import retry from "../../e2e/tests/support/retry-reads.js";

const { MAX_RETRIES, retryReads } = retry;

function fakeRequest() {
  const calls = [];
  const record = (method) => function (url, options) {
    assert.equal(this, context, "called on the real request context");
    calls.push([method, url, options]);
  };
  const context = { get: record("get"), head: record("head"), post: record("post") };
  return { context, calls };
}

test("get and head carry a small fixed retry count and keep their options", () => {
  const { context, calls } = fakeRequest();
  const request = retryReads(context);
  request.get("/a", { maxRedirects: 0 });
  request.head("/b");
  assert.deepEqual(calls, [
    ["get", "/a", { maxRetries: MAX_RETRIES, maxRedirects: 0 }],
    ["head", "/b", { maxRetries: MAX_RETRIES }],
  ]);
  assert.ok(MAX_RETRIES > 0 && MAX_RETRIES <= 3);
});

test("a post is never repeated", () => {
  const { context, calls } = fakeRequest();
  retryReads(context).post("/api/apply", { data: 1 });
  assert.deepEqual(calls, [["post", "/api/apply", { data: 1 }]]);
});

test("every spec that uses the request fixture gets the retrying one", () => {
  const dir = new URL("../../e2e/tests/", import.meta.url);
  // synthetic-inquiry reads a host inside its own job, and a change to that file
  // republishes the stay proxy (.apply-proxy:paths), so it keeps Playwright's test.
  const specs = readdirSync(dir).filter((name) => name.endsWith(".spec.js") && name !== "synthetic-inquiry.spec.js");
  const bare = specs.filter((name) => {
    const source = readFileSync(new URL(name, dir), "utf8");
    return /async \(\{[^})]*\brequest\b[^})]*\}/.test(source) && !source.includes('require("./support/test")');
  });
  assert.deepEqual(bare, [], 'import test from "./support/test" in these');
});
