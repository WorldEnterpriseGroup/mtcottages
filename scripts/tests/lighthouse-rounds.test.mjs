// The Lighthouse gate's second round for a performance-only miss (#105).
// Run: node --test scripts/tests/lighthouse-rounds.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { gatePages } from "../lib/lighthouse-rounds.mjs";

const thresholds = { performance: 0.95, accessibility: 0.95, "best-practices": 0.95, seo: 0.95 };
const scores = (over = {}) => ({ scores: { performance: 1, accessibility: 1, "best-practices": 1, seo: 1, ...over } });
const ATTEMPTS = 3;

/** Each page answers from its script, one result per run; the last one repeats. */
async function gate(script) {
  const runs = [];
  const rows = await gatePages({
    pages: Object.keys(script),
    thresholds,
    attempts: ATTEMPTS,
    measure: async (page) => {
      runs.push(page);
      const queue = script[page];
      return queue.length > 1 ? queue.shift() : queue[0];
    },
  });
  return { rows: Object.fromEntries(rows.map((row) => [row.page, row])), runs };
}

const slow = () => scores({ performance: 0.89 });

test("a page slow in the first round and fine later passes, after all other pages", async () => {
  const { rows, runs } = await gate({ "/a": [slow(), slow(), slow(), scores()], "/b": [scores()] });
  assert.deepEqual(rows["/a"].failed, []);
  assert.equal(rows["/a"].firstRound.scores.performance, 0.89);
  assert.deepEqual(runs, ["/a", "/a", "/a", "/b", "/a"]);
});

test("a page slow in both rounds fails, with the same attempts in each", async () => {
  const { rows, runs } = await gate({ "/a": [slow()] });
  assert.deepEqual(rows["/a"].failed, ["performance"]);
  assert.equal(runs.length, 2 * ATTEMPTS);
});

test("an accessibility miss fails in the first round", async () => {
  const { rows, runs } = await gate({ "/a": [scores({ accessibility: 0.9 })], "/b": [scores({ accessibility: 0.9, performance: 0.5 })] });
  assert.deepEqual(rows["/a"].failed, ["accessibility"]);
  assert.deepEqual(rows["/b"].failed, ["performance", "accessibility"]);
  assert.equal(runs.length, 2 * ATTEMPTS);
  assert.equal(rows["/a"].firstRound, undefined);
});

test("a second round that misses another category fails on it", async () => {
  const { rows } = await gate({ "/a": [slow(), slow(), slow(), scores({ seo: 0.5 })] });
  assert.deepEqual(rows["/a"].failed, ["seo"]);
});

test("results are handed over page by page, so a later crash loses none", async () => {
  const seen = [];
  const run = gatePages({
    pages: ["/a", "/b"],
    thresholds,
    attempts: ATTEMPTS,
    onResult: (page) => seen.push(page),
    measure: async (page) => {
      if (page === "/b") throw new Error("Lighthouse could not load /b");
      return scores();
    },
  });
  await assert.rejects(run, /could not load/);
  assert.deepEqual(seen, ["/a"]);
});

test("a missing score counts as a miss", async () => {
  const { rows } = await gate({ "/a": [scores({ seo: null })] });
  assert.deepEqual(rows["/a"].failed, ["seo"]);
});
