import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ensureRelease } from "../scripts/github-release.mjs";

test("release retries accept only a published matching channel and identical downloaded assets", () => {
  const root = mkdtempSync(join(tmpdir(), "release-test-"));
  const file = join(root, "package.tgz");
  const tag = "1.2.0-rc.1";
  writeFileSync(file, "verified");
  try {
    let contents = "verified";
    const info = { tagName: tag, isDraft: false, isPrerelease: true };
    let createStatus = 0;
    const gh = (args) => {
      if (args[1] === "create") {
        assert(args.includes("--verify-tag") && args.includes("--prerelease"));
        return { status: createStatus, stderr: "already exists" };
      }
      if (args[1] === "view")
        return { status: 0, stdout: JSON.stringify(info) };
      assert.equal(args[1], "download");
      writeFileSync(
        join(args[args.indexOf("--dir") + 1], "package.tgz"),
        contents,
      );
      return { status: 0 };
    };
    ensureRelease(tag, [file], gh);
    createStatus = 1;
    ensureRelease(tag, [file], gh);
    contents = "changed";
    assert.throws(() => ensureRelease(tag, [file], gh), /asset differs/);
    info.isDraft = true;
    assert.throws(() => ensureRelease(tag, [file], gh), /published release/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a stable backfill does not become the latest GitHub release", () => {
  let createArgs;
  const stop = new Error("stop after inspecting create");
  assert.throws(
    () =>
      ensureRelease(
        "1.2.0",
        [],
        (args) => {
          createArgs = args;
          throw stop;
        },
        "version-1.2.0",
      ),
    (error) => error === stop,
  );
  assert(createArgs.includes("--latest=false"));
  assert(!createArgs.includes("--prerelease"));
});
