/** What proves that a file is the one the author published. The home and
    the download page show the same key and the same commands. */
export const minisignKey = "RWTz3c4gUmglCX5Uvjthigz1ts3TS3ZSdhRNpFgOJRW/Wr4XjGlqTR3O";

export const checkSignature = `minisign -Vm SHA256SUMS -P ${minisignKey}`;

export const checkFile = "sha256sum --check SHA256SUMS --ignore-missing";
