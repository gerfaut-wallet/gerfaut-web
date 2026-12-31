# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

The site behind gerfaut-wallet.com: static pages built with Astro and Tailwind, in the Toundra palette, with the Bricolage Grotesque, Instrument Sans and JetBrains Mono fonts served from the site itself.

### Added

- A home page built around one screenshot of the desktop app: a centered title, a download button that names the visitor's system, the picture in full width, then what the apps do, and how to check a release. On phones the header keeps Download in reach and folds the other entries behind a menu button.
- A download page that marks the card of the visitor's system, lists every file of the latest release with what it is for, shows what to click when a system stops the first launch, and gives the checksums, the minisign public key and the two commands to verify a file, the second written for the system of the visitor. When a release has no file for a system, the card links to the release page instead.
- The files of the apps, their checksums and the signature are served from downloads.gerfaut-wallet.com, so a download does not need GitHub, which keeps the same files. The build knows their names, sizes and dates: the page asks GitHub for nothing and works without scripts.
- A folded section on the download page with the files of the release candidate being tested, and how to check them. It is there only while there is one.
- /get/desktop/ and /get/android/ addresses, one for each kind of file, such as /get/desktop/linux-deb. Each leads to the file of the latest release, and /get/candidate/ to that of the release candidate.
- A privacy policy at /privacy, linked from the footer of every page: what the apps keep on the device, each request that leaves it and who receives it, what Tor covers, and what this site and its documentation send. The apps link to it from Settings › About.
- /releases/desktop.json and /releases/android.json, which name the latest version of each app. From version 0.1.1, the apps read them to tell you a new version is out, and the privacy policy says so.
- The files the apps read can carry the list of what is new in each version, signed with the key of the releases. The check of these files refuses a list that no app would show: one that is not signed, is for another version or app, or holds a link.
- Security headers on every page, with a Content Security Policy that allows no inline script or style.
- A sitemap and a 404 page.
- Wrangler 4.164.0. Its local runtime now brings undici 7.30.1 itself, so the site no longer has to force that version.
- The files the apps read can also name the release candidate being tested, for those who turned on `Include release candidates`. /candidate/desktop and /candidate/android lead to that candidate on the download page.
- Short addresses that lead to GitHub: /issues/desktop and /issues/android open the issues of each app, and /source/core, /source/desktop, /source/mobile, /source/web and /source/docs open each repository, or any page inside it.

### Changed

- The pages are built like the desktop app: a dark shell holds the header, the title and the footer, and a light sheet holds the content.
- What the apps do is told on one grid, a sentence and a piece of the app each, and the wallets you can bring are drawn on their way into Gerfaut, from left to right on a computer and downwards on a phone or a tablet. The pieces of the app are built in HTML, so they read at any size. They use the words, the figures and the colours of the current apps.
- The download page opens on one button for your system, with the size, the version and its date. Under it, the drawing that closes the home page carries the files of all four systems, each under its own logo and with a link to what to do if the first launch is stopped. On a Mac, it also says how to check a file that Safari has already unzipped.
- The pictures at the top of the home page, and the one that comes with a shared link, show the current apps.
- The screenshots of the desktop app open at full size. On a phone, the home page starts with the mobile app, large enough to read.
- The mobile app is shown in an Android phone drawn for the site, and the picture that comes with a shared link follows the new layout.
- The banner and the label about the public beta are gone from the header. The download page says it once, with the links to report a problem.
- The home page says where the code is and shows the minisign public key whole, with a button to copy it. The commands that check a file are on the download page.
- The home page ends on the four systems Gerfaut runs on, each a link to its files.
- The privacy policy has a table of contents on wide screens, and a box for each request that leaves your device.
- The site loads fonts cut to the Latin characters it uses, 112 KB instead of 365 KB. The full files keep their addresses.
- Every GitHub link leads to github.com/gerfaut-wallet.
