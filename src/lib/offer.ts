/** What the site offers now, read when it is built: the release and the
    release candidate of each app, as public/releases names them, with
    their files. */
import { readRelease } from "../../scripts/releases.mjs";
import android from "../../public/releases/android.json?raw";
import desktop from "../../public/releases/desktop.json?raw";
import downloads from "../data/downloads.json";
import { filesFor, releaseOf, systems, type App, type Downloads, type File, type Release, type Slot } from "./files";

type Offered = { tag: string; release: Release };

function read(app: App, text: string): { current: Offered; candidate?: Offered } {
  const { problem, version, candidate } = readRelease(text, app);
  if (version === undefined) throw new Error(`${app}.json: ${problem}`);
  const of = (tag: string) => ({ tag, release: releaseOf(downloads as Downloads, app, tag) });
  return { current: of(version), candidate: candidate ? of(candidate) : undefined };
}

export const offer = { android: read("android", android), desktop: read("desktop", desktop) };

/** The files of a system in the current release, or in the candidate when
    its app has one. */
export function filesOf(slot: Slot, which: "current" | "candidate" = "current"): File[] {
  const offered = offer[systems[slot].app][which];
  return offered ? filesFor(slot, offered.tag, offered.release) : [];
}

/** The apps that have a release, or a candidate, with its tag. */
export function appsOf(which: "current" | "candidate") {
  return ([["android", "Android"], ["desktop", "Desktop"]] as const).flatMap(([app, name]) => {
    const offered = offer[app][which];
    return offered ? [{ app, name, tag: offered.tag }] : [];
  });
}
