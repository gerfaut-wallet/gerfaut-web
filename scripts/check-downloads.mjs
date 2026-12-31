// The download page and the buttons of the apps offer the files that
// src/data/downloads.json lists. It has to list the versions that
// public/releases names and no other, each with the files of its release
// on GitHub, at the same size and the same hash.
//
//   node scripts/check-downloads.mjs [releases folder] [downloads.json]
//
// GitHub is asked for each release, with GITHUB_TOKEN when it is set. As
// in check-releases.mjs, an answer that never comes fails the check in CI
// and warns elsewhere.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { releaseApi } from "../src/lib/github.ts";
import { ask, strict } from "./ask.mjs";
import { judgeFiles, judgeListed } from "./downloads.mjs";
import { readRelease, repositories, unsure } from "./releases.mjs";

const folder = process.argv[2] ?? "public/releases";
const downloads = JSON.parse(readFileSync(process.argv[3] ?? "src/data/downloads.json", "utf8"));

const problems = [];
const warnings = [];
for (const [name, repository] of Object.entries(repositories)) {
  const app = name.replace(".json", "");
  const release = readRelease(readFileSync(join(folder, name), "utf8"), app);
  if (release.problem) {
    problems.push(`${name}: ${release.problem}`);
    continue;
  }
  problems.push(...judgeListed(downloads[app], release).map((problem) => `${app}: ${problem}`));
  for (const [tag, { files }] of Object.entries(downloads[app] ?? {})) {
    const { unknown, status, body } = await ask(releaseApi(repository, tag));
    if (unknown || status !== 200) {
      const { problem, warning } = unsure(tag, unknown ?? `GitHub answered ${status}`, strict);
      if (problem) problems.push(`${app}: ${problem}`);
      if (warning) warnings.push(`${app}: ${warning}`);
      continue;
    }
    problems.push(...judgeFiles(files, body.assets ?? []).map((problem) => `${app} ${tag}: ${problem}`));
  }
}

for (const warning of warnings) console.warn(`warning: ${warning}`);
if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  process.exit(1);
}
console.log(warnings.length > 0 ? "downloads.json: not all compared to GitHub" : "downloads.json: the files of the releases on GitHub");
