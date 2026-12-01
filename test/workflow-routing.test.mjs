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

test("master versions dispatch Release on the generated tag", async () => {
  const version = await workflow("version");
  assert.deepEqual(version.on, { push: { branches: ["master"] } });
  const { dispatch } = version.jobs;
  assert.equal(dispatch.needs, "version");
  assert.equal(dispatch.if, "needs.version.outputs.tag != ''");
  const [step] = dispatch.steps;
  assert.match(step.env.RELEASE_TAG, /needs\.version\.outputs\.tag/);
  assert.match(
    step.run,
    /gh workflow run release\.yml .*--ref "\$RELEASE_TAG"/,
  );

  const release = await workflow("release");
  assert(Object.hasOwn(release.on, "workflow_dispatch"));
  assert.deepEqual(release.on.push.tags, ["[0-9]*"]);
  assert.match(release.jobs.gate.if, /github.ref_type == 'tag'/);
});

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
  assert.deepEqual(release.concurrency, {
    group: "agent-stack-release",
    queue: "max",
  });
  const steps = release.jobs["npm-artifact"].steps;
  const verifyIndex = assertPackedBeforeVerification(steps);
  const exercises = steps.findIndex(
    (s) => s.uses === "./.github/actions/verify-engineering",
  );
  assert(exercises > verifyIndex);
  const uploadIndex = steps.findIndex((step) =>
    step.uses?.startsWith("actions/upload-artifact@"),
  );
  assert(uploadIndex > exercises, "Upload only after Pi verification");
  assert.match(steps[uploadIndex].with.path, /release\/package\.tgz/);
});

test("publication and GitHub Release consume the verified npm artifact", async () => {
  const { jobs } = await workflow("release");
  assert.deepEqual(jobs["publish-npm"].needs, ["gate", "npm-artifact"]);
  assert(jobs["github-release"].needs.includes("publish-npm"));
  for (const name of ["publish-npm", "github-release"]) {
    const download = jobs[name].steps.find((step) =>
      step.uses?.startsWith("actions/download-artifact@"),
    );
    assert.equal(download.with.name, "npm-package");
    assert.equal(download.with.path, "release");
  }
});
