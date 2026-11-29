import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import * as tar from "tar";

if (process.argv.length !== 4)
  throw Error(
    "Usage: node scripts/verify-pi-package.mjs TARBALL PI_EXECUTABLE",
  );
const archive = resolve(process.argv[2]),
  pi = resolve(process.argv[3]);
const root = await mkdtemp(join(tmpdir(), "pi-package-check-"));
try {
  const home = join(root, "home"),
    project = join(root, "project"),
    extracted = join(root, "extracted");
  await Promise.all([mkdir(home), mkdir(project), mkdir(extracted)]);
  await tar.x({ file: archive, cwd: extracted, strict: true });
  const modules = join(root, "node_modules");
  await mkdir(modules);
  const pkg = join(modules, "agent-stack");
  await rename(join(extracted, "package"), pkg);
  const manifest = JSON.parse(
    await readFile(join(pkg, "package.json"), "utf8"),
  );
  const settingsPath = join(home, ".pi", "agent", "settings.json");
  const settings = async () => {
    try {
      return await readFile(settingsPath, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  };
  const env = {
    HOME: home,
    USERPROFILE: home,
    PI_CODING_AGENT_DIR: join(home, ".pi", "agent"),
    PATH: `${dirname(process.execPath)}${process.platform === "win32" ? ";" : ":"}${process.env.PATH ?? ""}`,
    TERM: "dumb",
    PI_OFFLINE: "1",
  };
  async function commands(load) {
    const child = spawn(
      pi,
      [
        "--offline",
        "--mode",
        "rpc",
        "--no-session",
        ...(load ? ["-e", pkg] : []),
      ],
      { cwd: project, env, stdio: ["pipe", "pipe", "pipe"] },
    );
    let stderr = "";
    child.stderr.on("data", (data) => {
      stderr += data;
      if (stderr.length > 100000) child.kill();
    });
    const lines = createInterface({ input: child.stdout });
    const reply = new Promise((done, fail) => {
      const timer = setTimeout(() => {
        child.kill();
        fail(Error("Pi RPC timed out"));
      }, 15000);
      child.on("error", (error) => {
        clearTimeout(timer);
        fail(error);
      });
      child.on("close", (code) => {
        clearTimeout(timer);
        fail(Error(`Pi exited before response: ${code} ${stderr}`));
      });
      lines.on("line", (line) => {
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          return;
        }
        if (message.id === "resources") {
          clearTimeout(timer);
          done(message);
        }
      });
    });
    child.stdin.write('{"id":"resources","type":"get_commands"}\n');
    const result = await reply;
    child.stdin.end();
    await new Promise((done) => {
      if (child.exitCode !== null) done();
      else child.on("close", done);
    });
    assert.equal(result.success, true);
    assert(
      !/failed to load|error loading|extension error/i.test(stderr),
      stderr,
    );
    return result.data.commands;
  }
  const before = await settings();
  const loaded = await commands(true);
  const afterLoaded = await settings();
  const ordinary = await commands(false);
  assert.equal(await settings(), before, "Pi settings changed");
  assert.equal(
    afterLoaded,
    before,
    "Pi settings changed during package loading",
  );
  const expected = manifest.pi.skills.map((item) => join(pkg, item));
  for (const path of expected)
    assert(
      loaded.some(
        (item) =>
          item.source === "skill" &&
          (item.sourceInfo?.path === path ||
            item.sourceInfo?.path?.startsWith(`${path}${sep}`)),
      ),
      `Missing skill: ${path}`,
    );
  for (const path of expected)
    assert(
      !ordinary.some(
        (item) =>
          item.sourceInfo?.path === path ||
          item.sourceInfo?.path?.startsWith(`${path}${sep}`),
      ),
      `Skill remained after restart: ${path}`,
    );
  const prompt = join(pkg, "pi/prompts/retro.md");
  assert(
    loaded.some(
      (item) =>
        item.source === "prompt" &&
        item.name === "retro" &&
        item.sourceInfo?.path === prompt,
    ),
  );
  assert(!ordinary.some((item) => item.sourceInfo?.path === prompt));
  await assert.rejects(access(join(project, ".pi")), { code: "ENOENT" });
  console.log(
    `Pi RPC: ${expected.length} package skills and /retro loaded once; ordinary restart clean; settings and project unchanged`,
  );
} finally {
  await rm(root, { recursive: true, force: true });
}
