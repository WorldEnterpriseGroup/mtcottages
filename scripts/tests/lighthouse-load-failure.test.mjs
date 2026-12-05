// When Lighthouse cannot load a page, the gate names the network error behind it
// (WorldEnterpriseGroup/mtcottages#97). The first in-cluster live run (pipeline 199857)
// failed with only "Chrome prevented page load with an interstitial", which hides
// whether DNS, the connection or TLS failed.
// Run: node --test scripts/tests/lighthouse-load-failure.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { describeLoadFailure, mainDocumentNetError } from "../lib/lighthouse-load.mjs";

const log = (...entries) => entries.map(([method, params]) => ({ method, params }));

test("finds the main document's failed request in the DevTools log", () => {
  const devtoolsLog = log(
    ["Network.requestWillBeSent", { requestId: "1", type: "Document", frameId: "main", request: { url: "https://mtcottages.com/" } }],
    ["Network.requestWillBeSent", { requestId: "2", type: "Script", frameId: "main", request: { url: "https://mtcottages.com/a.js" } }],
    ["Network.loadingFailed", { requestId: "2", errorText: "net::ERR_ABORTED" }],
    ["Network.loadingFailed", { requestId: "1", errorText: "net::ERR_NAME_NOT_RESOLVED" }],
  );
  assert.deepEqual(mainDocumentNetError(devtoolsLog), { url: "https://mtcottages.com/", errorText: "net::ERR_NAME_NOT_RESOLVED" });
});

test("follows a redirect to the document that actually failed", () => {
  const devtoolsLog = log(
    ["Network.requestWillBeSent", { requestId: "1", type: "Document", frameId: "main", request: { url: "https://mtcottages.com/" } }],
    ["Network.requestWillBeSent", { requestId: "1", type: "Document", frameId: "main", request: { url: "https://www.mtcottages.com/" }, redirectResponse: { status: 301 } }],
    ["Network.loadingFailed", { requestId: "1", errorText: "net::ERR_CONNECTION_RESET" }],
  );
  assert.deepEqual(mainDocumentNetError(devtoolsLog), { url: "https://www.mtcottages.com/", errorText: "net::ERR_CONNECTION_RESET" });
});

test("returns undefined when the main document did not fail or there is no log", () => {
  assert.equal(mainDocumentNetError(undefined), undefined);
  assert.equal(mainDocumentNetError(log(["Network.requestWillBeSent", { requestId: "1", type: "Document", frameId: "main", request: { url: "https://mtcottages.com/" } }])), undefined);
});

test("the failure message carries Lighthouse's code and the network error", () => {
  const result = {
    lhr: { runtimeError: { code: "CHROME_INTERSTITIAL_ERROR", message: "Chrome prevented page load with an interstitial." } },
    artifacts: {
      DevtoolsLog: log(
        ["Network.requestWillBeSent", { requestId: "9", type: "Document", frameId: "main", request: { url: "https://mtcottages.com/" } }],
        ["Network.loadingFailed", { requestId: "9", errorText: "net::ERR_SSL_PROTOCOL_ERROR" }],
      ),
    },
  };
  assert.equal(
    describeLoadFailure("https://mtcottages.com/", result),
    "Lighthouse could not load https://mtcottages.com/: CHROME_INTERSTITIAL_ERROR: Chrome prevented page load with an interstitial. Main document https://mtcottages.com/ failed with net::ERR_SSL_PROTOCOL_ERROR.",
  );
});

test("the failure message says so when the log names no network error", () => {
  const result = { lhr: { runtimeError: { code: "NO_FCP", message: "The page did not paint any content." } }, artifacts: {} };
  assert.equal(
    describeLoadFailure("https://mtcottages.com/", result),
    "Lighthouse could not load https://mtcottages.com/: NO_FCP: The page did not paint any content. The DevTools log names no failed main-document request.",
  );
});
