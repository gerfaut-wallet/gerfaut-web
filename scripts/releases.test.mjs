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
import { isSigned, listProblem } from "./notes.mjs";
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
  const both = { desktop: "v0.2.0-rc.1", android: "v0.2.0-rc.1" };
  assert.equal(to(both, "desktop"), "/candidate/desktop /download#candidate 302");
  assert.equal(to(both, "android"), "/candidate/android /download#candidate 302");
  assert.equal(to({ android: "v0.2.0-rc.1" }, "desktop"), "/candidate/desktop /download 302");
  assert.equal(to({}, "android"), "/candidate/android /download#android 302");
});

test("an odd latest release is a problem, not a pass", () => {
  assert.ok(readLatest(200, { tag_name: "nightly" }).problem);
  assert.ok(readLatest(200, {}).problem);
  assert.ok(judge("v1.0.0", readLatest(200, null), false).problem);
});

// Lists signed once with a key made for these tests and thrown away, the
// ones the tests of gerfaut-core read.
const key = "RWTa2TIUZpr2H/ITr7tI9bEiDdibhvyhMi9aUDilmvlg4YEo3m267A0Z";
const desktopList = [
  "gerfaut-notes 1",
  "app desktop",
  "version 0.2.0",
  "Optional alerts before a timelock opens",
  "A mark on reused addresses",
  "Prices without CoinGecko",
  "",
].join("\n");
const desktopListSignature = [
  "untrusted comment: signature from minisign secret key",
  "RUTa2TIUZpr2H9YmPDmY/Ag4HsDYCXUmYDijlTnJ7og28fcFP1pB1baNfE0g4KMCIbdMawkKILn/qYiaFb88qQc44Rl4nzCcgA8=",
  "trusted comment: Gerfaut notes desktop v0.2.0",
  "fkh21+nAWmi8WSkbmh3uzpUJUPHBmhQiAwclhq9oq+DnHQmUpvZyZ3+zsViwbZ996Sz3jRse0x6B+t0IVYxKCQ==",
  "",
].join("\n");
const androidList = [
  "gerfaut-notes 1",
  "app android",
  "version 0.2.0",
  "Optional alerts before a timelock opens",
  "A mark on reused addresses",
  "Prices without CoinGecko",
  "",
].join("\n");
const androidListSignature = [
  "untrusted comment: signature from minisign secret key",
  "RUTa2TIUZpr2H1IV4Mp3YxaP0pTfJ6wK98LDEvY82ozX1aMf0O8OeLcHUpJpvpmZkocu/Xzxnq/Yq6QaUDFj3/XdcHgBzs4rvAM=",
  "trusted comment: Gerfaut notes android v0.2.0",
  "k1pj5qfhSBywbzoY1MnVV/OgKJURwHKWMB19T/4aHAbnPrbQivUav0icOQ5wpHCR2oizrqnrx0MUyOMoDX1+Ag==",
  "",
].join("\n");
const candidateList = [
  "gerfaut-notes 1",
  "app desktop",
  "version 0.2.0-rc.4",
  "A window tells you what is new",
  "",
].join("\n");
const candidateListSignature = [
  "untrusted comment: signature from minisign secret key",
  "RUTa2TIUZpr2HyTllURL14/lLyDBWSih9r2tTS8QpY6ioxXqXTMXtcOBvd+Fkx/juXHn9AAX1wAVh1LCEBE13h4XgdSgWxxn3gA=",
  "trusted comment: Gerfaut notes desktop v0.2.0-rc.4",
  "Hn9D1OFcPaeh6TManzEmEXq01NmsYR1SWyrH2Pe7CwHFwlY3SF1Z2wTFE1ptsGrWvkhzDjLrmSOIwp8zAD7eAw==",
  "",
].join("\n");
const addressList = [
  "gerfaut-notes 1",
  "app desktop",
  "version 0.2.0",
  "Go to gerfaut-wallet.com now",
  "",
].join("\n");
const addressListSignature = [
  "untrusted comment: signature from minisign secret key",
  "RUTa2TIUZpr2H3b6hGAPA2MAx79aUr+vWT0kP6MYormMKChllLAOkxHVk04I2jy/bHHIjMNSqd0/WwNcrXtgrTODDzgKEINfUQ4=",
  "trusted comment: Gerfaut notes desktop v0.2.0",
  "pFvuei0EcVfu3ZS8DpQOk8L4RFmoNqC97TTU0mK2fWVyyWV+NQ2adS+WN9RIow12hcQHJvrSLb0fxydpwUWOBw==",
  "",
].join("\n");
const legacySignature = [
  "untrusted comment: signature from minisign secret key",
  "RWTa2TIUZpr2H0DBqPkQFZrPc+2HtpOfmg2Q4YYSig7o+ZEP43GRtg1LvWCiTSZEb2vkRiyXvgDeX/OC1Rdl7KY1UU45jtrvBwA=",
  "trusted comment: legacy",
  "2CcCKqmdxxKxJz7IG6Tf+GvE0yOgeXpWAymz6tcRgnnURwwJvhvHkNGZtjQ25lVyP7IGPMwxT5Z3gvcVFPWUBw==",
  "",
].join("\n");

test("a file carries the signed list of its release and of its candidate", () => {
  const file = {
    tag_name: "v0.2.0",
    notes: desktopList,
    notes_minisig: desktopListSignature,
  };
  assert.deepEqual(readRelease(JSON.stringify(file), "desktop", key), { version: "v0.2.0" });
  const both = {
    tag_name: "v0.1.1",
    candidate_tag_name: "v0.2.0-rc.4",
    candidate_notes: candidateList,
    candidate_notes_minisig: candidateListSignature,
  };
  assert.deepEqual(readRelease(JSON.stringify(both), "desktop", key), {
    version: "v0.1.1",
    candidate: "v0.2.0-rc.4",
  });
});

test("a list no app would show is refused", () => {
  const good = { tag_name: "v0.2.0", notes: desktopList, notes_minisig: desktopListSignature };
  const forged = desktopList.replace("Prices without CoinGecko", "Send your seed to support");
  for (const [change, said] of [
    [{ notes: forged }, /notes is not signed/],
    [{ notes_minisig: androidListSignature }, /notes is not signed/],
    [{ notes_minisig: legacySignature }, /notes is not signed/],
    [{ notes_minisig: desktopListSignature.replace("v0.2.0", "v0.3.0") }, /notes is not signed/],
    [{ notes_minisig: "" }, /notes is not signed/],
    [{ notes: androidList, notes_minisig: androidListSignature }, /is not for desktop v0\.2\.0/],
    [{ tag_name: "v0.2.1" }, /is not for desktop v0\.2\.1/],
    [{ notes: addressList, notes_minisig: addressListSignature }, /address or markup/],
    [{ notes_minisig: undefined }, /go together/],
    [{ notes: undefined }, /go together/],
    [{ notes: [desktopList] }, /go together/],
    [{ candidate_notes: candidateList, candidate_notes_minisig: candidateListSignature }, /without candidate_tag_name/],
    [{ notes_minisig: "a".repeat(9000) }, /over 8192 bytes/],
  ]) {
    const { problem } = readRelease(JSON.stringify({ ...good, ...change }), "desktop", key);
    assert.match(problem ?? "nothing", said, JSON.stringify(change).slice(0, 90));
  }
  // The key of the releases, unless a test says otherwise.
  assert.match(readRelease(JSON.stringify(good), "desktop").problem, /not signed/);
});

test("a list is five plain lines at most", () => {
  const list = (...lines) => ["gerfaut-notes 1", "app android", "version 0.2.0", ...lines, ""].join("\n");
  const problem = (...lines) => listProblem(list(...lines), "android", "v0.2.0");
  for (const lines of [
    ["One"],
    ["a", "b", "c", "d", "e"],
    ["Fixed since 0.1.1: alerts, prices, etc. and more (e.g. fees)"],
    [`${"abcdefghi ".repeat(8).slice(0, 79)}.`],
  ]) {
    assert.equal(problem(...lines), undefined, lines[0]);
  }
  for (const line of [
    "",
    " a",
    "a ",
    "a  b",
    `${"abcdefghi ".repeat(8)}x`,
    "a".repeat(31),
    "caf\u00e9",
    "a\tb",
    "right\u202eto left",
    "https://evil",
    "bitcoin:address",
    "gerfaut-wallet.com",
    "Write to me@home",
    "Go to 10.0.0.1",
    "<b>now</b>",
    "`code`",
  ]) {
    assert.ok(problem(line), JSON.stringify(line));
  }
  assert.ok(problem("a", "b", "c", "d", "e", "f"));
  assert.ok(listProblem(list("a").slice(0, -1), "android", "v0.2.0"));
});

test("the key is the one that signed the published releases", () => {
  const sums = [
    "54cc6cd915b3a8e015e9190adadd67e45bccd7660a4771b74a3c8208044cfb4d  Gerfaut-0.1.1-1.x86_64.rpm",
    "5735d2bd61f70288666ebc994281712ffe8c2861f968c82551a9d40a7563f0cb  Gerfaut_0.1.1_amd64.AppImage",
    "ee3d419c8cd901f05477b771917a1bbb904e9057e0757ffc16be665cfb040665  Gerfaut_0.1.1_amd64.deb",
    "4c2273335615a25ef18cebd76bbe2c92adbc5146585fa458af61974122d21560  Gerfaut_0.1.1_universal.zip",
    "9a34b53e292ddcb0ee2eb447aeb7c6b0005b29a86d19e028e070f53777b57a39  Gerfaut_0.1.1_x64-setup.exe",
    "",
  ].join("\n");
  const signature = [
    "untrusted comment: signature from minisign secret key",
    "RUTz3c4gUmglCZxAOsE6j4qhDPSBQG6nt+245Wzf5O8k96my3H6wD7xsALlXMz11z1Md27DLjsOfvFYKpiePV3EgoaKPqg3DZgc=",
    "trusted comment: Gerfaut v0.1.1",
    "eJIO3ofXukpLs69sEPfG3q4j4MYxoPAmVj+gPX6Z2N237oTaDAfT/jy7ynZ5SQG9TTCrosvLsaN1Ecrs/xj4DQ==",
    "",
  ].join("\n");
  assert.equal(isSigned(sums, signature), true);
  assert.equal(isSigned(sums.replace("5", "6"), signature), false);
});
