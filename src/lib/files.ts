/** The files of the releases on offer, and the addresses they are
    downloaded from. src/data/downloads.json lists them: the site names a
    file, its size and its hash without asking anyone. */
import type { Candidates } from "./github";

export type App = "android" | "desktop";
export type Slot = "android" | "linux" | "macos" | "windows";

type Asset = { name: string; size: number; sha256: string };
export type Release = { date: string; files: Asset[] };
/** The releases of each app, by tag. */
export type Downloads = Record<App, Record<string, Release>>;

/** One file to download: a short name, who it is for, its weight. */
export type File = { href: string; label: string; hint: string; size: string };

/** Where every file is served, as <app>/<tag>/<name>. */
const HOST = "https://downloads.gerfaut-wallet.com";

export const fileUrl = (app: App, tag: string, name: string) => `${HOST}/${app}/${tag}/${name}`;

// A system lists the file of each of its kinds, in this order. The first
// is the one most of its visitors want. `get` ends the address an
// installed app opens for that kind, /get/<app>/<get>: it never changes.
//
// The release workflow of gerfaut-desktop names its files
// Gerfaut_<version>_amd64.AppImage, Gerfaut_<version>_amd64.deb,
// Gerfaut-<version>-1.x86_64.rpm, Gerfaut_<version>_x64-setup.exe and
// Gerfaut_<version>_universal.zip, which holds Gerfaut.app. Android has
// one .apk per processor.
type Kind = { get: string; ending: string; label: string; hint: string };
export const systems: Record<Slot, { app: App; repo: string; name: string; processor?: string; kinds: Kind[] }> = {
  android: {
    app: "android",
    repo: "gerfaut-mobile",
    name: "Android",
    kinds: [
      { get: "arm64-v8a", ending: "-arm64-v8a.apk", label: "Most phones", hint: ".apk, sold since 2017" },
      { get: "armeabi-v7a", ending: "-armeabi-v7a.apk", label: "Older phones", hint: ".apk, 32-bit ARM" },
      { get: "x86_64", ending: "-x86_64.apk", label: "Chromebooks", hint: ".apk, Intel and AMD" },
    ],
  },
  linux: {
    app: "desktop",
    repo: "gerfaut-desktop",
    name: "Linux",
    processor: "x86_64",
    kinds: [
      { get: "linux-appimage", ending: ".AppImage", label: "AppImage", hint: "Any distro, glibc 2.35+" },
      { get: "linux-deb", ending: ".deb", label: ".deb", hint: "Debian 12+, Ubuntu 22.04+" },
      { get: "linux-rpm", ending: ".rpm", label: ".rpm", hint: "Fedora" },
    ],
  },
  macos: {
    app: "desktop",
    repo: "gerfaut-desktop",
    name: "macOS",
    kinds: [{ get: "macos", ending: ".zip", label: ".zip", hint: "Apple silicon and Intel" }],
  },
  windows: {
    app: "desktop",
    repo: "gerfaut-desktop",
    name: "Windows",
    kinds: [{ get: "windows", ending: ".exe", label: ".exe", hint: "Installer, 64-bit" }],
  },
};

export const slots = Object.keys(systems) as Slot[];

function formatSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

/** The release of a tag. A tag the list does not have stops the build:
    the page would offer a version nobody can download. */
export function releaseOf(downloads: Downloads, app: App, tag: string): Release {
  const release = downloads[app][tag];
  if (!release) throw new Error(`src/data/downloads.json has no files for ${app} ${tag}`);
  return release;
}

/** The day a release came out, as the page writes it. */
export const dayOf = (release: Release) =>
  new Date(release.date).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });

/** The files a release has for a system: none when it was published
    without that system. */
export function filesFor(slot: Slot, tag: string, release: Release): File[] {
  const { app, kinds } = systems[slot];
  return kinds.flatMap(({ ending, label, hint }) => {
    const file = release.files.find(({ name }) => name.endsWith(ending));
    return file ? [{ href: fileUrl(app, tag, file.name), label, hint, size: formatSize(file.size) }] : [];
  });
}

/** Where the button of an installed app leads, for every kind of file:
    /get/<app>/<kind> to that file of the current release, and
    /get/candidate/<app>/<kind> to that of the release candidate. The app
    names what it runs on and the site names the version. Without the
    file, to the download page. */
export function getRules(downloads: Downloads, releases: Record<App, string>, candidates: Candidates): [string, string][] {
  return slots.flatMap((slot) => {
    const { app, kinds } = systems[slot];
    const target = (tag: string | undefined, ending: string) => {
      const file = tag && releaseOf(downloads, app, tag).files.find(({ name }) => name.endsWith(ending));
      return tag && file ? fileUrl(app, tag, file.name) : `/download#${slot}`;
    };
    return kinds.flatMap(({ get, ending }): [string, string][] => [
      [`/get/${app}/${get}`, target(releases[app], ending)],
      [`/get/candidate/${app}/${get}`, target(candidates[app], ending)],
    ]);
  });
}
