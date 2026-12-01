import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

export const registry = "https://npm.pkg.github.com";

export async function registryDecision({
  name,
  version,
  tarball,
  token,
  fetcher = fetch,
}) {
  const channel = version.includes("-") ? "next" : "latest";
  if (!token) throw new Error("GitHub Packages requires NODE_AUTH_TOKEN");
  const url = new URL(registry);
  url.pathname = name.replace("/", "%2f");
  const response = await fetcher(url, {
    signal: AbortSignal.timeout(15000),
    redirect: "error",
    headers: {
      accept: "application/json",
      authorization: `Bearer ${token}`,
    },
  });
  if (response.status === 404) return { action: "publish", tag: channel };
  if (!response.ok)
    throw new Error(`npm registry returned HTTP ${response.status}`);
  const packument = await response.json();
  if (
    packument?.name !== name ||
    !packument.versions ||
    typeof packument.versions !== "object" ||
    Array.isArray(packument.versions) ||
    !packument["dist-tags"] ||
    typeof packument["dist-tags"] !== "object" ||
    Array.isArray(packument["dist-tags"])
  )
    throw new Error("Registry package metadata is invalid");
  const current = packument["dist-tags"][channel];
  let tag = channel;
  if (current !== undefined) {
    // The dependency-free tag gate also imports the registry constant from this module.
    const { valid, lt } = await import("semver");
    if (!valid(current) || !Object.hasOwn(packument.versions, current))
      throw Error(`Registry channel ${channel} has an invalid target`);
    if (lt(version, current)) tag = `version-${version}`;
  }
  if (
    tag !== channel &&
    Object.hasOwn(packument["dist-tags"], tag) &&
    packument["dist-tags"][tag] !== version
  )
    throw Error(`Version-specific dist-tag ${tag} points to another version`);
  if (!Object.hasOwn(packument.versions, version))
    return { action: "publish", tag };
  const metadata = packument.versions[version];
  if (
    metadata?.name !== name ||
    metadata.version !== version ||
    typeof metadata.dist?.integrity !== "string"
  )
    throw new Error("Registry version metadata is invalid");
  const actual = `sha512-${createHash("sha512")
    .update(await readFile(tarball))
    .digest("base64")}`;
  if (metadata.dist.integrity !== actual)
    throw new Error(
      "Published version integrity differs from verified tarball",
    );
  return {
    action: packument["dist-tags"][tag] === version ? "skip" : "tag",
    tag,
  };
}

// Registries may expose the package and its dist-tag at different times.
// Retry reads only; a later workflow retry decides which write is still needed.
export async function confirmRegistryChannel(query, expected, wait = delay) {
  for (const pause of [0, 1000, 2000, 4000, 8000]) {
    if (pause) await wait(pause);
    const { action, tag } = await query();
    if (action === "skip" && tag === expected) return;
  }
  throw Error(
    `Registry has not confirmed the verified artifact at dist-tag ${expected}`,
  );
}
