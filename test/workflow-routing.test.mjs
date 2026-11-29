import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parse } from "yaml";

async function workflow(name) {
  return parse(
    await readFile(
      new URL(`../.github/workflows/${name}.yml`, import.meta.url),
      "utf8",
    ),
  );
}

test("Check exercises the packed Pi package and retains cross-platform CLI checks", async () => {
  const check = await workflow("check");
  assert.ok(Object.hasOwn(check.on, "push"));
  assert.ok(Object.hasOwn(check.on, "pull_request"));
  const job = check.jobs.check;
  assert.deepEqual(job.strategy.matrix.os, [
    "ubuntu-latest",
    "macos-15",
    "windows-latest",
  ]);
  const steps = job.steps;
  assert(steps.some((step) => step.run === "pnpm check"));
  assert(steps.some((step) => step.run === "node scripts/package-npm.mjs"));
  assert(
    steps.some(
      (step) =>
        step.run === "npm pack --dry-run --ignore-scripts" &&
        step.if === "runner.os == 'Windows'",
    ),
  );
  const pi = steps.find(
    (step) =>
      step.run ===
      "node scripts/verify-locked-pi-package.mjs release/package.tgz",
  );
  assert.equal(pi?.if, "runner.os == 'Linux'");
});

test("manual smoke workflows and release dependencies preserve delivery boundaries", async () => {
  for (const name of [
    "binary",
    "coding-macos",
    "herdr-macos",
    "herdr-windows",
  ]) {
    const value = await workflow(name);
    assert.deepEqual(Object.keys(value.on), ["workflow_dispatch"]);
  }
  const release = await workflow("release");
  assert.deepEqual(release.jobs["publish-npm"].needs, ["gate", "npm-artifact"]);
  assert.deepEqual(release.jobs["github-release"].needs, [
    "gate",
    "npm-artifact",
    "binary-artifact",
    "publish-npm",
  ]);
  assert.equal(release.jobs["publish-npm"].permissions.packages, "write");
  assert.equal(release.jobs["github-release"].permissions.contents, "write");
  assert(
    release.jobs["npm-artifact"].steps.some(
      (step) =>
        step.run ===
        "node scripts/verify-locked-pi-package.mjs release/package.tgz",
    ),
  );
  assert(
    !release.jobs["binary-artifact"].steps.some((step) =>
      /smoke-coding|smoke-herdr/.test(step.run ?? ""),
    ),
  );
  assert.equal(
    release.jobs["binary-artifact"].strategy.matrix.include.length,
    4,
  );
  assert(
    release.jobs["binary-artifact"].steps.some((step) =>
      /scripts\/package-binary\.mjs/.test(step.run ?? ""),
    ),
  );
  assert(
    release.jobs["publish-npm"].steps.some((step) =>
      /check-artifact\.mjs verify release\/package\.tgz/.test(step.run ?? ""),
    ),
  );
});
