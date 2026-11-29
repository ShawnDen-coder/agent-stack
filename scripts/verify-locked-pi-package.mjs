import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

if (process.argv.length !== 3)
  throw Error("Usage: node scripts/verify-locked-pi-package.mjs TARBALL");
if (process.platform === "win32")
  throw Error("Locked Pi tarball verification requires macOS or Linux");
const root = resolve(import.meta.dirname, "..");
const archive = resolve(process.argv[2]);
const lock = JSON.parse(
  readFileSync(join(root, "stack/stack.lock.json"), "utf8"),
);
const matches = lock.components.filter((item) => item.component === "pi");
const pi = matches[0];
if (
  matches.length !== 1 ||
  pi.source?.type !== "npm" ||
  pi.source?.package !== "@earendil-works/pi-coding-agent" ||
  !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(pi.version)
)
  throw Error("Invalid locked Pi identity or version");
const temporary = mkdtempSync(join(tmpdir(), "agent-stack-locked-pi-"));
try {
  execFileSync(
    "npm",
    [
      "install",
      "--prefix",
      temporary,
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--package-lock=false",
      "--registry=https://registry.npmjs.org",
      `@earendil-works/pi-coding-agent@${pi.version}`,
    ],
    { cwd: root, stdio: "inherit" },
  );
  const entry = join(temporary, "node_modules", ".bin", "pi");
  execFileSync(
    process.execPath,
    [join(root, "scripts/verify-pi-package.mjs"), archive, entry],
    { cwd: root, stdio: "inherit" },
  );
} finally {
  rmSync(temporary, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
