import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

// A retry can encounter a release created before a previous connection failed.
export function ensureRelease(tag, files, gh, distTag) {
  const prerelease = tag.includes("-");
  const result = gh([
    "release",
    "create",
    tag,
    "--verify-tag",
    "--title",
    tag,
    "--generate-notes",
    ...(prerelease ? ["--prerelease"] : []),
    ...(prerelease || distTag !== "latest" ? ["--latest=false"] : []),
    ...files,
  ]);
  const checked = (...args) => {
    const r = gh(args);
    if (r.status !== 0)
      throw Error(r.stderr || "GitHub release verification failed");
    return r.stdout;
  };
  try {
    const info = JSON.parse(
      checked("release", "view", tag, "--json", "tagName,isDraft,isPrerelease"),
    );
    if (
      info.tagName !== tag ||
      info.isDraft !== false ||
      info.isPrerelease !== prerelease
    )
      throw Error(
        `Expected the published release and matching channel for ${tag}`,
      );
    const temp = mkdtempSync(join(tmpdir(), "ghr-assets-"));
    try {
      checked(
        "release",
        "download",
        tag,
        "--dir",
        temp,
        ...files.flatMap((file) => ["--pattern", basename(file)]),
      );
      for (const file of files)
        if (
          !readFileSync(file).equals(readFileSync(join(temp, basename(file))))
        )
          throw Error(`Published release asset differs: ${basename(file)}`);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  } catch (error) {
    if (result.status !== 0) throw Error(`${result.stderr}\n${error.message}`);
    throw error;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const tag = process.env.RELEASE_TAG;
  if (!tag || !/^\d/.test(tag))
    throw Error("Expected the verified release tag");
  ensureRelease(
    tag,
    ["release/package.tgz", "release/SHA256SUMS"],
    (args) => {
      const result = spawnSync("gh", args, { encoding: "utf8" });
      if (result.error) throw result.error;
      return result;
    },
    process.env.RELEASE_DIST_TAG,
  );
  console.log(`Verified published release and both downloaded assets: ${tag}`);
}
