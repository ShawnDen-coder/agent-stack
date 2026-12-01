import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test("the worker entry reports readiness", () => {
  const entry = fileURLToPath(new URL("../src/main.ts", import.meta.url));
  const stdout = execFileSync(process.execPath, [entry], { encoding: "utf8" });
  assert.equal(stdout.trimEnd(), "worker ready");
});
