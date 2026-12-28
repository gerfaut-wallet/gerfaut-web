// What makes a release file right, without the disk or the network:
// check-releases.mjs brings the files and GitHub's answers.

const tag = /^v(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/;
const candidateTag = /^(v[0-9.]+)-rc\.[1-9][0-9]{0,3}$/;

/** The version vX.Y.Z-rc.N prepares, vX.Y.Z, or nothing when the text is
    not the tag of a release candidate. */
function releaseOf(text) {
  const release = candidateTag.exec(text)?.[1];
  return release !== undefined && tag.test(release) ? release : undefined;
}

/** The repository whose releases each file announces. */
export const repositories = {
  "android.json": "gerfaut-mobile",
  "desktop.json": "gerfaut-desktop",
};

/** What is wrong with the text of one file, or the version it names, and
    the release candidate beside it when there is one. The candidate comes
    after the release: one left there once its version is out, or older,
    is refused. */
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
  const { tag_name: version, candidate_tag_name: candidate, ...others } = release;
  if (Object.keys(others).length > 0) {
    return { problem: `holds ${JSON.stringify(Object.keys(others))}, which no app reads` };
  }
  if (typeof version !== "string" || !tag.test(version)) {
    return { problem: `tag_name ${JSON.stringify(version)} is not vX.Y.Z` };
  }
  if (!Object.hasOwn(release, "candidate_tag_name")) return { version };
  const prepared = typeof candidate === "string" ? releaseOf(candidate) : undefined;
  if (prepared === undefined) {
    return { problem: `candidate_tag_name ${JSON.stringify(candidate)} is not vX.Y.Z-rc.N` };
  }
  if (!isAhead(prepared, version)) {
    return { problem: `${candidate} does not come after ${version}: take it out` };
  }
  return { version, candidate };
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
    site may follow a release later. */
export function judge(version, latest, strict) {
  if (latest.problem) return { problem: latest.problem };
  if (latest.unknown) return unsure(version, latest.unknown, strict);
  if (isAhead(version, latest.version)) {
    return { problem: `${version} is ahead of ${latest.version}, the latest published release` };
  }
  return {};
}

/** The problem with offering `candidate` when GitHub's answer for that
    release is `status` and `body`, or the warning, or nothing. It has to
    be published, as a pre-release: a release under that tag would show
    on the download page. */
export function judgeCandidate(candidate, status, body, strict) {
  if (status === 404) return { problem: `${candidate} is not published` };
  if (status !== 200) return unsure(candidate, `GitHub answered ${status}`, strict);
  if (body?.tag_name !== candidate || body.draft !== false || body.prerelease !== true) {
    return { problem: `${candidate} is not published as a pre-release` };
  }
  return {};
}

/** When GitHub could not be asked, a strict run fails and any other
    warns. */
export function unsure(version, why, strict) {
  const said = `${version} was not compared to a published release: ${why}`;
  return strict ? { problem: said } : { warning: said };
}
