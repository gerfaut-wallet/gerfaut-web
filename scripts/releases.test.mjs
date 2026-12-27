// node --test scripts/releases.test.mjs
// No network: the script under test gets a fetch of this file's making.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { redirectsFile } from "../src/lib/github.ts";
import { isAhead, judge, readLatest, readRelease } from "./releases.mjs";

const script = fileURLToPath(new URL("check-releases.mjs", import.meta.url));

/** check-releases.mjs on two files naming `version`, and `candidate` when
    given, GitHub answering `answer`: the body of a fetch written in
    JavaScript. */
function run(version, answer, env = {}, candidate = undefined) {
  const folder = mkdtempSync(join(tmpdir(), "releases-"));
  try {
    for (const name of ["android.json", "desktop.json"]) {
      writeFileSync(join(folder, name), JSON.stringify({ tag_name: version, candidate_tag_name: candidate }));
    }
    const fetch = `globalThis.fetch = async (url, options) => { ${answer} };`;
    return spawnSync(
      process.execPath,
      ["--import", `data:text/javascript,${encodeURIComponent(fetch)}`, script, folder],
      { encoding: "utf8", env: { ...process.env, CI: "", GITHUB_TOKEN: "", ...env } },
    );
  } finally {
    rmSync(folder, { recursive: true });
  }
}

const published = (version) => `return Response.json({ tag_name: "${version}" });`;
const offline = `throw new TypeError("fetch failed");`;

test("a published version passes", () => {
  assert.equal(run("v1.2.3", published("v1.2.3")).status, 0);
});

test("a version behind the latest release passes", () => {
  assert.equal(run("v1.2.3", published("v1.3.0")).status, 0);
});

test("a version ahead of the latest release is refused", () => {
  const done = run("v9999.0.0", published("v1.2.3"));
  assert.equal(done.status, 1);
  assert.match(done.stderr, /ahead of v1\.2\.3/);
});

test("each file is compared to the releases of its own app", () => {
  const answer = `return Response.json({ tag_name: url.includes("/gerfaut-mobile/") ? "v1.0.0" : "v2.0.0" });`;
  const done = run("v2.0.0", answer);
  assert.equal(done.status, 1);
  assert.match(done.stderr, /android\.json: v2\.0\.0 is ahead/);
  assert.doesNotMatch(done.stderr, /desktop\.json/);
});

test("without a published release, nothing is announced", () => {
  const done = run("v1.0.0", `return new Response("{}", { status: 404 });`);
  assert.equal(done.status, 1);
  assert.match(done.stderr, /no release is published/);
});

test("in CI, a version that cannot be compared fails", () => {
  for (const answer of [offline, `return new Response("", { status: 403 });`]) {
    const done = run("v1.2.3", answer, { CI: "true" });
    assert.equal(done.status, 1);
    assert.match(done.stderr, /was not compared/);
  }
});

test("outside CI, it passes and says so", () => {
  const done = run("v1.2.3", offline);
  assert.equal(done.status, 0);
  assert.match(done.stderr, /warning: .*was not compared .*fetch failed/);
  assert.match(done.stdout, /not all compared/);
});

test("the token is sent when there is one", () => {
  const answer = `if (options.headers.authorization !== "Bearer t") return new Response("", { status: 401 });
    ${published("v1.2.3")}`;
  assert.equal(run("v1.2.3", answer, { CI: "true", GITHUB_TOKEN: "t" }).status, 0);
});

test("versions are compared number by number", () => {
  assert.equal(isAhead("v0.10.0", "v0.9.0"), true);
  assert.equal(isAhead("v1.0.0", "v0.9999.9999"), true);
  assert.equal(isAhead("v0.9.0", "v0.10.0"), false);
  assert.equal(isAhead("v1.2.3", "v1.2.3"), false);
});

test("a file names one final version", () => {
  assert.deepEqual(readRelease('{"tag_name": "v0.1.0"}'), { version: "v0.1.0" });
  for (const text of [
    "",
    "[]",
    "null",
    "{}",
    '{"tag_name": "v0.1.0-rc1"}',
    '{"tag_name": "v01.0.0"}',
    '{"tag_name": "v0.1.0\\n"}',
    '{"tag_name": "v0.1.0", "url": "x"}',
  ]) {
    assert.ok(readRelease(text).problem, text);
  }
});

test("a file names a candidate that comes after its release", () => {
  const read = (version, candidate) =>
    readRelease(JSON.stringify({ tag_name: version, candidate_tag_name: candidate }));
  for (const [version, candidate] of [
    ["v0.1.1", "v0.2.0-rc.1"],
    ["v0.1.1", "v0.1.2-rc.10"],
    ["v0.9.0", "v0.10.0-rc.1"],
  ]) {
    assert.deepEqual(read(version, candidate), { version, candidate });
  }
  // Its release is out, or a later one is.
  for (const version of ["v0.2.0", "v0.2.1", "v1.0.0"]) {
    assert.match(read(version, "v0.2.0-rc.1").problem, /does not come after/);
  }
  for (const odd of [
    "v0.2.0",
    "v0.2.0-rc",
    "v0.2.0-rc.0",
    "v0.2.0-rc.01",
    "v0.2.0-rc1",
    "v0.2.0-beta.1",
    "v0.2-rc.1",
    "0.2.0-rc.1",
    "v0.2.0-rc.1\n",
    "",
    null,
    2,
  ]) {
    assert.match(read("v0.1.1", odd).problem, /is not vX\.Y\.Z-rc\.N/, String(odd));
  }
  assert.ok(read("v0.2.0-rc.1", undefined).problem, "never in the place of the release");
  assert.ok(read("v0.2.0-rc.1", "v0.2.0-rc.2").problem);
});

/** GitHub with v0.1.1 released, and `candidate` answered for its tag. */
const testing = (candidate) => `
  if (url.endsWith("/releases/latest")) return Response.json({ tag_name: "v0.1.1" });
  if (!url.endsWith("/releases/tags/v0.2.0-rc.1")) throw new Error(url);
  ${candidate}`;
const candidateIs = (release) =>
  testing(`return Response.json(${JSON.stringify({ tag_name: "v0.2.0-rc.1", ...release })});`);

test("a candidate published as a pre-release passes", () => {
  const answer = candidateIs({ draft: false, prerelease: true });
  assert.equal(run("v0.1.1", answer, { CI: "true" }, "v0.2.0-rc.1").status, 0);
});

test("a candidate that is not one on GitHub is refused", () => {
  for (const [answer, said] of [
    [testing(`return new Response("{}", { status: 404 });`), /v0\.2\.0-rc\.1 is not published/],
    [candidateIs({ draft: false, prerelease: false }), /not published as a pre-release/],
    [candidateIs({ draft: true, prerelease: true }), /not published as a pre-release/],
  ]) {
    const done = run("v0.1.1", answer, {}, "v0.2.0-rc.1");
    assert.equal(done.status, 1);
    assert.match(done.stderr, said);
  }
});

test("a candidate that cannot be compared fails in CI, and warns elsewhere", () => {
  const answer = testing(offline);
  assert.equal(run("v0.1.1", answer, { CI: "true" }, "v0.2.0-rc.1").status, 1);
  const done = run("v0.1.1", answer, {}, "v0.2.0-rc.1");
  assert.equal(done.status, 0);
  assert.match(done.stderr, /warning: .*v0\.2\.0-rc\.1 was not compared/);
});

test("the address the apps open leads to the candidate, or to the releases", () => {
  const to = (candidates, app) =>
    redirectsFile(candidates)
      .split("\n")
      .find((line) => line.startsWith(`/candidate/${app} `));
  const github = "https://github.com/gerfaut-wallet";
  assert.equal(
    to({ desktop: "v0.2.0-rc.1" }, "desktop"),
    `/candidate/desktop ${github}/gerfaut-desktop/releases/tag/v0.2.0-rc.1 302`,
  );
  assert.equal(
    to({ android: "v0.2.0-rc.1" }, "android"),
    `/candidate/android ${github}/gerfaut-mobile/releases/tag/v0.2.0-rc.1 302`,
  );
  assert.equal(to({ android: "v0.2.0-rc.1" }, "desktop"), "/candidate/desktop /download 302");
  assert.equal(to({}, "android"), "/candidate/android /download#android 302");
});

test("an odd latest release is a problem, not a pass", () => {
  assert.ok(readLatest(200, { tag_name: "nightly" }).problem);
  assert.ok(readLatest(200, {}).problem);
  assert.ok(judge("v1.0.0", readLatest(200, null), false).problem);
});
