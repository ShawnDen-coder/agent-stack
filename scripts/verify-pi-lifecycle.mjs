import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import * as tar from "tar";

const [archive, executable] = process.argv.slice(2);
if (!archive || !executable)
  throw Error("Expected tarball and Pi 1.10.0 executable");
const tempRoot = await realpath(process.env.RUNNER_TEMP || tmpdir());
const archivePath = await realpath(resolve(archive));
const executablePath = await realpath(resolve(executable));
const dir = await realpath(await mkdtemp(join(tempRoot, "pi-lifecycle-")));
let failure;
try {
  await tar.x({ file: archivePath, cwd: dir, strict: true });
  const project = join(dir, "project");
  await mkdir(project);
  await writeFile(join(project, "AGENTS.md"), "fixture-project-instruction\n");
  const trace = join(dir, "trace");
  const input = join(dir, "provider-input.json");
  const observer = await realpath(
    resolve(import.meta.dirname, "fixtures/pi-lifecycle-observer.ts"),
  );
  const unpacked = join(dir, "package");
  const { name, pi: resources } = JSON.parse(
    await readFile(join(unpacked, "package.json"), "utf8"),
  );
  const source = `npm:${name}@${pathToFileURL(archivePath).href}`;
  const pkg = join(dir, "agent", "npm", "node_modules", name);
  const useNode = executablePath.endsWith(".js");
  let commandNumber = 0;
  const run = (...args) => {
    const stage = `Pi command ${++commandNumber}: ${args[0] === "--offline" ? "prompt" : args.join(" ")}`;
    const started = Date.now();
    console.log(`${stage} started`);
    try {
      const result = execFileSync(
        useNode ? process.execPath : executablePath,
        useNode ? [executablePath, ...args] : args,
        {
          cwd: project,
          timeout:
            args[0] === "install"
              ? process.platform === "win32" && args[1] === source
                ? 600000
                : 180000
              : 60000,
          encoding: "utf8",
          ...(args[0] === "install" && {
            stdio: ["ignore", "inherit", "inherit"],
          }),
          env: {
            PATH: process.env.PATH,
            ...(process.platform === "win32" && {
              SystemRoot: process.env.SystemRoot,
              ComSpec: process.env.ComSpec,
              PATHEXT: process.env.PATHEXT,
              TEMP: dir,
              TMP: dir,
              APPDATA: dir,
              LOCALAPPDATA: dir,
            }),
            HOME: dir,
            USERPROFILE: dir,
            PI_CODING_AGENT_DIR: join(dir, "agent"),
            PI_OFFLINE: "1",
            npm_config_cache: join(dir, "npm-cache"),
            npm_config_offline: "true",
            PI_TEST_TRACE: trace,
            PI_TEST_INPUT: input,
            PI_TEST_AGENT: join(unpacked, "pi/agents/coding.md"),
          },
        },
      );
      console.log(`${stage} completed in ${Date.now() - started}ms`);
      return result;
    } catch (error) {
      console.error(`${stage} failed after ${Date.now() - started}ms`);
      if (error.stdout) console.error(`stdout:\n${error.stdout}`);
      if (error.stderr) console.error(`stderr:\n${error.stderr}`);
      throw error;
    }
  };
  run("install", source);
  const prompt = (request, session) =>
    run(
      "--offline",
      ...(session ? ["--session", session] : ["--no-session"]),
      "--mode",
      "json",
      "-e",
      observer,
      "--model",
      "workflow-test/local",
      "-p",
      request,
    );
  prompt("Discuss the prototype only.");
  const events = (await readFile(trace, "utf8")).trim().split("\n");
  assert.deepEqual(events, [
    "session_start",
    "resources_discover",
    "input",
    "before_agent_start",
    "agent_start",
    "turn_start",
    "package-and-project-in-provider-prompt",
    "turn_end",
    "agent_end",
    "agent_before_settle",
    "agent_settled",
  ]);
  assert.deepEqual(await readdir(project), ["AGENTS.md"]);
  console.log(`Pi lifecycle, isolated local provider: ${events.join(" → ")}`);
  const readme = await readFile(join(pkg, "README.md"), "utf8");
  const firstRequest = readme.match(/^```text\n([^\n]+)\n```/m)?.[1];
  assert(
    firstRequest && !firstRequest.startsWith("/"),
    "Expected a plain-language first task in README",
  );
  const providerInput = async () => JSON.parse(await readFile(input, "utf8"));
  prompt(firstRequest);
  const plain = await providerInput();
  assert.equal(plain.userText, firstRequest);
  const extensionSources = await Promise.all(
    plain.extensionSources.filter(isAbsolute).map((path) => realpath(path)),
  );
  for (const entry of resources.extensions.filter((path) =>
    path.startsWith("./node_modules/"),
  )) {
    assert(
      extensionSources.includes(await realpath(join(pkg, entry))),
      `No command or tool registered by ${entry}`,
    );
  }
  assert(
    plain.qualitySkillAvailable,
    "Expected quality-tooling in the model's skill catalog",
  );

  const promptBody = async (name) =>
    (await readFile(join(pkg, "pi/prompts", `${name}.md`), "utf8"))
      .replace(/^---\n[\s\S]*?\n---\n/, "")
      .trim();
  const template = await promptBody("start");
  assert(template.includes("$@"), "Expected /start to forward its arguments");
  for (const task of [
    firstRequest,
    "",
    "plan 给 worker 增加取消功能",
    "implement 已确认的方案",
    "verify 取消后不会再发起修复",
    "retro 为什么漏掉了迟到的回调",
  ]) {
    prompt(task ? `/start ${task}` : "/start");
    assert.equal(
      (await providerInput()).userText.trim(),
      template.replace("$@", () => task).trim(),
    );
  }
  const retro = await promptBody("retro");
  assert(retro.includes("$@"), "Expected /retro to forward its topic");
  prompt("/retro 关于取消的决策");
  assert.equal(
    (await providerInput()).userText.trim(),
    retro.replace("$@", "关于取消的决策").trim(),
  );
  const session = join(dir, "worker-session.jsonl");
  const scope = "只看 Python worker，先别改配置。";
  const followUp = "那就跑一次。";
  prompt(scope, session);
  prompt(followUp, session);
  assert.equal((await providerInput()).userText, [scope, followUp].join("\n"));
  prompt("/start", session);
  assert.equal(
    (await providerInput()).userText.trimEnd(),
    [scope, followUp, template.replace("$@", "").trim()].join("\n"),
  );
  prompt("/start verify", session);
  const scopedCheck = (await providerInput()).userText.trimEnd();
  assert(scopedCheck.includes(scope));
  assert(scopedCheck.endsWith(template.replace("$@", "verify").trim()));
  prompt(`/skill:quality-tooling ${firstRequest}`);
  const explicit = await providerInput();
  assert(explicit.userText.includes('name="quality-tooling"'));
  assert(
    explicit.userText.includes("# 工具选型与质量检查") &&
      explicit.userText.includes(firstRequest),
  );
  assert.deepEqual(await readdir(project), ["AGENTS.md"]);

  await writeFile(trace, "");
  prompt("Abort the lifecycle fixture.");
  const aborted = (await readFile(trace, "utf8")).trim().split("\n");
  assert.deepEqual(aborted.slice(-3), [
    "turn_end",
    "agent_end",
    "agent_settled",
  ]);
  assert(
    !aborted.includes("agent_before_settle") && !aborted.includes("tool_call"),
  );
  console.log("Verified interrupted Pi turn skips agent_before_settle");

  run("remove", source);
  run("install", "--local", unpacked);
  assert(run("list", "--approve").includes(unpacked));
  run("remove", "--local", "--approve", unpacked);
  assert(!run("list", "--approve").includes(unpacked));
  console.log(
    "Verified registered package on ordinary startup, bundled extension commands/tools, /start context, explicit skill and project-scoped install/list/remove",
  );
} catch (error) {
  failure = error;
} finally {
  try {
    await rm(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 200,
    });
  } catch (error) {
    failure = failure
      ? new AggregateError(
          [failure, error],
          "Pi lifecycle verification and cleanup failed",
        )
      : error;
  }
}
if (failure) throw failure;
