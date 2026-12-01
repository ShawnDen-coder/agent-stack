import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  confirmRegistryChannel,
  registryDecision,
} from "../scripts/lib/npm-release.mjs";

test("authenticated GitHub Packages lookup publishes missing versions and verifies retries", async () => {
  const dir = await mkdtemp(join(tmpdir(), "registry-release-"));
  try {
    const tarball = join(dir, "package.tgz");
    const contents = Buffer.from("verified artifact");
    await writeFile(tarball, contents);
    const integrity = `sha512-${createHash("sha512").update(contents).digest("base64")}`;
    const args = {
      name: "@scope/example",
      version: "1.2.3",
      tarball,
      token: "test-token",
    };
    const query = (response) =>
      registryDecision({
        ...args,
        fetcher: async (url, options) => {
          assert.equal(url.href, "https://npm.pkg.github.com/@scope%2fexample");
          assert.equal(options.headers.authorization, "Bearer test-token");
          assert.equal(options.redirect, "error");
          return response;
        },
      });
    const published = (dist) =>
      Response.json({
        name: args.name,
        "dist-tags": { latest: args.version },
        versions: {
          [args.version]: { name: args.name, version: args.version, dist },
        },
      });
    await assert.rejects(
      registryDecision({ ...args, token: undefined }),
      /NODE_AUTH_TOKEN/,
    );
    const first = { action: "publish", tag: "latest" };
    assert.deepEqual(await query(new Response(null, { status: 404 })), first);
    assert.deepEqual(
      await query(
        Response.json({
          name: args.name,
          "dist-tags": { latest: "1.2.2" },
          versions: { "1.2.2": {} },
        }),
      ),
      first,
    );
    assert.deepEqual(await query(published({ integrity })), {
      action: "skip",
      tag: "latest",
    });
    await assert.rejects(
      query(published({ integrity: "sha512-different" })),
      /integrity differs/,
    );
    await assert.rejects(query(published({})), /invalid/);
    await assert.rejects(
      query(Response.json({ name: args.name, version: args.version })),
      /invalid/,
    );
    for (const status of [401, 403, 429, 500])
      await assert.rejects(query(new Response(null, { status })), /HTTP/);
    await assert.rejects(
      registryDecision({
        ...args,
        fetcher: async () => {
          throw new Error("network failure");
        },
      }),
      /network failure/,
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("late stable releases and RCs preserve newer dist-tags", async () => {
  for (const [version, channel, current, expected] of [
    ["1.2.0", "latest", "1.10.0", "version-1.2.0"],
    ["1.10.1", "latest", "1.10.0", "latest"],
    ["2.0.0-rc.2", "next", "2.0.0-rc.10", "version-2.0.0-rc.2"],
    ["2.0.0-rc.11", "next", "2.0.0-rc.10", "next"],
  ]) {
    const decision = await registryDecision({
      name: "example",
      version,
      token: "fixture",
      fetcher: async () =>
        Response.json({
          name: "example",
          "dist-tags": { [channel]: current },
          versions: { [current]: {} },
        }),
    });
    assert.deepEqual(decision, { action: "publish", tag: expected });
  }
});

test("identical existing artifacts repair missing tags without republishing their bytes", async () => {
  const tarball = import.meta.filename;
  const integrity = `sha512-${createHash("sha512")
    .update(await readFile(tarball))
    .digest("base64")}`;
  const name = "example",
    version = "1.2.0";
  const query = (tags) =>
    registryDecision({
      name,
      version,
      tarball,
      token: "fixture",
      fetcher: async () =>
        Response.json({
          name,
          "dist-tags": tags,
          versions: {
            "1.1.0": {},
            "1.3.0": {},
            [version]: { name, version, dist: { integrity } },
          },
        }),
    });
  assert.deepEqual(await query({ latest: "1.1.0" }), {
    action: "tag",
    tag: "latest",
  });
  assert.deepEqual(await query({ latest: "1.3.0" }), {
    action: "tag",
    tag: "version-1.2.0",
  });
  assert.deepEqual(await query({ latest: "1.3.0", "version-1.2.0": version }), {
    action: "skip",
    tag: "version-1.2.0",
  });
  await assert.rejects(
    query({ latest: "1.3.0", "version-1.2.0": "1.1.0" }),
    /another version/,
  );
  const states = [{ latest: "1.1.0" }, { latest: version }];
  await confirmRegistryChannel(
    () => query(states.shift()),
    "latest",
    () => {},
  );
  await assert.rejects(
    confirmRegistryChannel(
      () => query({ latest: "1.1.0" }),
      "latest",
      () => {},
    ),
    /has not confirmed/,
  );
});
