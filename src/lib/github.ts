/** Where the code of Gerfaut lives on GitHub. Every GitHub address of the
    site, and the redirects written next to it at build time, start from
    GITHUB_OWNER: moving the repositories to another account means
    changing this one line. */
export const GITHUB_OWNER = "gerfaut-wallet";

const GITHUB = "https://github.com";

/** The account page: https://github.com/<owner>. */
export const ownerUrl = `${GITHUB}/${GITHUB_OWNER}`;

/** The account as the page writes it out: github.com/<owner>. */
export const ownerLabel = `github.com/${GITHUB_OWNER}`;

/** A repository, or a page inside it: repoUrl("gerfaut-web", "issues"). */
export function repoUrl(repo: string, path = ""): string {
  const base = `${ownerUrl}/${repo}`;
  return path ? `${base}/${path.replace(/^\/+/, "")}` : base;
}

/** The GitHub API answer for the latest release of a repository. */
export function latestReleaseApi(repo: string): string {
  return `https://api.github.com/repos/${GITHUB_OWNER}/${repo}/releases/latest`;
}

/** The GitHub API answer for the release of a tag: its files, each with
    its size and its hash. */
export function releaseApi(repo: string, tag: string): string {
  return `https://api.github.com/repos/${GITHUB_OWNER}/${repo}/releases/tags/${tag}`;
}

/** The repositories /source/<name> leads to, as gerfaut-<name>. */
export const SOURCE_REPOS = ["core", "desktop", "mobile", "web", "docs"] as const;

/** The tag of the release candidate each app is testing, when there is
    one. */
export type Candidates = { desktop?: string; android?: string };

/** The _redirects file of the host (Cloudflare Pages). The apps open
    /issues/desktop, /issues/android, /candidate/desktop, /candidate/android
    and the addresses of `gets`, so none of these ever changes; the targets
    of the first two follow GITHUB_OWNER. /candidate leads to the release
    candidate on the download page, or to the page itself with none to
    test. 302, never 301: a permanent redirect stays in browser caches
    after its target changes. */
export function redirectsFile(candidates: Candidates, gets: [string, string][] = []): string {
  const rules: [string, string][] = [
    ["/issues/desktop", repoUrl("gerfaut-desktop", "issues")],
    ["/issues/android", repoUrl("gerfaut-mobile", "issues")],
    ["/candidate/desktop", candidates.desktop ? "/download#candidate" : "/download"],
    ["/candidate/android", candidates.android ? "/download#candidate" : "/download#android"],
    ...gets,
  ];
  for (const name of SOURCE_REPOS) {
    rules.push([`/source/${name}`, repoUrl(`gerfaut-${name}`)]);
    rules.push([`/source/${name}/*`, repoUrl(`gerfaut-${name}`, ":splat")]);
  }
  const lines = rules.map(([from, to]) => `${from} ${to} 302`);
  return `# Written by astro.config.mjs from src/lib/github.ts and src/lib/files.ts.\n${lines.join("\n")}\n`;
}
