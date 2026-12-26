// node --test scripts/releases.test.mjs
// No network: the script under test gets a fetch of this file's making.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { isAhead, judge, readLatest, readRelease } from "./releases.mjs";

const script = fileURLToPath(new URL("check-releases.mjs", import.meta.url));

/** check-releases.mjs on two files naming `version`, GitHub answering
    `answer`: the body of a fetch written in JavaScript. The home page
    shows the fingerprint of `compared`. */
function run(version, answer, env = {}, compared = version) {
  const home = mkdtempSync(join(tmpdir(), "releases-"));
  const folder = join(home, "releases");
  const fingerprint = join(home, "fingerprint.json");
  try {
    mkdirSync(folder);
    writeFileSync(fingerprint, JSON.stringify({ tag: compared }));
    for (const name of ["android.json", "desktop.json"]) {
      writeFileSync(join(folder, name), JSON.stringify({ tag_name: version }));
    }
    const fetch = `globalThis.fetch = async (url, options) => { ${answer} };`;
    return spawnSync(
      process.execPath,
      ["--import", `data:text/javascript,${encodeURIComponent(fetch)}`, script, folder, fingerprint],
      { encoding: "utf8", env: { ...process.env, CI: "", GITHUB_TOKEN: "", ...env } },
    );
  } finally {
    rmSync(home, { recursive: true });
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

test("a fingerprint of another version than the announced one is refused", () => {
  const done = run("v1.3.0", published("v1.3.0"), {}, "v1.2.3");
  assert.equal(done.status, 1);
  assert.match(done.stderr, /fingerprint\.json: v1\.2\.3, but desktop\.json announces v1\.3\.0/);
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

test("an odd latest release is a problem, not a pass", () => {
  assert.ok(readLatest(200, { tag_name: "nightly" }).problem);
  assert.ok(readLatest(200, {}).problem);
  assert.ok(judge("v1.0.0", readLatest(200, null), false).problem);
});
