// What makes a release file right, without the disk or the network:
// check-releases.mjs brings the files and GitHub's answers.

const tag = /^v(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/;

/** The repository whose releases each file announces. */
export const repositories = {
  "android.json": "gerfaut-mobile",
  "desktop.json": "gerfaut-desktop",
};

/** What is wrong with the text of one file, or the version it names. */
export function readRelease(text) {
  let release;
  try {
    release = JSON.parse(text);
  } catch (error) {
    return { problem: `not JSON (${error.message})` };
  }
  if (release === null || typeof release !== "object" || Array.isArray(release)) {
    return { problem: "not an object" };
  }
  const keys = Object.keys(release);
  if (keys.length !== 1 || keys[0] !== "tag_name") {
    return { problem: `holds ${JSON.stringify(keys)}, not only tag_name` };
  }
  if (typeof release.tag_name !== "string" || !tag.test(release.tag_name)) {
    return { problem: `tag_name ${JSON.stringify(release.tag_name)} is not vX.Y.Z` };
  }
  return { version: release.tag_name };
}

/** Whether vX.Y.Z `a` is higher than `b`, number by number. */
export function isAhead(a, b) {
  const [x, y] = [a, b].map((version) => tag.exec(version).slice(1).map(Number));
  const first = x.findIndex((part, i) => part !== y[i]);
  return first !== -1 && x[first] > y[first];
}

/** What GitHub's answer for releases/latest says: the version published
    last, that there is none, or that nothing was learnt. */
export function readLatest(status, body) {
  if (status === 404) return { problem: "no release is published" };
  if (status !== 200) return { unknown: `GitHub answered ${status}` };
  if (typeof body?.tag_name !== "string" || !tag.test(body.tag_name)) {
    return { problem: "the latest release has no vX.Y.Z tag" };
  }
  return { version: body.tag_name };
}

/** The problem with announcing `version` when releases/latest gave
    `latest`, or the warning, or nothing. An older version is fine: the
    site may follow a release later. When GitHub could not be asked, a
    strict run fails and any other warns. */
export function judge(version, latest, strict) {
  if (latest.problem) return { problem: latest.problem };
  if (latest.unknown) {
    const said = `${version} was not compared to a published release: ${latest.unknown}`;
    return strict ? { problem: said } : { warning: said };
  }
  if (isAhead(version, latest.version)) {
    return { problem: `${version} is ahead of ${latest.version}, the latest published release` };
  }
  return {};
}
