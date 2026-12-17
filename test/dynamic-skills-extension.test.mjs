import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const extensionUrl = new URL(
  "../pi/extensions/dynamic-skills.ts",
  import.meta.url,
).href;
const mod = await import(extensionUrl);

test("parseRemoteSkillSource resolves presets and owner/repo[:skill] while rejecting traversal", () => {
  assert.deepEqual(mod.parseRemoteSkillSource("formal-verify"), {
    owner: "michael-denyer",
    repo: "agent-formal-verify",
    skillName: "formal-verify",
    subpathHint: "skills/formal-verify",
  });
  assert.deepEqual(
    mod.parseRemoteSkillSource("vercel-labs/agent-skills:react-best-practices"),
    {
      owner: "vercel-labs",
      repo: "agent-skills",
      skillName: "react-best-practices",
      subpathHint: undefined,
    },
  );
  assert.equal(mod.parseRemoteSkillSource("../evil/repo"), undefined);
  assert.equal(mod.parseRemoteSkillSource("owner/repo:../escape"), undefined);
});

test("parseAddonCommandArgs parses actions and user/project scopes", () => {
  assert.deepEqual(mod.parseAddonCommandArgs(""), {
    action: "list",
    scope: "user",
    target: undefined,
  });
  assert.deepEqual(mod.parseAddonCommandArgs("add --project formal-verify"), {
    action: "install",
    scope: "project",
    target: "formal-verify",
  });
  assert.deepEqual(mod.parseAddonCommandArgs("remove formal-verify"), {
    action: "remove",
    scope: "user",
    target: "formal-verify",
  });
  assert.deepEqual(mod.parseAddonCommandArgs("reload"), {
    action: "reload",
    scope: "user",
    target: undefined,
  });
});

test("on_demand_skill loads all four bundled offline skills (including liquid-glass) without network", async () => {
  const root = await mkdtemp(join(tmpdir(), "dynamic-skills-bundled-"));
  try {
    const tools = new Map();
    const extension = mod.createDynamicSkillsExtension({
      userSkillsDir: join(root, "user-skills"),
      cloneRepo: async () => {
        throw new Error("Network should not be called for bundled skills");
      },
    });
    extension({
      registerTool(def) {
        tools.set(def.name, def);
      },
    });

    const tool = tools.get("on_demand_skill");
    const ctx = { cwd: root };

    for (const [alias, expectedName] of [
      ["layers", "dependency-layers"],
      ["liquid-glass", "liquid-glass-design-spec"],
      ["writing", "writing-collaboration"],
      ["web-guidance", "modern-web-guidance"],
      ["chrome-ext", "chrome-extensions"],
    ]) {
      const res = await tool.execute(
        `load-${alias}`,
        { action: "load", target: alias },
        undefined,
        undefined,
        ctx,
      );
      assert.equal(res.isError, false, `Expected ${alias} to load offline`);
      assert.equal(res.details.name, expectedName);
      assert.equal(res.details.sourceType, "bundled");
      assert(res.content[0].text.includes("Skill directory:"));
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("on_demand_skill and /addon install, reload, load, and remove remote skills in isolated temp dirs", async () => {
  const root = await mkdtemp(join(tmpdir(), "dynamic-skills-remote-"));
  try {
    const userSkillsDir = join(root, "user-skills");
    const projectDir = join(root, "project");
    await mkdir(projectDir, { recursive: true });

    const commands = new Map();
    const tools = new Map();
    const notifications = [];
    let reloadCount = 0;

    const extension = mod.createDynamicSkillsExtension({
      userSkillsDir,
      cloneRepo: async (_repoUrl, destination) => {
        const skillDir = join(destination, "skills", "formal-verify");
        await mkdir(skillDir, { recursive: true });
        await writeFile(
          join(skillDir, "SKILL.md"),
          "---\nname: formal-verify\ndescription: fixture\n---\n\n# Formal Verify Fixture\n",
        );
      },
    });

    extension({
      registerCommand(name, def) {
        commands.set(name, def);
      },
      registerTool(def) {
        tools.set(def.name, def);
      },
    });

    const ctx = {
      cwd: projectDir,
      hasUI: true,
      async reload() {
        reloadCount += 1;
      },
      ui: {
        notify(message, type) {
          notifications.push({ message, type });
        },
      },
    };

    await commands.get("addon").handler("add formal-verify", ctx);
    assert.equal(reloadCount, 1);
    assert(
      (await stat(join(userSkillsDir, "formal-verify", "SKILL.md"))).isFile(),
    );
    assert(notifications.at(-1).message.includes("已安装并热加载"));

    const tool = tools.get("on_demand_skill");
    const loaded = await tool.execute(
      "call-load",
      { action: "load", target: "formal-verify" },
      undefined,
      undefined,
      ctx,
    );
    assert.equal(loaded.isError, false);
    assert.equal(loaded.details.sourceType, "user");
    assert(loaded.content[0].text.includes("# Formal Verify Fixture"));

    // Bundled skills cannot be deleted via remove
    const refuseDeleteBundled = await tool.execute(
      "call-rm-bundled",
      { action: "remove", target: "liquid-glass" },
      undefined,
      undefined,
      ctx,
    );
    assert.equal(refuseDeleteBundled.isError, true);

    await commands.get("addon").handler("remove formal-verify", ctx);
    assert.equal(reloadCount, 2);
    await assert.rejects(stat(join(userSkillsDir, "formal-verify")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
