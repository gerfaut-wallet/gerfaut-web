/** Whether an answer that never comes is a failure: in CI, where a re-run
    settles it. */
export const strict = Boolean(process.env.CI);

/** GitHub's answer for one address: its status and its body, or why there
    is none. */
export async function ask(url) {
  const headers = { accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) });
    const { status } = response;
    return { status, body: status === 200 ? await response.json() : null };
  } catch (error) {
    return { unknown: error.cause?.message ?? error.message };
  }
}
