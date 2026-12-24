// Which pages the Lighthouse gate measures again, and which fail (#105).
// The attempts for a page run one straight after another, so one busy spell on
// the runner spoils all of them: the same commit failed a different set of pages
// for performance on each run. A page that misses only performance is measured
// again after every other page, with the same attempts and the same minimum.
// Any other miss fails in the first round.

/**
 * @typedef {Record<string, number | null>} Scores
 * @typedef {{ scores: Scores }} Measured
 */

/**
 * @param {Scores} scores
 * @param {Record<string, number>} thresholds
 * @returns {string[]} the categories under their minimum
 */
export function missed(scores, thresholds) {
  return Object.keys(thresholds).filter((id) => !((scores[id] ?? 0) >= thresholds[id]));
}

/**
 * The best of up to `attempts` runs: a passing run wins and stops the loop,
 * otherwise the highest total.
 * @template {Measured} T
 * @param {() => Promise<T>} run
 * @param {Record<string, number>} thresholds
 * @param {number} attempts
 * @returns {Promise<T>}
 */
export async function bestOf(run, thresholds, attempts) {
  let best;
  let bestTotal = -1;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const result = await run();
    if (missed(result.scores, thresholds).length === 0) return result;
    const total = Object.values(result.scores).reduce((sum, score) => sum + (score ?? 0), 0);
    if (total > bestTotal) [best, bestTotal] = [result, total];
  }
  return best;
}

/**
 * @template {Measured} T
 * @param {{ pages: string[], measure: (page: string) => Promise<T>, thresholds: Record<string, number>, attempts: number,
 *   onResult?: (page: string, result: T, round: 1 | 2, again: boolean) => void }} options
 * @returns {Promise<{ page: string, result: T, failed: string[], firstRound?: T }[]>} one row per page, in page order
 */
export async function gatePages({ pages, measure, thresholds, attempts, onResult = () => {} }) {
  const rows = [];
  const deferred = [];
  for (const page of pages) {
    const result = await bestOf(() => measure(page), thresholds, attempts);
    const failed = missed(result.scores, thresholds);
    const again = failed.length === 1 && failed[0] === "performance";
    const row = { page, result, failed };
    rows.push(row);
    if (again) deferred.push(row);
    onResult(page, result, 1, again);
  }
  for (const row of deferred) {
    const result = await bestOf(() => measure(row.page), thresholds, attempts);
    Object.assign(row, { firstRound: row.result, result, failed: missed(result.scores, thresholds) });
    onResult(row.page, result, 2, false);
  }
  return rows;
}
