// Contract for a home's walkthrough video (WorldEnterpriseGroup/mtcottages#80).
// Real footage only: the file is filmed on site and self-hosted, never an
// embed or a stock clip. The caller passes fileExists(path) for files under
// the repository's public/ folder.

export const MIN_SECONDS = 60;
export const MAX_SECONDS = 90;

/** Returns a list of problems; an empty list means the entry is valid. A home with no walkthrough is valid. */
export function validateWalkthrough(entry, { fileExists }) {
  if (entry === undefined) return [];
  const errors = [];
  const text = (value) => typeof value === "string" && value.trim().length > 0;

  if (!text(entry.src) || !/\.(mp4|webm)$/i.test(entry.src) || /^[a-z]+:\/\//i.test(entry.src)) {
    errors.push("src must be a self-hosted .mp4 or .webm path, not an embed or a link");
  }
  if (!text(entry.poster) || !/\.(jpe?g|png|webp|avif)$/i.test(entry.poster)) {
    errors.push("poster must be an image path (jpg, png, webp or avif)");
  }
  if (!text(entry.captions) || !/\.vtt$/i.test(entry.captions)) {
    errors.push("captions must be a WebVTT (.vtt) file");
  }
  if (!text(entry.description)) {
    errors.push("description must be a non-empty text description");
  }
  if (!Number.isFinite(entry.durationSeconds) || entry.durationSeconds < MIN_SECONDS || entry.durationSeconds > MAX_SECONDS) {
    errors.push(`durationSeconds must be ${MIN_SECONDS} to ${MAX_SECONDS}`);
  }
  for (const key of ["src", "poster", "captions"]) {
    if (text(entry[key]) && !fileExists(entry[key])) errors.push(`${key} file is missing: ${entry[key]}`);
  }
  return errors;
}
