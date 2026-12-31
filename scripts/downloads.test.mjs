// node --test scripts/downloads.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { filesFor, getRules } from "../src/lib/files.ts";
import { judgeFiles, judgeListed } from "./downloads.mjs";

const host = "https://downloads.gerfaut-wallet.com";
const files = (...names) => ({ date: "2026-12-19", files: names.map((name) => ({ name, size: 1, sha256: "ab" })) });
const desktop = (version) =>
  files(
    `Gerfaut_${version}_amd64.AppImage`,
    `Gerfaut_${version}_amd64.deb`,
    `Gerfaut-${version}-1.x86_64.rpm`,
    `Gerfaut_${version}_universal.zip`,
    `Gerfaut_${version}_x64-setup.exe`,
  );
const android = (tag) => files(...["arm64-v8a", "armeabi-v7a", "x86_64"].map((abi) => `gerfaut-${tag}-android-${abi}.apk`));
const downloads = {
  android: { "v0.1.1": android("v0.1.1"), "v0.2.0-rc.3": android("v0.2.0-rc.3") },
  desktop: { "v0.1.1": desktop("0.1.1"), "v0.2.0-rc.3": desktop("0.2.0-rc.3") },
};
const releases = { android: "v0.1.1", desktop: "v0.1.1" };
const candidates = { android: "v0.2.0-rc.3", desktop: "v0.2.0-rc.3" };

/** These addresses are written in the apps people have installed: none
    can go, or change what it gives. */
test("every address an installed app opens gives the file it names", () => {
  const expected = {
    "android/arm64-v8a": (v) => `android/v${v}/gerfaut-v${v}-android-arm64-v8a.apk`,
    "android/armeabi-v7a": (v) => `android/v${v}/gerfaut-v${v}-android-armeabi-v7a.apk`,
    "android/x86_64": (v) => `android/v${v}/gerfaut-v${v}-android-x86_64.apk`,
    "desktop/linux-appimage": (v) => `desktop/v${v}/Gerfaut_${v}_amd64.AppImage`,
    "desktop/linux-deb": (v) => `desktop/v${v}/Gerfaut_${v}_amd64.deb`,
    "desktop/linux-rpm": (v) => `desktop/v${v}/Gerfaut-${v}-1.x86_64.rpm`,
    "desktop/macos": (v) => `desktop/v${v}/Gerfaut_${v}_universal.zip`,
    "desktop/windows": (v) => `desktop/v${v}/Gerfaut_${v}_x64-setup.exe`,
  };
  const rules = new Map(getRules(downloads, releases, candidates));
  assert.equal(rules.size, 2 * Object.keys(expected).length);
  for (const [kind, path] of Object.entries(expected)) {
    assert.equal(rules.get(`/get/${kind}`), `${host}/${path("0.1.1")}`);
    assert.equal(rules.get(`/get/candidate/${kind}`), `${host}/${path("0.2.0-rc.3")}`);
  }
});

test("without a file to give, the address leads to the download page", () => {
  const none = new Map(getRules(downloads, releases, {}));
  assert.equal(none.get("/get/candidate/desktop/linux-deb"), "/download#linux");
  assert.equal(none.get("/get/candidate/android/x86_64"), "/download#android");
  const noMac = { ...downloads, desktop: { "v0.1.1": files("Gerfaut_0.1.1_amd64.deb") } };
  assert.equal(new Map(getRules(noMac, releases, {})).get("/get/desktop/macos"), "/download#macos");
});

test("a version without its files stops the build", () => {
  assert.throws(() => getRules(downloads, { ...releases, desktop: "v0.2.0" }, {}), /no files for desktop v0\.2\.0/);
});

test("a system lists its files in the order of its visitors", () => {
  assert.deepEqual(filesFor("linux", "v0.1.1", downloads.desktop["v0.1.1"]).map(({ label }) => label), ["AppImage", ".deb", ".rpm"]);
  assert.deepEqual(filesFor("macos", "v0.1.1", files("Gerfaut_0.1.1_amd64.deb")), []);
});

test("the list holds the versions on offer, and no other", () => {
  const listed = { "v0.1.1": {}, "v0.2.0-rc.3": {} };
  assert.deepEqual(judgeListed(listed, { version: "v0.1.1", candidate: "v0.2.0-rc.3" }), []);
  assert.match(judgeListed(listed, { version: "v0.1.1" })[0], /rc\.3 is no longer offered/);
  assert.match(judgeListed(listed, { version: "v0.1.1", candidate: "v0.2.0-rc.4" })[0], /rc\.4 has no files/);
});

test("the files are those of the release on GitHub", () => {
  const listed = [{ name: "a.deb", size: 3, sha256: "aa" }];
  const asset = { name: "a.deb", size: 3, digest: "sha256:aa" };
  const sums = { name: "SHA256SUMS", size: 1, digest: "sha256:cc" };
  assert.deepEqual(judgeFiles(listed, [asset, sums]), []);
  assert.match(judgeFiles(listed, [{ ...asset, digest: "sha256:bb" }])[0], /not the file of the release/);
  assert.match(judgeFiles(listed, [{ ...asset, size: 4 }])[0], /not the file of the release/);
  assert.match(judgeFiles(listed, [])[0], /not in the release/);
  assert.match(judgeFiles(listed, [asset, { ...asset, name: "b.rpm" }])[0], /b\.rpm is missing/);
});
