// The apps read the latest version from public/releases/<app>.json and
// offer an update when it is higher than their own. Each file must name a
// final release, vX.Y.Z and nothing else, that the app has published: a
// pre-release, a typo or a version still to come would be announced to
// everyone who runs the app.
//
//   node scripts/check-releases.mjs [folder] [fingerprint]
//
// The home page compares the fingerprints of a file, written in
// src/data/fingerprint.json: it must be of the version the desktop app
// announces, not of the one before.
//
// GitHub is asked for the latest release of each app, with GITHUB_TOKEN
// when there is one. In CI an answer that never comes fails the check,
// which a re-run settles: a merge must not rest on a version nobody
// compared. Elsewhere it is a warning, so that working offline stays
// possible.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { latestReleaseApi } from "../src/lib/github.ts";
import { judge, readLatest, readRelease, repositories } from "./releases.mjs";

const folder = process.argv[2] ?? "public/releases";
const fingerprint = process.argv[3] ?? "src/data/fingerprint.json";
const strict = Boolean(process.env.CI);

async function latest(repository) {
  const headers = { accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  try {
    const response = await fetch(latestReleaseApi(repository), {
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    return readLatest(response.status, response.status === 200 ? await response.json() : null);
  } catch (error) {
    return { unknown: error.cause?.message ?? error.message };
  }
}

const problems = [];
const warnings = [];
const files = readdirSync(folder).sort();
for (const name of Object.keys(repositories)) {
  if (!files.includes(name)) problems.push(`${name}: missing`);
}
for (const name of files) {
  if (!Object.hasOwn(repositories, name)) {
    problems.push(`${name}: not a file the apps read`);
    continue;
  }
  const release = readRelease(readFileSync(join(folder, name), "utf8"));
  if (release.problem) {
    problems.push(`${name}: ${release.problem}`);
    continue;
  }
  const verdict = judge(release.version, await latest(repositories[name]), strict);
  if (verdict.problem) problems.push(`${name}: ${verdict.problem}`);
  if (verdict.warning) warnings.push(`${name}: ${verdict.warning}`);
}

if (files.includes("desktop.json")) {
  const { version } = readRelease(readFileSync(join(folder, "desktop.json"), "utf8"));
  const { tag } = JSON.parse(readFileSync(fingerprint, "utf8"));
  if (version && tag !== version) {
    problems.push(`${fingerprint}: ${tag}, but desktop.json announces ${version}`);
  }
}

for (const warning of warnings) console.warn(`warning: ${warning}`);
if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  process.exit(1);
}
console.log(
  warnings.length > 0
    ? `${files.join(", ")}: each names a final release, not all compared to GitHub`
    : `${files.join(", ")}: each names a published version`,
);
