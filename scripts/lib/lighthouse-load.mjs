// Names the network error behind a Lighthouse load failure (WorldEnterpriseGroup/mtcottages#97).
// Lighthouse's runtimeError says only that the page did not load; the run's DevTools
// log holds the main document's Network.loadingFailed errorText (net::ERR_*), which
// says whether DNS, the connection or TLS failed.

/**
 * @typedef {{ method: string, params: Record<string, any> }} DevtoolsEvent
 * @param {DevtoolsEvent[] | undefined} devtoolsLog
 * @returns {{ url: string, errorText: string } | undefined}
 */
export function mainDocumentNetError(devtoolsLog) {
  if (!Array.isArray(devtoolsLog)) return undefined;
  // The first Document request is the navigation; a redirect reuses its requestId with a new URL.
  const navigation = devtoolsLog.find((event) => event.method === "Network.requestWillBeSent" && event.params?.type === "Document");
  if (!navigation) return undefined;
  const { requestId } = navigation.params;
  let url = navigation.params.request?.url;
  for (const event of devtoolsLog) {
    if (event.params?.requestId !== requestId) continue;
    if (event.method === "Network.requestWillBeSent" && event.params.request?.url) url = event.params.request.url;
    if (event.method === "Network.loadingFailed") return { url, errorText: String(event.params.errorText ?? "unknown error") };
  }
  return undefined;
}

/**
 * @param {string} url the page the gate asked Lighthouse to load
 * @param {{ lhr: { runtimeError: { code?: string, message?: string } }, artifacts?: { DevtoolsLog?: DevtoolsEvent[] } }} result
 * @returns {string}
 */
export function describeLoadFailure(url, result) {
  const { code, message } = result.lhr.runtimeError;
  const failed = mainDocumentNetError(result.artifacts?.DevtoolsLog);
  const detail = failed
    ? `Main document ${failed.url} failed with ${failed.errorText}.`
    : "The DevTools log names no failed main-document request.";
  return `Lighthouse could not load ${url}: ${code ?? "UNKNOWN"}: ${message ?? "no message"} ${detail}`;
}
