import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse } from "yaml";

const repo = fileURLToPath(new URL("../", import.meta.url));
test("root manifest exposes the Pi workflow resources", async () => {
  const rootManifest = JSON.parse(
    await readFile(join(repo, "package.json"), "utf8"),
  );
  assert.equal(Object.hasOwn(rootManifest, "bin"), false);
  assert(rootManifest.pi.skills.includes("./pi/skills/quality-tooling"));
  assert(rootManifest.pi.skills.includes("./pi/skills/ui-prototype"));
  assert.ok(rootManifest.pi.skills.length > 0);
  assert.equal(
    new Set(rootManifest.pi.skills).size,
    rootManifest.pi.skills.length,
  );
  assert(!rootManifest.pi.skills.includes("./pi/skills/dependency-layers"));
  assert(
    rootManifest.pi.extensions.includes("./pi/extensions/coding-agent.ts"),
  );
  assert(
    rootManifest.pi.extensions.includes("./pi/extensions/ui-prototype.ts"),
  );
  assert(rootManifest.pi.prompts.includes("./pi/prompts/retro.md"));
  assert(rootManifest.pi.prompts.includes("./pi/prompts/stack.md"));
  for (const path of rootManifest.pi.skills.filter((path) =>
    path.startsWith("./pi/skills/"),
  ))
    assert.ok((await stat(join(repo, path, "SKILL.md"))).isFile());
  for (const templateFile of [
    "pi/skills/ui-prototype/templates/react-grab/package.json",
    "pi/skills/ui-prototype/templates/react-grab/AGENTS.md",
    "pi/skills/ui-prototype/templates/react-grab/DESIGN.md",
    "pi/skills/ui-prototype/templates/react-grab/src/main.tsx",
    "pi/skills/ui-prototype/templates/react-grab/src/App.tsx",
  ])
    assert.ok((await stat(join(repo, templateFile))).isFile());
  assert.ok((await stat(join(repo, "pi/prompts/retro.md"))).isFile());
});

test("packaged native subagents declare their Codex model and Fast tier", async () => {
  const { pi } = JSON.parse(await readFile(join(repo, "package.json"), "utf8"));
  const [directory] = pi.subagents.agents;
  const roles = [
    ["worker", "gpt-6.1-terra", "medium"],
    ["scout", "gpt-6.1-terra", "medium"],
    ["delegate", "gpt-6.1-terra", "medium"],
    ["researcher", "gpt-6.1-terra", "high"],
    ["reviewer", "gpt-6.2-sol", "high"],
    ["evidence-auditor", "gpt-6.2-sol", "high"],
    ["oracle", "gpt-6.2-astra", "xhigh"],
  ];
  for (const [name, model, thinking] of roles) {
    const file = join(repo, directory, `${name}.md`);
    const definition = await readFile(file, "utf8");
    const header = parse(
      definition.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)[1],
    );
    assert.equal(header.name, name);
    assert.equal(header.model, `openai-codex/${model}`, name);
    assert.equal(header.thinking, thinking, name);
    assert.equal(
      header.fast,
      model === "gpt-6.1-terra" ? true : undefined,
      name,
    );
    if (name === "researcher" || name === "evidence-auditor") {
      const extension = join(dirname(file), header.subagentOnlyExtensions);
      assert.equal(
        extension,
        join(repo, "node_modules/pi-web-access/dist/index.js"),
      );
      assert.ok((await stat(extension)).isFile());
    }
  }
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
