/** The files of the latest releases, as the download page lists them. */
import { latestReleaseApi, releaseDownloadPath } from "./github";

export type Slot = "android" | "linux" | "macos" | "windows";

type Asset = { name: string; browser_download_url: string; size: number };
export type Release = { tag_name: string; published_at?: unknown; assets: Asset[] };

/** One file to download: a short name, who it is for, its weight. */
export type File = { href: string; label: string; hint: string; size: string };

// A system lists every asset one of its kinds matches, in this order. The
// first is the one most of its visitors want.
//
// The release workflow of gerfaut-desktop names its files
// Gerfaut_<version>_amd64.AppImage, Gerfaut_<version>_amd64.deb,
// Gerfaut-<version>-1.x86_64.rpm, Gerfaut_<version>_x64-setup.exe and
// Gerfaut_<version>_universal.zip, which holds Gerfaut.app. Android has
// one .apk per processor.
type Kind = { pattern: RegExp; label: string; hint: string };
export const systems: Record<Slot, { repo: string; pattern: RegExp; processor?: string; kinds: Kind[] }> = {
  android: {
    repo: "gerfaut-mobile",
    pattern: /\.apk$/i,
    kinds: [
      { pattern: /arm64-v8a/i, label: "Most phones", hint: ".apk, sold since 2017" },
      { pattern: /armeabi-v7a/i, label: "Older phones", hint: ".apk, 32-bit ARM" },
      { pattern: /x86_64/i, label: "Chromebooks", hint: ".apk, Intel and AMD" },
    ],
  },
  linux: {
    repo: "gerfaut-desktop",
    pattern: /\.(appimage|deb|rpm)$/i,
    processor: "x86_64",
    kinds: [
      { pattern: /\.appimage$/i, label: "AppImage", hint: "Any distro, glibc 2.35+" },
      { pattern: /\.deb$/i, label: ".deb", hint: "Debian 12+, Ubuntu 22.04+" },
      { pattern: /\.rpm$/i, label: ".rpm", hint: "Fedora" },
    ],
  },
  macos: {
    repo: "gerfaut-desktop",
    pattern: /\.zip$/i,
    kinds: [{ pattern: /\.zip$/i, label: ".zip", hint: "Apple silicon and Intel" }],
  },
  windows: {
    repo: "gerfaut-desktop",
    pattern: /\.exe$/i,
    kinds: [{ pattern: /\.exe$/i, label: ".exe", hint: "Installer, 64-bit" }],
  },
};

/** What GitHub said about the latest release: the release itself, "none"
    when there is no release yet (a 404), or "error" when the answer never
    came or made no sense: offline, rate limited, down. */
export type Latest = Release | "none" | "error";

// GitHub answers in well under a second. A request still open after ten
// is not going to answer, and the page points at the releases instead of
// waiting for as long as the browser does.
const PATIENCE = 10_000;

export async function latest(repo: string): Promise<Latest> {
  try {
    const res = await fetch(latestReleaseApi(repo), {
      headers: { Accept: "application/vnd.github+json" },
      // Safari before 16 has no AbortSignal.timeout: there the page waits
      // as long as the browser does, rather than never listing.
      signal: typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(PATIENCE) : undefined,
    });
    if (res.status === 404) return "none";
    if (!res.ok) return "error";
    const release = (await res.json()) as Release;
    return Array.isArray(release.assets) && typeof release.tag_name === "string" ? release : "error";
  } catch {
    return "error";
  }
}

function formatSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

/** The version of a release and the day it came out, in UTC, or the
    version alone without a usable date. */
export function versionFacts(release: Release): string[] {
  const date = typeof release.published_at === "string" ? new Date(release.published_at) : null;
  if (!date || Number.isNaN(date.getTime())) return [release.tag_name];
  const day = date.toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });
  return [release.tag_name, day];
}

// A link only ever leads to this repository's release files, whatever the
// answer says. The address is parsed first, so "..", "%2e%2e" or a
// backslash in it cannot step out of the release folder.
function releaseFile(repo: string, address: unknown): string | null {
  if (typeof address !== "string") return null;
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  const inFolder = url.origin === "https://github.com" && url.pathname.startsWith(releaseDownloadPath(repo));
  return inFolder ? url.href : null;
}

/** The files a release has for a system, or "missing" when it has none,
    or "elsewhere" when GitHub lists some at an address that is not the
    release's own. An entry that is not a file, or whose name or size is
    not what GitHub sends, is left out: one odd entry never stops the
    rest from being listed. */
export function filesFor(slot: Slot, release: Release): File[] | "missing" | "elsewhere" {
  const { repo, pattern, kinds } = systems[slot];
  const assets = release.assets.filter(
    (asset) =>
      typeof asset === "object" &&
      asset !== null &&
      typeof asset.name === "string" &&
      typeof asset.size === "number" &&
      pattern.test(asset.name),
  );
  if (assets.length === 0) return "missing";
  const rank = (asset: Asset) => {
    const index = kinds.findIndex((kind) => kind.pattern.test(asset.name));
    return index === -1 ? kinds.length : index;
  };
  const files = assets
    .sort((a, b) => rank(a) - rank(b))
    .flatMap((asset) => {
      const href = releaseFile(repo, asset.browser_download_url);
      if (!href) return [];
      const kind = kinds[rank(asset)];
      return [{ href, label: kind?.label ?? asset.name, hint: kind?.hint ?? "", size: formatSize(asset.size) }];
    });
  return files.length > 0 ? files : "elsewhere";
}
