import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
test("root manifest exposes the Pi workflow resources", async () => {
  const rootManifest = JSON.parse(
    await readFile(join(repo, "package.json"), "utf8"),
  );
  assert.equal(Object.hasOwn(rootManifest, "bin"), false);
  assert(rootManifest.pi.skills.includes("./pi/skills/quality-tooling"));
  assert.ok(rootManifest.pi.skills.length > 0);
  assert.equal(
    new Set(rootManifest.pi.skills).size,
    rootManifest.pi.skills.length,
  );
  assert(!rootManifest.pi.skills.includes("./pi/skills/dependency-layers"));
  assert(
    rootManifest.pi.extensions.includes("./pi/extensions/coding-agent.ts"),
  );
  assert(rootManifest.pi.prompts.includes("./pi/prompts/retro.md"));
  assert(rootManifest.pi.prompts.includes("./pi/prompts/stack.md"));
  for (const path of rootManifest.pi.skills.filter((path) =>
    path.startsWith("./pi/skills/"),
  ))
    assert.ok((await stat(join(repo, path, "SKILL.md"))).isFile());
  assert.ok((await stat(join(repo, "pi/prompts/retro.md"))).isFile());
});

test("Agent hook preserves Pi prompt and avoids duplication", async () => {
  const base = join(repo, "pi");
  let handler;
  const extension = await import(
    pathToFileURL(join(base, "extensions/coding-agent.ts"))
  );
  extension.default({
    on(name, callback) {
      assert.equal(name, "before_agent_start");
      handler = callback;
    },
  });
  const agent = await readFile(join(base, "agents/coding.md"), "utf8");
  const result = await handler({ systemPrompt: "Pi and user instructions" });
  assert.equal(result.systemPrompt, `Pi and user instructions\n\n${agent}`);
  assert.equal(await handler({ systemPrompt: result.systemPrompt }), undefined);
  assert.equal(
    await handler({ systemPrompt: `Managed Pi\n${agent.trim()}` }),
    undefined,
  );
});
