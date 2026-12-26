/** What proves that a file is the one the author published. The home and
    the download page show the same key and the same commands. */
export const minisignKey = "RWTz3c4gUmglCX5Uvjthigz1ts3TS3ZSdhRNpFgOJRW/Wr4XjGlqTR3O";

export const checkSignature = `minisign -Vm SHA256SUMS -P ${minisignKey}`;

/** The same check with what each system has: the first two print OK after
    the name of the file, PowerShell lists the file when its hash is in the
    signed list, and nothing otherwise. */
export const checkFile = {
  linux: "sha256sum --check SHA256SUMS --ignore-missing",
  macos: "shasum -a 256 --check SHA256SUMS --ignore-missing",
  windows: "Get-FileHash Gerfaut_*.exe | Where-Object { Select-String $_.Hash SHA256SUMS }",
} as const;
