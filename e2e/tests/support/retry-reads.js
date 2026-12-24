// A read that dies on a dropped connection is asked again (#105): one
// "read ECONNRESET" among hundreds of GETs failed the live suite on the
// published commit (job 5636414) although the page answered. Playwright's
// maxRetries retries ECONNRESET only, so a wrong status or wrong content still
// fails at once. Writes (post, put, delete) are never repeated.
const MAX_RETRIES = 2;
const READS = new Set(["get", "head"]);

const retryReads = (request) =>
  new Proxy(request, {
    get(target, property) {
      const value = target[property];
      if (typeof value !== "function") return value;
      if (!READS.has(property)) return value.bind(target);
      return (url, options) => value.call(target, url, { maxRetries: MAX_RETRIES, ...options });
    }
  });

module.exports = { MAX_RETRIES, retryReads };
