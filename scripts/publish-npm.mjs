import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  confirmRegistryChannel,
  registry,
  registryDecision,
} from "./lib/npm-release.mjs";

const [path, mode] = process.argv.slice(2);
if (
  !path ||
  (mode !== undefined && mode !== "--dry-run") ||
  process.argv.length > 4
)
  throw new Error("Usage: publish-npm.mjs TARBALL [--dry-run]");
const tarball = resolve(path);
const { name, version } = JSON.parse(readFileSync("package.json", "utf8"));
const dryRun = mode === "--dry-run";
const query = () =>
  registryDecision({
    name,
    version,
    tarball,
    token: process.env.NODE_AUTH_TOKEN,
  });
const decision = dryRun
  ? { action: "publish", tag: version.includes("-") ? "next" : "latest" }
  : await query();
if (decision.action === "tag") {
  // Only an already verified, byte-identical package can reach this branch.
  execFileSync(
    "npm",
    [
      "dist-tag",
      "add",
      `${name}@${version}`,
      decision.tag,
      "--registry",
      registry,
    ],
    { stdio: "inherit" },
  );
} else if (decision.action === "skip") {
  console.log(`${name}@${version} already exists with identical integrity`);
} else {
  execFileSync(
    "npm",
    [
      "publish",
      tarball,
      ...(dryRun ? ["--dry-run", "--offline"] : []),
      "--ignore-scripts",
      "--tag",
      decision.tag,
      "--registry",
      registry,
    ],
    { stdio: "inherit" },
  );
}
if (!dryRun && decision.action !== "skip")
  await confirmRegistryChannel(query, decision.tag);
if (!dryRun && process.env.GITHUB_OUTPUT)
  appendFileSync(process.env.GITHUB_OUTPUT, `dist_tag=${decision.tag}\n`);
