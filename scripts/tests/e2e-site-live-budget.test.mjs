// The post-publish live suite finishes inside its budget (WorldEnterpriseGroup/mtcottages#97).
// e2e:site-live runs the whole marketing suite, the Lighthouse gate and the stay edge
// smoke in one in-cluster Pod (launch-sequence jobs/regression-e2e.yml). Its first run
// (pipeline 197696) passed every test it reached and was then killed at E2E_TIMEOUT=2400:
// the template's default Pod is 1 CPU, and Playwright's default worker count is half the
// *node's* CPUs, so two browsers shared one throttled core. site-check already pins
// --workers=4 for the same reason (!36). These checks keep the Pod sized for its workers
// and the work budget inside the job timeout the template guards.
// Run: node --test scripts/tests/e2e-site-live-budget.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ci = readFileSync(new URL("../../.gitlab-ci.yml", import.meta.url), "utf8");

// The job block: from its key to the next top-level key.
function jobBlock(name) {
  const start = ci.indexOf(`\n${name}:\n`);
  assert.ok(start >= 0, `${name} is not in .gitlab-ci.yml`);
  const rest = ci.slice(start + 1);
  const next = rest.slice(1).search(/\n[^\s#][^\n]*:\n/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}

function variable(block, key) {
  const match = block.match(new RegExp(`\\n\\s+${key}:\\s*"?([^"\\n]+)"?`));
  return match ? match[1].trim() : undefined;
}

const cpu = (value) => (value.endsWith("m") ? Number(value.slice(0, -1)) / 1000 : Number(value));

const block = jobBlock("e2e:site-live");
// launch-sequence regression-e2e.yml: `timeout: 110m`, and dispatch_timeout_guard needs
// E2E_TIMEOUT + the image pull budget (900 s) to fit inside it.
const TEMPLATE_JOB_TIMEOUT_S = 110 * 60;
const IMAGE_PULL_BUDGET_S = 900;

test("the live suite pins its worker count", () => {
  const commands = block.slice(block.indexOf("E2E_COMMANDS"));
  const run = commands.match(/npm test(?: -- --workers=(\d+))?/);
  assert.ok(run, "E2E_COMMANDS runs npm test");
  assert.ok(run[1], "npm test needs an explicit --workers=N: the default counts the node's CPUs, not the Pod's");
});

test("the Pod has a CPU for every worker", () => {
  const workers = Number(block.match(/npm test -- --workers=(\d+)/)?.[1]);
  const limit = variable(block, "E2E_CPU_LIM");
  const request = variable(block, "E2E_CPU_REQ");
  assert.ok(limit, "set E2E_CPU_LIM: the template default is 1 CPU");
  assert.ok(request, "set E2E_CPU_REQ so the Pod is scheduled where the CPUs are");
  assert.ok(cpu(limit) >= workers, `E2E_CPU_LIM ${limit} < ${workers} workers`);
  assert.ok(cpu(request) >= workers / 2, `E2E_CPU_REQ ${request} is under half of ${workers} workers`);
});

test("the Pod has memory for every browser", () => {
  const workers = Number(block.match(/npm test -- --workers=(\d+)/)?.[1]);
  const limit = variable(block, "E2E_MEM_LIM");
  assert.ok(limit?.endsWith("Gi"), "set E2E_MEM_LIM in Gi");
  assert.ok(Number(limit.slice(0, -2)) >= 2 * workers, `E2E_MEM_LIM ${limit} < 2Gi per worker`);
});

test("the live pod gets the same per-test budget as site-check", () => {
  const config = readFileSync(new URL("../../e2e/playwright.config.js", import.meta.url), "utf8");
  // The e2e:site-live pod does not set CI, so a budget that depends on it shrinks on the live run only.
  const match = config.match(/^  timeout: ([0-9_]+),$/m);
  assert.ok(match, "playwright.config.js sets one literal per-test timeout");
  assert.ok(Number(match[1].replaceAll("_", "")) >= 90_000, `per-test timeout ${match[1]} ms is under 90 s`);
});

test("the work budget fits inside the template's job timeout", () => {
  const budget = Number(variable(block, "E2E_TIMEOUT"));
  assert.ok(budget >= 3600, `E2E_TIMEOUT ${budget}s: the full suite plus Lighthouse needs an hour of headroom`);
  assert.ok(
    budget + IMAGE_PULL_BUDGET_S < TEMPLATE_JOB_TIMEOUT_S,
    `E2E_TIMEOUT ${budget}s + ${IMAGE_PULL_BUDGET_S}s pull does not fit the ${TEMPLATE_JOB_TIMEOUT_S}s job timeout`,
  );
});
