# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

The site behind gerfaut-wallet.com: static pages built with Astro and Tailwind, in the Toundra palette, with the Bricolage Grotesque, Instrument Sans and JetBrains Mono fonts served from the site itself.

### Added

- A home page built around one screenshot of the desktop app: a centered title, a download button that names the visitor's system, the picture in full width, then seven short sections with real screenshots of the apps at their true size, and one more on how to build from source. On phones the header keeps Download in reach and folds the other entries behind a menu button.
- A download page that reads the latest mobile and desktop releases from the GitHub API, marks the card of the visitor's system, lists every file with what it is for, says how to get past Gatekeeper and SmartScreen on the first launch, and gives the checksum manifest and the minisign command to verify it. When a release has no file for a system, or GitHub does not answer, the card links to the release page instead.
- A privacy policy at /privacy, linked from the footer of every page: what the apps keep on the device, each request that leaves it and who receives it, what Tor covers, and what this site and its documentation send. The apps link to it from Settings › About.
- /releases/desktop.json and /releases/android.json, which name the latest version of each app. From version 0.1.1, the apps read them to tell you a new version is out, and the privacy policy says so.
- Security headers on every page, with a Content Security Policy that allows no inline script or style.
- A sitemap and a 404 page.
- Wrangler 4.164.0. Its local runtime now brings undici 7.30.1 itself, so the site no longer has to force that version.
- Short addresses that lead to GitHub: /issues/desktop and /issues/android open the issues of each app, and /source/core, /source/desktop, /source/mobile, /source/web and /source/docs open each repository, or any page inside it.

### Changed

- The pages are built like the desktop app: a dark shell holds the header, the title and the footer, and a light sheet holds the content. On a wide screen, each feature has its words on the left, and the app stays in one place on the right.
- The download page offers the file for your system under its title, with its size and what to know before the first launch. The other systems and files are listed below.
- The screenshots of the desktop app open at full size. On a phone, the home page starts with the mobile app, large enough to read, and each feature shows its screenshot right after the line that announces it.
- The mobile app is shown in an Android phone drawn for the site, and the picture that comes with a shared link follows the new layout.
- The banner and the label about the public beta are gone from the header. The download page says it once, with the links to report a problem.
- The minisign public key on the home page stays on one line on a phone, and the terminal around it scrolls.
- The privacy policy has a table of contents on wide screens, and a box for each request that leaves your device.
- The site loads fonts cut to the Latin characters it uses, 112 KB instead of 365 KB. The full files keep their addresses.
- Every GitHub link leads to github.com/gerfaut-wallet.
