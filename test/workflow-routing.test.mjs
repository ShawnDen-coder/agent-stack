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
const pack = "node scripts/package-npm.mjs";
const verify = "node scripts/verify-locked-pi-package.mjs release/package.tgz";

function assertPackedBeforeVerification(steps) {
  const packIndex = steps.findIndex((step) => step.run === pack);
  const verifyIndex = steps.findIndex((step) => step.run === verify);
  assert(
    packIndex >= 0 && verifyIndex > packIndex,
    "Verify the actual packed tarball after packaging",
  );
  return verifyIndex;
}

test("Check and Release validate the packed tarball before it is uploaded", async () => {
  const check = await workflow("check");
  assert(
    Object.hasOwn(check.on, "push") && Object.hasOwn(check.on, "pull_request"),
  );
  assertPackedBeforeVerification(check.jobs.check.steps);
  const release = await workflow("release");
  const steps = release.jobs["npm-artifact"].steps;
  const verifyIndex = assertPackedBeforeVerification(steps);
  const uploadIndex = steps.findIndex((step) =>
    step.uses?.startsWith("actions/upload-artifact@"),
  );
  assert(uploadIndex > verifyIndex, "Upload only after Pi verification");
  assert.match(steps[uploadIndex].with.path, /release\/package\.tgz/);
});

test("legacy smokes remain manual and npm publication is independent of SEA", async () => {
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
  const npmNeeds = release.jobs["publish-npm"].needs;
  assert(npmNeeds.includes("gate") && npmNeeds.includes("npm-artifact"));
  assert(!npmNeeds.includes("binary-artifact"));
  const releaseNeeds = release.jobs["github-release"].needs;
  for (const dependency of [
    "gate",
    "npm-artifact",
    "binary-artifact",
    "publish-npm",
  ])
    assert(releaseNeeds.includes(dependency));
  assert(
    !release.jobs["binary-artifact"].steps.some((step) =>
      /smoke-coding|smoke-herdr/.test(step.run ?? ""),
    ),
  );
});
