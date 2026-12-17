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
    !rootManifest.pi.skills.includes("./pi/skills/liquid-glass-design-spec"),
  );
  assert(!rootManifest.pi.skills.includes("./pi/skills/writing-collaboration"));
  assert(
    !rootManifest.pi.skills.includes(
      "./node_modules/modern-web-guidance/skills/modern-web-guidance",
    ),
  );
  assert(
    !rootManifest.pi.skills.includes(
      "./node_modules/modern-web-guidance/skills/chrome-extensions",
    ),
  );
  assert(
    rootManifest.pi.extensions.includes("./pi/extensions/coding-agent.ts"),
  );
  assert(
    rootManifest.pi.extensions.includes("./pi/extensions/ui-prototype.ts"),
  );
  assert(
    rootManifest.pi.extensions.includes("./pi/extensions/dynamic-skills.ts"),
  );
  assert(rootManifest.pi.prompts.includes("./pi/prompts/start.md"));
  assert(rootManifest.pi.prompts.includes("./pi/prompts/retro.md"));
  assert(!rootManifest.pi.prompts.includes("./pi/prompts/stack.md"));
  assert(!rootManifest.pi.prompts.includes("./pi/prompts/plan.md"));
  assert(!rootManifest.pi.prompts.includes("./pi/prompts/impl.md"));
  assert(!rootManifest.pi.prompts.includes("./pi/prompts/verify.md"));
  assert(
    rootManifest.pi.extensions.includes(
      "./node_modules/pi-antigravity/src/index.ts",
    ),
  );
  assert(rootManifest.bundleDependencies.includes("pi-antigravity"));
  assert(!rootManifest.bundleDependencies.includes("billion-context"));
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

test("packaged native subagents declare their Google AI Ultra Gemini 4 tiers", async () => {
  const { pi } = JSON.parse(await readFile(join(repo, "package.json"), "utf8"));
  const [directory] = pi.subagents.agents;
  const roles = [
    ["scout", "gemini-4-hydrogen", "medium"],
    ["worker", "gemini-4-neon", "medium"],
    ["delegate", "gemini-4-neon", "medium"],
    ["researcher", "gemini-4-neon", "high"],
    ["reviewer", "gemini-4-carbon", "high"],
    ["evidence-auditor", "gemini-4-carbon", "high"],
    ["oracle", "gemini-4-carbon", "high"],
  ];
  for (const [name, model, thinking] of roles) {
    const file = join(repo, directory, `${name}.md`);
    const definition = await readFile(file, "utf8");
    const header = parse(
      definition.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)[1],
    );
    assert.equal(header.name, name);
    assert.equal(header.model, `google-ai-ultra/${model}`, name);
    assert.equal(header.thinking, thinking, name);
    assert.equal(header.fast, undefined, name);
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
