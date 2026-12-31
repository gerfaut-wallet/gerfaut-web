// What makes src/data/downloads.json right, without the disk or the
// network: check-downloads.mjs brings the files and GitHub's answers.

/** What is wrong with the releases listed for one app, `listed` by tag,
    when its file names `release` and maybe `candidate`: the list has the
    files of these versions and of no other, since the host keeps no
    other. */
export function judgeListed(listed, { version, candidate }) {
  const named = [version, candidate].filter(Boolean);
  const problems = named.filter((tag) => !listed?.[tag]).map((tag) => `${tag} has no files`);
  const others = Object.keys(listed ?? {}).filter((tag) => !named.includes(tag));
  return [...problems, ...others.map((tag) => `${tag} is no longer offered: take it out`)];
}

/** What differs between the files listed for a release and the `assets`
    GitHub gives for it: the same names, but for the signed checksums, and
    each at the same size and the same hash. */
export function judgeFiles(files, assets) {
  const published = new Map(
    assets.filter(({ name }) => !name.startsWith("SHA256SUMS")).map((asset) => [asset.name, asset]),
  );
  const problems = [];
  for (const { name, size, sha256 } of files) {
    const asset = published.get(name);
    published.delete(name);
    if (!asset) problems.push(`${name} is not in the release`);
    else if (asset.size !== size || asset.digest !== `sha256:${sha256}`) problems.push(`${name} is not the file of the release`);
  }
  return [...problems, ...[...published.keys()].map((name) => `${name} is missing`)];
}
