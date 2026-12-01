import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const tmp = mkdtempSync(join(tmpdir(), "agent-stack-release-pack-"));
try {
  const source = join(tmp, "package.tgz");
  execFileSync(
    "pnpm",
    ["pack", "--skip-manifest-obfuscation", "--out", source],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  execFileSync(process.execPath, ["scripts/verify-package.mjs", source], {
    stdio: "inherit",
  });
  mkdirSync("release", { recursive: true });
  const destination = resolve("release", "package.tgz");
  copyFileSync(source, destination);
  execFileSync(
    process.execPath,
    ["scripts/publish-npm.mjs", "release/package.tgz", "--dry-run"],
    { stdio: "inherit" },
  );
  execFileSync(
    process.execPath,
    ["scripts/check-artifact.mjs", "write", destination],
    { stdio: "inherit" },
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
