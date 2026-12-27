// The apps read the latest version from public/releases/<app>.json and
// offer an update when it is higher than their own. Each file must name a
// final release, vX.Y.Z and nothing else, that the app has published: a
// pre-release, a typo or a version still to come would be announced to
// everyone who runs the app. While a release candidate is being tested,
// candidate_tag_name names it, vX.Y.Z-rc.N, for those who asked for
// candidates: it has to come after the release and be published as a
// pre-release.
//
//   node scripts/check-releases.mjs [folder]
//
// GitHub is asked for the latest release of each app, and for the
// candidate when there is one, with GITHUB_TOKEN when it is set. In CI
// an answer that never comes fails the check, which a re-run settles: a
// merge must not rest on a version nobody compared. Elsewhere it is a
// warning, so that working offline stays possible.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { latestReleaseApi, releaseApi } from "../src/lib/github.ts";
import {
  judge,
  judgeCandidate,
  readLatest,
  readRelease,
  repositories,
  unsure,
} from "./releases.mjs";

const folder = process.argv[2] ?? "public/releases";
const strict = Boolean(process.env.CI);

/** GitHub's answer for one address: its status and its body, or why there
    is none. */
async function ask(url) {
  const headers = { accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
    const { status } = response;
    return { status, body: status === 200 ? await response.json() : null };
  } catch (error) {
    return { unknown: error.cause?.message ?? error.message };
  }
}

async function latest(repository) {
  const { unknown, status, body } = await ask(latestReleaseApi(repository));
  return unknown ? { unknown } : readLatest(status, body);
}

async function candidateVerdict(repository, candidate) {
  const { unknown, status, body } = await ask(releaseApi(repository, candidate));
  return unknown
    ? unsure(candidate, unknown, strict)
    : judgeCandidate(candidate, status, body, strict);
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
  const verdicts = [judge(release.version, await latest(repositories[name]), strict)];
  if (release.candidate) {
    verdicts.push(await candidateVerdict(repositories[name], release.candidate));
  }
  for (const { problem, warning } of verdicts) {
    if (problem) problems.push(`${name}: ${problem}`);
    if (warning) warnings.push(`${name}: ${warning}`);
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
