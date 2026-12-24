#!/usr/bin/env node
// Fails when the built site is not safe to publish on its own: missing root
// files, an agent instruction file, or an internal host or work item reference.
// Every file is scanned as bytes, so text metadata in images is read too;
// compressed content (PDF streams, image data) is not.
// Usage: node scripts/check-public-output.mjs [distDir]
import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

const REQUIRED_AT_ROOT = ["index.html", "CNAME", ".nojekyll"];
const AGENT_PATHS = new Set(["claude.md", "agents.md", ".claude"]);
const PATTERNS = [
  ["internal host", /\b(?:[a-z0-9-]+\.)*(?:developerdojo\.org|focuscell\.org|cluster\.local)\b/gi],
  ["work item reference", /\b(?:WorldEnterpriseGroup|DroidOpsInc|FocusApiary)\/[\w.-]+[#!]\d+/gi],
  ["work item reference", /(?<![\w./-])(?:globalenterprise|mtcottages|launch-sequence|nebula)[#!]\d+/gi],
];

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

export function checkPublicOutput(dist) {
  if (!statSync(dist, { throwIfNoEntry: false })?.isDirectory()) return [`${dist}: no built output; run the build first`];
  const problems = REQUIRED_AT_ROOT.filter((name) => !statSync(join(dist, name), { throwIfNoEntry: false })?.isFile()).map(
    (name) => `${name}: missing at the root of the built site`,
  );
  for (const file of walk(dist)) {
    const path = relative(dist, file).split(sep).join("/");
    if (path.split("/").some((part) => AGENT_PATHS.has(part.toLowerCase()))) problems.push(`${path}: agent instruction file`);
    const text = readFileSync(file, "latin1");
    for (const [kind, pattern] of PATTERNS) {
      // The match itself is not printed: CI logs name the file and the kind.
      const count = [...text.matchAll(pattern)].length;
      if (count) problems.push(`${path}: ${kind} (${count})`);
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dist = process.argv[2] ?? "dist";
  const problems = checkPublicOutput(dist);
  if (problems.length) {
    console.error(`Public output check failed (${basename(dist)}):\n${problems.join("\n")}`);
    process.exit(1);
  }
  console.log(`Public output check passed: ${walk(dist).length} files.`);
}
