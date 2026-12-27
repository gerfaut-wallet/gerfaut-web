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

/** The GitHub API answer for the release of a tag. */
export function releaseApi(repo: string, tag: string): string {
  return `https://api.github.com/repos/${GITHUB_OWNER}/${repo}/releases/tags/${tag}`;
}

/** The path under https://github.com that holds the files of every
    release of a repository. */
export function releaseDownloadPath(repo: string): string {
  return `/${GITHUB_OWNER}/${repo}/releases/download/`;
}

/** The repositories /source/<name> leads to, as gerfaut-<name>. */
export const SOURCE_REPOS = ["core", "desktop", "mobile", "web", "docs"] as const;

/** The tag of the release candidate each app is testing, when there is
    one. */
export type Candidates = { desktop?: string; android?: string };

/** The _redirects file of the host (Cloudflare Pages). The apps open
    /issues/desktop, /issues/android, /candidate/desktop and
    /candidate/android, so these addresses never change; the targets
    follow GITHUB_OWNER. The download page only has releases, so a
    candidate is downloaded from its own release on GitHub; with none to
    test, the address leads to the download page. 302, never 301: a
    permanent redirect stays in browser caches after its target
    changes. */
export function redirectsFile(candidates: Candidates): string {
  const candidate = (repo: string, tag: string | undefined, otherwise: string) =>
    tag ? repoUrl(repo, `releases/tag/${tag}`) : otherwise;
  const rules: [string, string][] = [
    ["/issues/desktop", repoUrl("gerfaut-desktop", "issues")],
    ["/issues/android", repoUrl("gerfaut-mobile", "issues")],
    ["/candidate/desktop", candidate("gerfaut-desktop", candidates.desktop, "/download")],
    ["/candidate/android", candidate("gerfaut-mobile", candidates.android, "/download#android")],
  ];
  for (const name of SOURCE_REPOS) {
    rules.push([`/source/${name}`, repoUrl(`gerfaut-${name}`)]);
    rules.push([`/source/${name}/*`, repoUrl(`gerfaut-${name}`, ":splat")]);
  }
  const lines = rules.map(([from, to]) => `${from} ${to} 302`);
  return `# Written by astro.config.mjs from src/lib/github.ts.\n${lines.join("\n")}\n`;
}
