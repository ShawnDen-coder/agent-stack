import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

if (process.argv.length !== 3)
  throw Error("Usage: node scripts/verify-locked-pi-package.mjs TARBALL");
if (process.platform === "win32")
  throw Error("Locked Pi tarball verification requires macOS or Linux");
const root = resolve(import.meta.dirname, "..");
const archive = resolve(process.argv[2]);
const versions = ["1.5.2", "1.10.0"];
for (const version of versions) {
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
        `@earendil-works/pi-coding-agent@${version}`,
      ],
      { cwd: root, stdio: "inherit" },
    );
    console.log(`Checking Pi ${version} against the candidate tarball`);
    const entry = join(temporary, "node_modules", ".bin", "pi");
    execFileSync(
      process.execPath,
      [join(root, "scripts/verify-pi-package.mjs"), archive, entry],
      { cwd: root, stdio: "inherit" },
    );
    if (version === "1.10.0") {
      execFileSync(
        process.execPath,
        [join(root, "scripts/verify-pi-lifecycle.mjs"), archive, entry],
        { cwd: root, stdio: "inherit" },
      );
    }
  } finally {
    rmSync(temporary, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 200,
    });
  }
}
