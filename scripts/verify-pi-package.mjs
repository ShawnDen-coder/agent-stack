import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import * as tar from "tar";
import { readPiCommands } from "./lib/pi-rpc.mjs";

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
  function commands(load) {
    return readPiCommands(
      pi,
      [
        "--offline",
        "--mode",
        "rpc",
        "--no-session",
        ...(load ? ["-e", pkg] : []),
      ],
      { cwd: project, env },
      60000,
    ).catch((error) => {
      throw Error(
        `Pi RPC ${load ? "package load" : "ordinary restart"} failed: ${error.message}`,
        { cause: error },
      );
    });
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
    assert.equal(
      loaded.filter(
        (item) =>
          item.source === "skill" &&
          (item.sourceInfo?.path === path ||
            item.sourceInfo?.path?.startsWith(`${path}${sep}`)),
      ).length,
      1,
      `Expected one loaded skill: ${path}`,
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
  for (const relative of manifest.pi.prompts) {
    const prompt = join(pkg, relative);
    const name = basename(prompt, ".md");
    assert.equal(
      loaded.filter(
        (item) =>
          item.source === "prompt" &&
          item.name === name &&
          item.sourceInfo?.path === prompt,
      ).length,
      1,
      `Expected one loaded prompt: /${name}`,
    );
    assert(!ordinary.some((item) => item.sourceInfo?.path === prompt));
  }
  const start = loaded.find(
    (item) => item.source === "prompt" && item.name === "start",
  );
  for (const action of ["plan", "implement", "verify", "retro"])
    assert(
      start?.description?.includes(action),
      `Expected /start to list ${action}`,
    );
  await assert.rejects(access(join(project, ".pi")), { code: "ENOENT" });
  console.log(
    `Pi RPC: ${expected.length} package skills and ${manifest.pi.prompts.length} package prompts loaded once; ordinary restart clean; settings and project unchanged`,
  );
} finally {
  await rm(root, { recursive: true, force: true });
}
