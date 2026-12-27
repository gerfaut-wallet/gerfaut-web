// @ts-check
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { readFileSync, writeFileSync } from "node:fs";
import { readRelease } from "./scripts/releases.mjs";
import { redirectsFile } from "./src/lib/github.ts";

/** The release candidate one app is offered, read from the file the app
    itself reads: the redirect and the offer always name the same one.
    @param {string} app */
function candidate(app) {
  const file = new URL(`public/releases/${app}.json`, import.meta.url);
  const release = readRelease(readFileSync(file, "utf8"));
  if (release.problem) throw new Error(`${app}.json: ${release.problem}`);
  return release.candidate;
}

/** Writes _redirects into the built site, from the owner in
    src/lib/github.ts, so that the addresses the apps open follow the
    repositories wherever they live. */
const redirects = {
  name: "gerfaut-redirects",
  hooks: {
    /** @param {{ dir: URL }} options */
    "astro:build:done": ({ dir }) => {
      const candidates = { desktop: candidate("desktop"), android: candidate("android") };
      writeFileSync(new URL("_redirects", dir), redirectsFile(candidates));
    },
  },
};

export default defineConfig({
  site: "https://gerfaut-wallet.com",
  trailingSlash: "never",
  // download.html rather than download/index.html: the host serves the
  // first at /download, the address every link and the sitemap use,
  // and moves the second to /download/.
  build: { format: "file" },
  // Sentences run over several lines and around links in the markup.
  // JSX whitespace rules, the default since Astro 7, would glue their
  // words together; this keeps the space HTML would show.
  compressHTML: true,
  integrations: [sitemap(), redirects],
  vite: {
    plugins: [tailwindcss()],
    build: {
      // Every script and stylesheet stays in its own file: the CSP in
      // public/_headers allows 'self' and nothing inline.
      assetsInlineLimit: 0,
      // Lightning CSS, the default since Vite 8, writes every media query
      // in the range syntax, (width>=768px), which Safari reads only from
      // 16.4. esbuild writes them as min-width, which every browser reads.
      cssMinify: "esbuild",
    },
  },
});
