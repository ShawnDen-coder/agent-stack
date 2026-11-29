import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import * as tar from "tar";
import { validatePiPackageEntries } from "../scripts/lib/pi-package.mjs";

test("bundled fixture extension is in the packed package at its declared Pi path", async () => {
  const root = await mkdtemp(join(tmpdir(), "pi-bundled-fixture-"));
  try {
    const pkg = join(root, "source"),
      dep = join(pkg, "node_modules", "example-pi-addon"),
      packed = join(root, "packed");
    await mkdir(dep, { recursive: true });
    await mkdir(packed);
    const entry = "./node_modules/example-pi-addon/index.js";
    await writeFile(
      join(pkg, "package.json"),
      JSON.stringify({
        name: "pi-bundle-fixture",
        version: "1.0.0",
        type: "module",
        dependencies: { "example-pi-addon": "1.2.3" },
        bundleDependencies: ["example-pi-addon"],
        pi: {
          extensions: [entry],
          skills: ["./node_modules/example-pi-addon/skills/review"],
          prompts: ["./node_modules/example-pi-addon/prompts/fixture.md"],
        },
      }),
    );
    await writeFile(
      join(dep, "package.json"),
      JSON.stringify({
        name: "example-pi-addon",
        version: "1.2.3",
        type: "module",
        main: "index.js",
      }),
    );
    await writeFile(
      join(dep, "index.js"),
      'export default function(pi) { pi.registerCommand("fixture-addon", {description: "fixture", handler() {}}); }\n',
    );
    const npmEntry = process.env.npm_execpath;
    const npmCli =
      npmEntry && basename(npmEntry) === "npm-cli.js"
        ? npmEntry
        : process.platform === "win32"
          ? join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js")
          : join(
              dirname(process.execPath),
              "../lib/node_modules/npm/bin/npm-cli.js",
            );
    assert(
      existsSync(npmCli),
      "Node's npm CLI is required for the npm pack fixture",
    );
    await mkdir(join(dep, "skills", "review"), { recursive: true });
    await mkdir(join(dep, "prompts"), { recursive: true });
    await writeFile(
      join(dep, "skills", "review", "SKILL.md"),
      "---\nname: review\ndescription: fixture\n---\n\nReview.\n",
    );
    await writeFile(join(dep, "prompts", "fixture.md"), "A fixture prompt.\n");
    const result = JSON.parse(
      execFileSync(
        process.execPath,
        [
          npmCli,
          "pack",
          "--ignore-scripts",
          "--json",
          "--pack-destination",
          packed,
        ],
        {
          cwd: pkg,
          encoding: "utf8",
          env: {
            ...process.env,
            npm_config_cache: join(root, "cache"),
            npm_config_userconfig: join(root, "npmrc"),
            npm_config_offline: "true",
          },
        },
      ),
    );
    const tarball = join(packed, result[0].filename);
    const names = [];
    await tar.list({
      file: tarball,
      onentry: (item) => {
        if (item.type === "File" || item.type === "OldFile")
          names.push(item.path);
      },
    });
    assert(names.includes(`package/${entry.slice(2)}`));
    const extracted = join(root, "extract");
    await mkdir(extracted);
    await tar.x({ file: tarball, cwd: extracted, strict: true });
    const installed = join(extracted, "package");
    const manifest = JSON.parse(
      await readFile(join(installed, "package.json"), "utf8"),
    );
    assert.deepEqual(manifest.pi.extensions, [entry]);
    validatePiPackageEntries(manifest, names);
    validatePiPackageEntries(
      manifest,
      names.map((name) => `./${name}`),
    );
    assert.throws(
      () =>
        validatePiPackageEntries(
          { ...manifest, bundleDependencies: [] },
          names,
        ),
      /unbundled/,
    );
    assert.throws(
      () =>
        validatePiPackageEntries(
          manifest,
          names.filter((name) => !name.includes("node_modules")),
        ),
      /Missing declared bundled/,
    );
    const extension = await import(pathToFileURL(join(installed, entry)));
    let name;
    extension.default({
      registerCommand(value) {
        name = value;
      },
    });
    assert.equal(name, "fixture-addon");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
