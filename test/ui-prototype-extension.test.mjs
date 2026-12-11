import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const extensionUrl = pathToFileURL(
  new URL("../pi/extensions/ui-prototype.ts", import.meta.url).pathname,
).href;
const mod = await import(extensionUrl);

test("parseDevServerUrl extracts live Vite Local URLs through ANSI codes", () => {
  const ansiOutput =
    "\u001b[32m  VITE v6.4.6\u001b[0m  ready in 140 ms\n\n  \u001b[32m➜\u001b[0m  \u001b[1mLocal:\u001b[0m   \u001b[36mhttp://localhost:5174/\u001b[0m\n  ➜  Network: use --host to expose\n";
  assert.equal(mod.parseDevServerUrl(ansiOutput), "http://localhost:5174");
  assert.equal(
    mod.parseDevServerUrl("Server listening at http://127.0.0.1:4173/demo"),
    "http://127.0.0.1:4173/demo",
  );
  assert.equal(mod.parseDevServerUrl("building modules..."), undefined);
});

test("parseProtoCommandArgs routes subcommands and optional directories", () => {
  assert.deepEqual(mod.parseProtoCommandArgs(""), {
    action: "default",
    directory: undefined,
  });
  assert.deepEqual(mod.parseProtoCommandArgs("start proto/app"), {
    action: "start",
    directory: "proto/app",
  });
  assert.deepEqual(mod.parseProtoCommandArgs("stop"), {
    action: "stop",
    directory: undefined,
  });
  assert.deepEqual(mod.parseProtoCommandArgs("open"), {
    action: "open",
    directory: undefined,
  });
  assert.deepEqual(mod.parseProtoCommandArgs("proto/subdir"), {
    action: "start",
    directory: "proto/subdir",
  });
});

test("buildPrototypeWidgetLines formats two-line banner for react-grab and plain preview", () => {
  const grabLines = mod.buildPrototypeWidgetLines({
    status: "running",
    directory: "/tmp/app/proto",
    relativeDirectory: "proto",
    url: "http://localhost:5173",
    hasReactGrab: true,
    hasDesignDoc: true,
  });
  assert.equal(grabLines.length, 2);
  assert(grabLines[0].includes("UI Prototype [proto]"));
  assert(grabLines[0].includes("http://localhost:5173"));
  assert(grabLines[0].includes("(react-grab)"));
  assert(grabLines[1].includes("⌘C / Ctrl+C"));

  const plainLines = mod.buildPrototypeWidgetLines({
    status: "starting",
    directory: "/tmp/app",
    relativeDirectory: ".",
    url: undefined,
    hasReactGrab: false,
    hasDesignDoc: false,
  });
  assert(plainLines[0].includes("启动中..."));
  assert(plainLines[0].includes("(preview)"));
  assert(!plainLines[1].includes("⌘C"));
});

test("ui-prototype extension manages persistent widget via /proto and agent tool", async () => {
  const root = await mkdtemp(join(tmpdir(), "ui-proto-ext-"));
  try {
    const protoDir = join(root, "demo");
    await mkdir(protoDir);
    await writeFile(
      join(protoDir, "package.json"),
      JSON.stringify(
        {
          name: "demo-proto",
          scripts: { dev: "node fake-dev.mjs" },
          devDependencies: { "react-grab": "^0.2.0" },
        },
        null,
        2,
      ),
    );
    await writeFile(join(protoDir, "DESIGN.md"), "# Design\n");
    await writeFile(
      join(protoDir, "fake-dev.mjs"),
      [
        'console.log("  VITE v6.4.6  ready in 20 ms");',
        'console.log("  ➜  Local:   http://127.0.0.1:5179/");',
        "setInterval(() => {}, 1000);",
      ].join("\n"),
    );

    const projectInfo = await mod.detectPrototypeProject(protoDir);
    assert.equal(projectInfo.hasReactGrab, true);
    assert.equal(projectInfo.hasDevScript, true);
    assert.equal(projectInfo.hasDesignDoc, true);

    const handlers = new Map();
    const commands = new Map();
    const tools = new Map();
    const openedUrls = [];
    const widgetCalls = [];
    const statusCalls = [];
    const notifications = [];

    const extension = mod.createUiPrototypeExtension({
      startupTimeoutMs: 5000,
      openUrl: async (url) => {
        openedUrls.push(url);
      },
      spawnDevServer: (directory) =>
        spawn(process.execPath, [join(directory, "fake-dev.mjs")], {
          cwd: directory,
          stdio: ["ignore", "pipe", "pipe"],
          detached: process.platform !== "win32",
        }),
    });

    extension({
      on(name, handler) {
        handlers.set(name, handler);
      },
      registerCommand(name, definition) {
        commands.set(name, definition);
      },
      registerTool(definition) {
        tools.set(definition.name, definition);
      },
    });

    const ctx = {
      cwd: protoDir,
      hasUI: true,
      ui: {
        notify(message, type) {
          notifications.push({ message, type });
        },
        setStatus(key, text) {
          statusCalls.push({ key, text });
        },
        setWidget(key, lines) {
          widgetCalls.push({ key, lines });
        },
      },
    };

    await handlers.get("session_start")({}, ctx);
    assert.deepEqual(statusCalls.at(-1), {
      key: "ui-prototype",
      text: "react-grab · /proto start",
    });
    assert.equal(widgetCalls.length, 0);

    await commands.get("proto").handler("start", ctx);
    const activeWidget = widgetCalls.at(-1);
    assert.equal(activeWidget.key, "ui-prototype");
    assert.equal(activeWidget.lines.length, 2);
    assert(activeWidget.lines[0].includes("http://127.0.0.1:5179"));
    assert(activeWidget.lines[1].includes("⌘C / Ctrl+C"));
    assert.equal(statusCalls.at(-1).text, undefined);

    await commands.get("proto").handler("open", ctx);
    assert.deepEqual(openedUrls, ["http://127.0.0.1:5179"]);

    await commands.get("proto").handler("stop", ctx);
    assert.deepEqual(widgetCalls.at(-1), {
      key: "ui-prototype",
      lines: undefined,
    });
    assert.equal(statusCalls.at(-1).text, "react-grab · /proto start");

    const previewTool = tools.get("ui_prototype_preview");
    const toolStart = await previewTool.execute(
      "call-1",
      { action: "start" },
      undefined,
      undefined,
      ctx,
    );
    assert.equal(toolStart.isError, false);
    assert(toolStart.content[0].text.includes("http://127.0.0.1:5179"));
    assert(widgetCalls.at(-1).lines[0].includes("http://127.0.0.1:5179"));

    const toolStatus = await previewTool.execute(
      "call-2",
      { action: "status" },
      undefined,
      undefined,
      ctx,
    );
    assert(toolStatus.content[0].text.includes("运行中"));
    assert(toolStatus.content[0].text.includes("http://127.0.0.1:5179"));

    await handlers.get("session_shutdown")({}, ctx);
    assert.deepEqual(widgetCalls.at(-1), {
      key: "ui-prototype",
      lines: undefined,
    });
    assert(notifications.length > 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
