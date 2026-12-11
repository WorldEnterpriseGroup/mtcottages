// Unit tests for the walkthrough video contract (WorldEnterpriseGroup/mtcottages#80).
// Run: node --test scripts/tests/*.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateWalkthrough } from "../lib/walkthrough.mjs";

const good = {
  src: "/video/henrietta/walkthrough.mp4",
  poster: "/video/henrietta/poster.jpg",
  captions: "/video/henrietta/captions.vtt",
  description: "Walk-through of the living room, kitchen and bedrooms, filmed on site by the owner.",
  durationSeconds: 75,
};
const files = () => true;

test("a home without a walkthrough is valid: the player renders nothing", () => {
  assert.deepEqual(validateWalkthrough(undefined, { fileExists: files }), []);
});

test("a complete walkthrough entry passes", () => {
  assert.deepEqual(validateWalkthrough(good, { fileExists: files }), []);
});

test("duration must be 60 to 90 seconds", () => {
  assert.ok(validateWalkthrough({ ...good, durationSeconds: 59 }, { fileExists: files }).length > 0);
  assert.ok(validateWalkthrough({ ...good, durationSeconds: 91 }, { fileExists: files }).length > 0);
  assert.deepEqual(validateWalkthrough({ ...good, durationSeconds: 60 }, { fileExists: files }), []);
  assert.deepEqual(validateWalkthrough({ ...good, durationSeconds: 90 }, { fileExists: files }), []);
});

test("a poster image is required", () => {
  const { poster, ...rest } = good;
  assert.ok(validateWalkthrough(rest, { fileExists: files }).some((e) => /poster/.test(e)));
});

test("a captions file is required and must be WebVTT", () => {
  const { captions, ...rest } = good;
  assert.ok(validateWalkthrough(rest, { fileExists: files }).some((e) => /captions/.test(e)));
  assert.ok(validateWalkthrough({ ...good, captions: "/video/henrietta/captions.srt" }, { fileExists: files }).some((e) => /captions/.test(e)));
});

test("the video must be a self-hosted MP4 or WebM, never an embed", () => {
  assert.ok(validateWalkthrough({ ...good, src: "https://www.youtube.com/embed/abc" }, { fileExists: files }).some((e) => /src/.test(e)));
  assert.deepEqual(validateWalkthrough({ ...good, src: "/video/henrietta/walkthrough.webm" }, { fileExists: files }), []);
});

test("a description is required, so the video is never the only content", () => {
  assert.ok(validateWalkthrough({ ...good, description: "  " }, { fileExists: files }).some((e) => /description/.test(e)));
});

test("every referenced file must exist in the repository", () => {
  const errors = validateWalkthrough(good, { fileExists: () => false });
  assert.ok(errors.some((e) => /walkthrough\.mp4/.test(e)));
  assert.ok(errors.some((e) => /captions\.vtt/.test(e)));
});
