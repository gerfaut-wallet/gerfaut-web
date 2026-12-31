// The list of what is new in a version, which a release file carries
// beside the tag. The apps show it only when it is signed with the key
// that signs the releases, and drop the whole list when one rule is
// broken. The same rules here, so that a list no app would show never
// goes online.
import { createHash, createPublicKey, verify } from "node:crypto";

/** The key the releases are signed with, as the download page gives it. */
export const releaseKey = "RWTz3c4gUmglCX5Uvjthigz1ts3TS3ZSdhRNpFgOJRW/Wr4XjGlqTR3O";

const base64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const decode = (text, size) => {
  if (!base64.test(text)) return undefined;
  const bytes = Buffer.from(text, "base64");
  return bytes.length === size ? bytes : undefined;
};

/** Whether `signature`, the text of a .minisig file, is the one `key`
    made of `text`, its comment included. */
export function isSigned(text, signature, key = releaseKey) {
  const lines = signature.split("\n");
  if (lines.length !== 5 || lines[4] !== "") return false;
  const [untrusted, signed, trusted, sealed] = lines;
  if (!untrusted.startsWith("untrusted comment: ") || !trusted.startsWith("trusted comment: ")) {
    return false;
  }
  const holder = decode(key, 42);
  const made = decode(signed, 74);
  const seal = decode(sealed, 64);
  if (!holder || !made || !seal) return false;
  // "ED" signs the hash of the text. The older form is never ours.
  if (made.toString("latin1", 0, 2) !== "ED" || !made.subarray(2, 10).equals(holder.subarray(2, 10))) {
    return false;
  }
  const point = createPublicKey({
    key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), holder.subarray(10)]),
    format: "der",
    type: "spki",
  });
  const mark = made.subarray(10);
  const comment = Buffer.from(trusted.slice("trusted comment: ".length), "utf8");
  return (
    verify(null, createHash("blake2b512").update(text, "utf8").digest(), point, mark) &&
    verify(null, Buffer.concat([mark, comment]), point, seal)
  );
}

// A colon with no space after it, an e-mail, a name with a domain, four
// numbers with dots, an angle bracket, a backquote.
const addressOrMarkup = /[<>`@]|:[^ ]|[A-Za-z0-9]\.[A-Za-z]{2}|[0-9]+(?:\.[0-9]+){3}/;

/** What is wrong with `text` as the list of `tag` for `app`, or nothing. */
export function listProblem(text, app, tag) {
  const head = `gerfaut-notes 1\napp ${app}\nversion ${tag.slice(1)}\n`;
  if (!text.startsWith(head)) return `is not for ${app} ${tag}`;
  if (!text.endsWith("\n")) return "has a last line that does not end";
  const lines = text.slice(head.length, -1).split("\n");
  if (lines.length > 5) return "has more than 5 lines";
  for (const line of lines) {
    if (line.length === 0 || line.length > 80) return "has a line that is empty or over 80 characters";
    if (!/^[ -~]+$/.test(line)) return "has more than plain text";
    if (line.split(" ").some((word) => word.length === 0 || word.length > 30)) {
      return "has a space too many, or a word over 30 characters";
    }
    if (addressOrMarkup.test(line)) return `has an address or markup: ${JSON.stringify(line)}`;
  }
  return undefined;
}
