import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
const legacy = join(repo, "stack");

async function tree(path, relative = "") {
  const result = {};
  for (const entry of await readdir(join(path, relative), {
    withFileTypes: true,
  })) {
    const name = join(relative, entry.name);
    if (entry.isDirectory()) Object.assign(result, await tree(path, name));
    else if (entry.isFile())
      result[name] = await readFile(join(path, name), "utf8");
    else throw Error(`Unsupported resource: ${name}`);
  }
  return result;
}

test("root and legacy Pi packages use synchronized skills and agent", async () => {
  const rootManifest = JSON.parse(
    await readFile(join(repo, "package.json"), "utf8"),
  );
  const oldManifest = JSON.parse(
    await readFile(join(legacy, "package.json"), "utf8"),
  );
  assert.deepEqual(
    rootManifest.pi.skills.filter((path) => path.startsWith("./skills/")),
    oldManifest.pi.skills,
  );
  assert.ok(rootManifest.pi.skills.length > 0);
  assert.equal(
    new Set(rootManifest.pi.skills).size,
    rootManifest.pi.skills.length,
  );
  assert(!rootManifest.pi.skills.includes("./skills/dependency-layers"));
  assert(rootManifest.pi.extensions.includes("./extensions/coding-agent.ts"));
  assert(
    oldManifest.pi.extensions.includes(
      "./configs/pi/extensions/coding-agent.ts",
    ),
  );
  assert(rootManifest.pi.prompts.includes("./prompts/retro.md"));
  for (const path of rootManifest.pi.skills.filter((path) =>
    path.startsWith("./skills/"),
  ))
    assert.ok((await stat(join(repo, path, "SKILL.md"))).isFile());
  assert.deepEqual(
    await tree(join(repo, "skills")),
    await tree(join(legacy, "skills")),
  );
  assert.equal(
    await readFile(join(repo, "agents/coding.md"), "utf8"),
    await readFile(join(legacy, "agents/coding.md"), "utf8"),
  );
  assert.ok((await stat(join(repo, "prompts/retro.md"))).isFile());
});

for (const [base, extensionPath] of [
  [repo, "extensions/coding-agent.ts"],
  [legacy, "configs/pi/extensions/coding-agent.ts"],
]) {
  test(`Agent hook preserves Pi prompt and avoids duplication: ${extensionPath}`, async () => {
    let handler;
    const extension = await import(pathToFileURL(join(base, extensionPath)));
    extension.default({
      on(name, callback) {
        assert.equal(name, "before_agent_start");
        handler = callback;
      },
    });
    const agent = await readFile(join(base, "agents/coding.md"), "utf8");
    const result = await handler({ systemPrompt: "Pi and user instructions" });
    assert.equal(result.systemPrompt, `Pi and user instructions\n\n${agent}`);
    assert.equal(
      await handler({ systemPrompt: result.systemPrompt }),
      undefined,
    );
    assert.equal(
      await handler({ systemPrompt: `Managed Pi\n${agent.trim()}` }),
      undefined,
    );
  });
}
