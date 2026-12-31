// @ts-check
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { readFileSync, writeFileSync } from "node:fs";
import { readRelease } from "./scripts/releases.mjs";
import { getRules } from "./src/lib/files.ts";
import { redirectsFile } from "./src/lib/github.ts";

/** @param {string} path */
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

/** The release and the candidate one app is offered, read from the file
    the app itself reads: the addresses it opens and the offer always name
    the same one.
    @param {string} app */
function offered(app) {
  const { problem, version, candidate } = readRelease(read(`public/releases/${app}.json`), app);
  if (version === undefined) throw new Error(`${app}.json: ${problem}`);
  return { version, candidate };
}

/** Writes _redirects into the built site, from the owner in
    src/lib/github.ts, so that the addresses the apps open follow the
    repositories wherever they live, and the files of each release. */
const redirects = {
  name: "gerfaut-redirects",
  hooks: {
    /** @param {{ dir: URL }} options */
    "astro:build:done": ({ dir }) => {
      const [android, desktop] = [offered("android"), offered("desktop")];
      const candidates = { android: android.candidate, desktop: desktop.candidate };
      const gets = getRules(
        JSON.parse(read("src/data/downloads.json")),
        { android: android.version, desktop: desktop.version },
        candidates,
      );
      writeFileSync(new URL("_redirects", dir), redirectsFile(candidates, gets));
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
