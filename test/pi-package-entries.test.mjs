import assert from "node:assert/strict";
import { test } from "node:test";
import { validatePiPackageEntries } from "../scripts/lib/pi-package.mjs";

test("Pi package entries stay under pi resources or declared bundled dependencies", () => {
  const manifest = {
    dependencies: { addon: "1.2.3" },
    bundleDependencies: ["addon"],
    pi: {
      extensions: ["./pi/extensions/own.ts", "./node_modules/addon/index.js"],
      skills: ["./pi/skills/own"],
      prompts: ["./pi/prompts/retro.md"],
    },
  };
  const files = [
    "package/pi/extensions/own.ts",
    "package/node_modules/addon/index.js",
    "package/pi/skills/own/SKILL.md",
    "package/pi/prompts/retro.md",
  ];
  assert.doesNotThrow(() => validatePiPackageEntries(manifest, files));
  for (const path of [
    "./skills/own",
    "./pi/skills/../agents",
    "./pi/agents/private",
    "./node_modules/other/skill",
  ]) {
    assert.throws(() =>
      validatePiPackageEntries({ ...manifest, pi: { skills: [path] } }, [
        ...files,
        `package/${path.slice(2)}/SKILL.md`,
      ]),
    );
  }
});
