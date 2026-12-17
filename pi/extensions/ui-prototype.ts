import { type ChildProcess, spawn } from "node:child_process";
import { access, cp, readdir, readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const WIDGET_KEY = "ui-prototype";
const STATUS_KEY = "ui-prototype";
const STARTUP_TIMEOUT_MS = 15_000;
const ANSI_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
const REACT_GRAB_TEMPLATE_DIR = fileURLToPath(
  new URL("../skills/ui-prototype/templates/react-grab", import.meta.url),
);

export interface PiTheme {
  fg?: (color: string, text: string) => string;
}

export interface PiExtensionUI {
  notify?: (message: string, type?: "info" | "warning" | "error") => void;
  setStatus?: (key: string, text: string | undefined) => void;
  setWidget?: (key: string, content: string[] | undefined) => void;
  theme?: PiTheme;
}

export interface PiExtensionContext {
  cwd: string;
  hasUI?: boolean;
  ui?: PiExtensionUI;
}

export interface PiToolResult {
  content: Array<{ type: "text"; text: string }>;
  details?: Record<string, unknown>;
  isError?: boolean;
}

export interface PiExtensionAPI {
  on: (
    name: string,
    handler: (event: unknown, ctx: PiExtensionContext) => unknown,
  ) => void;
  registerCommand?: (
    name: string,
    definition: {
      description: string;
      handler: (args: string, ctx: PiExtensionContext) => Promise<void> | void;
    },
  ) => void;
  registerTool?: (definition: {
    name: string;
    label: string;
    description: string;
    promptSnippet?: string;
    parameters: Record<string, unknown>;
    execute: (
      callId: string,
      params: Record<string, unknown>,
      signal: AbortSignal | undefined,
      onUpdate: unknown,
      ctx: PiExtensionContext,
    ) => Promise<PiToolResult>;
  }) => void;
}

export type FrontendFramework =
  "vite" | "next-app" | "next-pages" | "react" | "unknown";

export interface PrototypeProjectInfo {
  hasPackageJson: boolean;
  hasReactGrab: boolean;
  hasDevScript: boolean;
  hasDesignDoc: boolean;
  packageManager: "pnpm" | "npm";
  framework: FrontendFramework;
  entryFile: string | undefined;
  isEntryInjected: boolean;
}

export interface PrototypeServerState {
  status: "starting" | "running";
  mode?: "proto" | "grab";
  directory: string;
  relativeDirectory: string;
  url: string | undefined;
  hasReactGrab: boolean;
  hasDesignDoc: boolean;
}

export interface ParsedProtoCommand {
  action: "default" | "init" | "start" | "stop" | "open" | "status" | "help";
  directory: string | undefined;
}

export interface ParsedGrabCommand {
  action: "default" | "attach" | "start" | "stop" | "open" | "status" | "help";
  directory: string | undefined;
}

export function stripAnsi(text: string): string {
  return text.replace(ANSI_PATTERN, "");
}

export function parseDevServerUrl(output: string): string | undefined {
  const clean = stripAnsi(output);
  for (const line of clean.split(/\r?\n/)) {
    const localMatch = line.match(
      /\bLocal:\s+(https?:\/\/[^\s"'<>]+?)(?=[,.)]?(?:\s|$))/i,
    );
    if (localMatch?.[1]) {
      return normalizeUrl(localMatch[1]);
    }
  }
  const loopbackMatch = clean.match(
    /(https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]):\d+(?:\/[^\s"'<>]*)?)/i,
  );
  if (loopbackMatch?.[1]) {
    return normalizeUrl(loopbackMatch[1]);
  }
  return undefined;
}

function normalizeUrl(raw: string): string {
  return raw.endsWith("/") ? raw.slice(0, -1) : raw;
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function findFirstExistingFile(
  directory: string,
  candidates: string[],
): Promise<string | undefined> {
  for (const candidate of candidates) {
    if (await fileExists(resolve(directory, candidate))) {
      return candidate;
    }
  }
  return undefined;
}

function hasDependency(
  groups: Array<Record<string, unknown> | undefined>,
  name: string,
): boolean {
  return groups.some(
    (group) =>
      typeof group === "object" && group !== null && Object.hasOwn(group, name),
  );
}

export async function detectPrototypeProject(
  directory: string,
): Promise<PrototypeProjectInfo> {
  const packageJsonPath = resolve(directory, "package.json");
  const hasDesignDoc = await fileExists(resolve(directory, "DESIGN.md"));
  const hasPnpmLock = await fileExists(resolve(directory, "pnpm-lock.yaml"));

  try {
    const raw = await readFile(packageJsonPath, "utf8");
    const parsed = JSON.parse(raw) as {
      packageManager?: unknown;
      scripts?: Record<string, unknown>;
      dependencies?: Record<string, unknown>;
      devDependencies?: Record<string, unknown>;
      optionalDependencies?: Record<string, unknown>;
      peerDependencies?: Record<string, unknown>;
    };
    const dependencyGroups = [
      parsed.dependencies,
      parsed.devDependencies,
      parsed.optionalDependencies,
      parsed.peerDependencies,
    ];
    const hasReactGrab = hasDependency(dependencyGroups, "react-grab");
    const hasNext = hasDependency(dependencyGroups, "next");
    const hasVite = hasDependency(dependencyGroups, "vite");
    const hasReact = hasDependency(dependencyGroups, "react");
    const hasDevScript = typeof parsed.scripts?.dev === "string";
    const prefersPnpm =
      hasPnpmLock ||
      (typeof parsed.packageManager === "string" &&
        parsed.packageManager.startsWith("pnpm@"));

    let framework: FrontendFramework = "unknown";
    let entryFile: string | undefined;

    if (hasNext) {
      const appLayout = await findFirstExistingFile(directory, [
        "src/app/layout.tsx",
        "src/app/layout.jsx",
        "app/layout.tsx",
        "app/layout.jsx",
      ]);
      if (appLayout) {
        framework = "next-app";
        entryFile = appLayout;
      } else {
        framework = "next-pages";
        entryFile = await findFirstExistingFile(directory, [
          "src/pages/_document.tsx",
          "src/pages/_document.jsx",
          "pages/_document.tsx",
          "pages/_document.jsx",
        ]);
      }
    } else if (hasVite) {
      framework = "vite";
      entryFile = await findFirstExistingFile(directory, [
        "src/main.tsx",
        "src/main.jsx",
        "src/main.ts",
        "src/main.js",
        "index.html",
      ]);
    } else if (hasReact) {
      framework = "react";
      entryFile = await findFirstExistingFile(directory, [
        "src/main.tsx",
        "src/main.jsx",
        "src/index.tsx",
        "src/index.jsx",
      ]);
    }

    let isEntryInjected = false;
    if (entryFile) {
      try {
        const entryContent = await readFile(
          resolve(directory, entryFile),
          "utf8",
        );
        isEntryInjected = entryContent.includes("react-grab");
      } catch {
        isEntryInjected = false;
      }
    }

    return {
      hasPackageJson: true,
      hasReactGrab,
      hasDevScript,
      hasDesignDoc,
      packageManager: prefersPnpm ? "pnpm" : "npm",
      framework,
      entryFile,
      isEntryInjected,
    };
  } catch {
    return {
      hasPackageJson: false,
      hasReactGrab: false,
      hasDevScript: false,
      hasDesignDoc,
      packageManager: hasPnpmLock ? "pnpm" : "npm",
      framework: "unknown",
      entryFile: undefined,
      isEntryInjected: false,
    };
  }
}

export function parseProtoCommandArgs(rawArgs: string): ParsedProtoCommand {
  const trimmed = rawArgs.trim();
  if (!trimmed) {
    return { action: "default", directory: undefined };
  }
  const [first, ...rest] = trimmed.split(/\s+/);
  const directory = rest.length > 0 ? rest.join(" ") : undefined;
  switch (first) {
    case "init":
    case "sandbox":
      return { action: "init", directory };
    case "start":
    case "stop":
    case "open":
    case "status":
    case "help":
      return { action: first, directory };
    default:
      return { action: "start", directory: trimmed };
  }
}

export function parseGrabCommandArgs(rawArgs: string): ParsedGrabCommand {
  const trimmed = rawArgs.trim();
  if (!trimmed) {
    return { action: "default", directory: undefined };
  }
  const [first, ...rest] = trimmed.split(/\s+/);
  const directory = rest.length > 0 ? rest.join(" ") : undefined;
  switch (first) {
    case "attach":
    case "start":
    case "stop":
    case "open":
    case "status":
    case "help":
      return { action: first, directory };
    default:
      return { action: "attach", directory: trimmed };
  }
}

export function formatGrabAttachGuide(
  directory: string,
  info: PrototypeProjectInfo,
): string {
  if (!info.hasPackageJson) {
    return `在 ${directory} 未找到 package.json。请指定前端项目目录（例如 /grab attach apps/web），或用 /proto init <目录> 创建独立沙盒。`;
  }
  const lines = [
    `目录：${directory}`,
    `框架：${info.framework}`,
    `react-grab 依赖：${info.hasReactGrab ? "已安装" : "未安装"}`,
    `入口注入：${info.entryFile ? `${info.entryFile}（${info.isEntryInjected ? "已注入" : "未注入"}）` : "未自动识别"}`,
  ];
  if (info.hasReactGrab && info.isEntryInjected) {
    lines.push(
      "状态：已就绪。运行 /grab start 启动本地预览，浏览器悬停元素按 ⌘C / Ctrl+C 抓取并粘贴到 Pi 即可精准定位修复。",
    );
    return lines.join("\n");
  }
  lines.push("推荐一键 DEV-only 接入（在目标项目目录执行）：");
  lines.push("  npx grab@latest init");
  if (info.framework === "vite" || info.framework === "react") {
    lines.push(
      `或手动安装依赖并在 ${info.entryFile ?? "src/main.tsx"} 顶部加入开发环境条件加载：`,
    );
    lines.push('  if (import.meta.env.DEV) { void import("react-grab"); }');
  } else if (info.framework === "next-app" || info.framework === "next-pages") {
    lines.push(
      `或手动在 ${info.entryFile ?? (info.framework === "next-app" ? "app/layout.tsx" : "pages/_document.tsx")} 的 <head> 中加入仅开发环境生效的 <Script src="//unpkg.com/react-grab/dist/index.global.js" strategy="beforeInteractive" />。`,
    );
  }
  lines.push("接入后可执行 /grab start 托管预览并在输入框上方常驻 URL。");
  return lines.join("\n");
}

export async function scaffoldPrototypeSandbox(
  baseCwd: string,
  directoryArg?: string,
  templateDir: string = REACT_GRAB_TEMPLATE_DIR,
): Promise<{ ok: boolean; directory: string; message: string }> {
  const targetDir = resolve(baseCwd, directoryArg ?? "ui-prototype");
  if (await fileExists(targetDir)) {
    try {
      const entries = await readdir(targetDir);
      if (entries.length > 0) {
        return {
          ok: false,
          directory: targetDir,
          message: `目标目录已存在且非空：${targetDir}。请指定新的空目录（例如 /proto init proto-sandbox），避免覆盖已有文件。`,
        };
      }
    } catch {
      return {
        ok: false,
        directory: targetDir,
        message: `目标路径已存在且不可作为空目录写入：${targetDir}。`,
      };
    }
  }
  await cp(templateDir, targetDir, { recursive: true });
  const rel = formatRelativeDirectory(baseCwd, targetDir);
  return {
    ok: true,
    directory: targetDir,
    message: `已创建 React + react-grab 原型/组件沙盒：${rel}。进入该目录执行 pnpm install（或 npm install）后，运行 /proto start ${rel} 即可启动预览。`,
  };
}

function paint(
  theme: PiTheme | undefined,
  color: string,
  text: string,
): string {
  return theme?.fg ? theme.fg(color, text) : text;
}

export function buildPrototypeWidgetLines(
  state: PrototypeServerState,
  theme?: PiTheme,
): string[] {
  const indicator =
    state.status === "running"
      ? paint(theme, "success", "●")
      : paint(theme, "warning", "◌");
  const scope =
    state.relativeDirectory && state.relativeDirectory !== "."
      ? ` [${state.relativeDirectory}]`
      : "";
  const urlText = state.url
    ? paint(theme, "accent", state.url)
    : paint(theme, "muted", "启动中...");
  const modeBadge = paint(
    theme,
    "dim",
    state.hasReactGrab ? "(react-grab)" : "(preview)",
  );
  const title = state.mode === "grab" ? "React Grab" : "UI Prototype";
  const commandPrefix = state.mode === "grab" ? "/grab" : "/proto";
  const header = `${indicator} ${title}${scope}  ${urlText}  ${modeBadge}`;
  const detailText = state.hasReactGrab
    ? `  浏览器悬停按 ⌘C / Ctrl+C 复制元素粘贴到此 · ${commandPrefix} open | stop`
    : `  本地预览运行中 · ${commandPrefix} open | stop`;
  return [header, paint(theme, "muted", detailText)];
}

function openBrowserUrl(url: string): Promise<void> {
  return new Promise((resolveOpen, rejectOpen) => {
    let command: string;
    let args: string[];
    if (process.platform === "darwin") {
      command = "open";
      args = [url];
    } else if (process.platform === "win32") {
      command = "cmd";
      args = ["/c", "start", "", url];
    } else {
      command = "xdg-open";
      args = [url];
    }
    const child = spawn(command, args, {
      stdio: "ignore",
      detached: true,
    });
    child.once("error", rejectOpen);
    child.unref();
    resolveOpen();
  });
}

function terminateChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return Promise.resolve();
  return new Promise((resolveExit) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveExit();
    };
    child.once("exit", done);
    child.once("error", done);

    let killedGroup = false;
    try {
      if (process.platform !== "win32" && typeof child.pid === "number") {
        process.kill(-child.pid, "SIGTERM");
        killedGroup = true;
      }
    } catch {
      // Fall back to direct child termination if process group kill fails.
    }
    if (!killedGroup) {
      try {
        child.kill("SIGTERM");
      } catch {
        done();
        return;
      }
    }

    const timer = setTimeout(() => {
      if (child.exitCode === null) {
        try {
          child.kill("SIGKILL");
        } catch {
          // Ignore already-exited child processes.
        }
      }
      done();
    }, 1000);
    (timer as { unref?: () => void }).unref?.();
  });
}

function terminateChildSync(child: ChildProcess): void {
  if (child.exitCode !== null || child.killed) return;
  try {
    if (process.platform !== "win32" && typeof child.pid === "number") {
      process.kill(-child.pid, "SIGTERM");
      return;
    }
  } catch {
    // Fall back to direct child termination if process group kill fails.
  }
  try {
    child.kill("SIGTERM");
  } catch {
    // Ignore already-exited child processes.
  }
}

function formatRelativeDirectory(baseCwd: string, targetDir: string): string {
  const rel = relative(baseCwd, targetDir).replaceAll("\\", "/");
  if (!rel || rel === ".") return ".";
  return rel.startsWith("..") ? targetDir : rel;
}

export interface PrototypeExtensionOptions {
  startupTimeoutMs?: number;
  openUrl?: (url: string) => Promise<void>;
  spawnDevServer?: (
    directory: string,
    project: PrototypeProjectInfo,
  ) => ChildProcess;
}

function defaultSpawnDevServer(
  directory: string,
  project: PrototypeProjectInfo,
): ChildProcess {
  if (process.platform === "win32") {
    return spawn(
      "cmd.exe",
      ["/d", "/s", "/c", `${project.packageManager} run dev`],
      {
        cwd: directory,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, FORCE_COLOR: "0" },
      },
    );
  }
  return spawn(project.packageManager, ["run", "dev"], {
    cwd: directory,
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
    env: { ...process.env, FORCE_COLOR: "0" },
  });
}

export function createUiPrototypeExtension(
  options: PrototypeExtensionOptions = {},
) {
  const startupTimeoutMs = options.startupTimeoutMs ?? STARTUP_TIMEOUT_MS;
  const openUrl = options.openUrl ?? openBrowserUrl;
  const spawnDevServer = options.spawnDevServer ?? defaultSpawnDevServer;

  return function uiPrototypeExtension(pi: PiExtensionAPI): void {
    let uiCtx: PiExtensionContext | null = null;
    let activeChild: ChildProcess | null = null;
    let activeState: PrototypeServerState | null = null;
    let exitCleanupRegistered = false;

    const cleanupOnProcessExit = () => {
      if (activeChild) {
        terminateChildSync(activeChild);
        activeChild = null;
      }
    };

    function renderUi(ctx: PiExtensionContext | null): void {
      if (!ctx?.hasUI || !ctx.ui) return;
      if (activeState) {
        ctx.ui.setStatus?.(STATUS_KEY, undefined);
        ctx.ui.setWidget?.(
          WIDGET_KEY,
          buildPrototypeWidgetLines(activeState, ctx.ui.theme),
        );
      } else {
        ctx.ui.setWidget?.(WIDGET_KEY, undefined);
      }
    }

    async function refreshIdleStatus(
      ctx: PiExtensionContext | null,
    ): Promise<void> {
      if (!ctx?.hasUI || !ctx.ui || activeState) return;
      const project = await detectPrototypeProject(ctx.cwd);
      if (activeState) return;
      ctx.ui.setStatus?.(
        STATUS_KEY,
        project.hasReactGrab ? "react-grab · /proto start" : undefined,
      );
    }

    async function stopServer(ctx: PiExtensionContext | null): Promise<string> {
      const previous = activeState;
      const child = activeChild;
      activeChild = null;
      activeState = null;

      if (exitCleanupRegistered) {
        process.off("exit", cleanupOnProcessExit);
        exitCleanupRegistered = false;
      }

      if (child) {
        await terminateChild(child);
      }

      renderUi(ctx ?? uiCtx);
      await refreshIdleStatus(ctx ?? uiCtx);

      if (!previous) {
        return "当前没有运行中的 UI 原型服务。";
      }
      return previous.url
        ? `已停止 UI 原型服务（${previous.url}）。`
        : "已停止 UI 原型服务。";
    }

    async function startServer(
      ctx: PiExtensionContext,
      directoryArg?: string,
      mode: "proto" | "grab" = "proto",
    ): Promise<{ ok: boolean; message: string; state?: PrototypeServerState }> {
      uiCtx = ctx;
      const targetDir = directoryArg ? resolve(ctx.cwd, directoryArg) : ctx.cwd;

      if (activeState && activeChild && activeChild.exitCode === null) {
        if (activeState.directory === targetDir) {
          activeState = { ...activeState, mode };
          renderUi(ctx);
          return {
            ok: true,
            message: activeState.url
              ? `本地预览服务已在运行：${activeState.url}`
              : "本地预览服务正在启动中。",
            state: activeState,
          };
        }
        await stopServer(ctx);
      }

      const project = await detectPrototypeProject(targetDir);
      if (!project.hasPackageJson || !project.hasDevScript) {
        return {
          ok: false,
          message: `在 ${targetDir} 中未找到包含 dev 脚本的 package.json。请先准备好 package.json，或指定正确目录：/${mode} start <目录>。`,
        };
      }

      const state: PrototypeServerState = {
        status: "starting",
        mode,
        directory: targetDir,
        relativeDirectory: formatRelativeDirectory(ctx.cwd, targetDir),
        url: undefined,
        hasReactGrab: project.hasReactGrab,
        hasDesignDoc: project.hasDesignDoc,
      };
      activeState = state;
      renderUi(ctx);

      const child = spawnDevServer(targetDir, project);
      activeChild = child;

      if (!exitCleanupRegistered) {
        process.once("exit", cleanupOnProcessExit);
        exitCleanupRegistered = true;
      }

      const recentOutput: string[] = [];
      const recordOutput = (chunk: string) => {
        const clean = stripAnsi(chunk).trim();
        if (!clean) return;
        for (const line of clean.split(/\r?\n/)) {
          recentOutput.push(line);
          if (recentOutput.length > 8) recentOutput.shift();
        }
      };

      const started = await new Promise<{ ok: boolean; message: string }>(
        (resolveStart) => {
          let settled = false;
          const finish = (result: { ok: boolean; message: string }) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolveStart(result);
          };

          const handleChunk = (data: Buffer | string) => {
            const text = String(data);
            recordOutput(text);
            if (activeChild !== child || !activeState) return;
            const foundUrl = parseDevServerUrl(text);
            if (foundUrl && activeState.url !== foundUrl) {
              activeState = {
                ...activeState,
                status: "running",
                url: foundUrl,
              };
              renderUi(uiCtx);
              finish({
                ok: true,
                message: `UI 原型预览已启动：${foundUrl}${project.hasReactGrab ? "（react-grab 已启用，浏览器悬停按 ⌘C / Ctrl+C 抓取元素）" : ""}`,
              });
            }
          };

          child.stdout?.on("data", handleChunk);
          child.stderr?.on("data", handleChunk);

          child.once("error", (error) => {
            if (activeChild === child) {
              activeChild = null;
              activeState = null;
              renderUi(uiCtx);
              void refreshIdleStatus(uiCtx);
            }
            finish({
              ok: false,
              message: `启动原型服务失败：${error.message}`,
            });
          });

          child.once("exit", (code, signal) => {
            const wasActive = activeChild === child;
            if (wasActive) {
              activeChild = null;
              activeState = null;
              renderUi(uiCtx);
              void refreshIdleStatus(uiCtx);
            }
            if (!settled) {
              const tail =
                recentOutput.length > 0 ? `\n${recentOutput.join("\n")}` : "";
              finish({
                ok: false,
                message: `原型服务在就绪前退出（code=${code ?? "null"}, signal=${signal ?? "none"}）。${tail}`,
              });
            } else if (wasActive) {
              uiCtx?.ui?.notify?.(
                `UI 原型服务已退出（code=${code ?? "null"}）。`,
                "warning",
              );
            }
          });

          const timer = setTimeout(() => {
            if (activeChild === child && activeState && !activeState.url) {
              finish({
                ok: false,
                message: `等待原型服务输出本地地址超时（${startupTimeoutMs}ms）。请检查是否缺少依赖或端口异常。`,
              });
            }
          }, startupTimeoutMs);
          (timer as { unref?: () => void }).unref?.();
        },
      );

      if (!started.ok && activeChild === child) {
        await stopServer(ctx);
      }

      return {
        ...started,
        ...(activeState ? { state: activeState } : {}),
      };
    }

    async function formatStatus(ctx: PiExtensionContext): Promise<string> {
      if (activeState) {
        return [
          `状态：${activeState.status === "running" ? "运行中" : "启动中"}`,
          `地址：${activeState.url ?? "尚未就绪"}`,
          `目录：${activeState.directory}`,
          `react-grab：${activeState.hasReactGrab ? "已检测到" : "未检测到"}`,
          `DESIGN.md：${activeState.hasDesignDoc ? "已存在" : "未创建"}`,
        ].join("\n");
      }
      const project = await detectPrototypeProject(ctx.cwd);
      return [
        "状态：未启动",
        `目录：${ctx.cwd}`,
        `dev 脚本：${project.hasDevScript ? "可用" : "未检测到"}`,
        `react-grab：${project.hasReactGrab ? "已检测到" : "未检测到"}`,
        `DESIGN.md：${project.hasDesignDoc ? "已存在" : "未创建"}`,
      ].join("\n");
    }

    pi.on("session_start", async (_event, ctx) => {
      uiCtx = ctx;
      if (activeState) {
        renderUi(ctx);
      } else {
        await refreshIdleStatus(ctx);
      }
    });

    pi.on("session_shutdown", async (_event, ctx) => {
      await stopServer(ctx);
      uiCtx = null;
    });

    pi.registerCommand?.("proto", {
      description:
        "创建或预览 UI 原型与组件沙盒：/proto [init [目录] | start [目录] | open | stop | status]",
      handler: async (args, ctx) => {
        uiCtx = ctx;
        const parsed = parseProtoCommandArgs(args);
        if (parsed.action === "help") {
          ctx.ui?.notify?.(
            "用法：/proto [init [目录] | sandbox [目录] | start [目录] | open | stop | status]",
            "info",
          );
          return;
        }
        if (parsed.action === "init") {
          const result = await scaffoldPrototypeSandbox(
            ctx.cwd,
            parsed.directory,
          );
          ctx.ui?.notify?.(result.message, result.ok ? "info" : "warning");
          return;
        }
        if (parsed.action === "stop") {
          const message = await stopServer(ctx);
          ctx.ui?.notify?.(message, "info");
          return;
        }
        if (parsed.action === "status") {
          ctx.ui?.notify?.(await formatStatus(ctx), "info");
          return;
        }
        if (parsed.action === "open") {
          if (!activeState?.url) {
            ctx.ui?.notify?.(
              "当前没有运行中的原型预览地址，请先执行 /proto start。",
              "warning",
            );
            return;
          }
          try {
            await openUrl(activeState.url);
            ctx.ui?.notify?.(`已在浏览器打开 ${activeState.url}`, "info");
          } catch (error) {
            const detail =
              error instanceof Error ? error.message : String(error);
            ctx.ui?.notify?.(`打开浏览器失败：${detail}`, "error");
          }
          return;
        }
        if (parsed.action === "default" && activeState?.url) {
          ctx.ui?.notify?.(await formatStatus(ctx), "info");
          return;
        }
        const result = await startServer(ctx, parsed.directory, "proto");
        ctx.ui?.notify?.(result.message, result.ok ? "info" : "error");
      },
    });

    pi.registerCommand?.("grab", {
      description:
        "附加 react-grab 到已有前端项目并托管预览：/grab [attach [目录] | start [目录] | open | stop | status]",
      handler: async (args, ctx) => {
        uiCtx = ctx;
        const parsed = parseGrabCommandArgs(args);
        if (parsed.action === "help") {
          ctx.ui?.notify?.(
            "用法：/grab [attach [目录] | start [目录] | open | stop | status]",
            "info",
          );
          return;
        }
        if (parsed.action === "stop") {
          const message = await stopServer(ctx);
          ctx.ui?.notify?.(message, "info");
          return;
        }
        if (parsed.action === "open") {
          if (!activeState?.url) {
            ctx.ui?.notify?.(
              "当前没有运行中的前端预览地址，请先执行 /grab start。",
              "warning",
            );
            return;
          }
          try {
            await openUrl(activeState.url);
            ctx.ui?.notify?.(`已在浏览器打开 ${activeState.url}`, "info");
          } catch (error) {
            const detail =
              error instanceof Error ? error.message : String(error);
            ctx.ui?.notify?.(`打开浏览器失败：${detail}`, "error");
          }
          return;
        }
        if (parsed.action === "start") {
          const result = await startServer(ctx, parsed.directory, "grab");
          ctx.ui?.notify?.(result.message, result.ok ? "info" : "error");
          return;
        }
        if (parsed.action === "status") {
          const targetDir = parsed.directory
            ? resolve(ctx.cwd, parsed.directory)
            : ctx.cwd;
          const info = await detectPrototypeProject(targetDir);
          const serverLines = activeState ? `\n${await formatStatus(ctx)}` : "";
          ctx.ui?.notify?.(
            `${formatGrabAttachGuide(targetDir, info)}${serverLines}`,
            "info",
          );
          return;
        }
        if (parsed.action === "default" && activeState?.url) {
          ctx.ui?.notify?.(await formatStatus(ctx), "info");
          return;
        }
        const targetDir = parsed.directory
          ? resolve(ctx.cwd, parsed.directory)
          : ctx.cwd;
        const info = await detectPrototypeProject(targetDir);
        ctx.ui?.notify?.(
          formatGrabAttachGuide(targetDir, info),
          info.hasPackageJson ? "info" : "warning",
        );
      },
    });

    pi.registerTool?.({
      name: "ui_prototype_preview",
      label: "UI Prototype Preview",
      description:
        "Scaffold a React + react-grab sandbox, or start, inspect, open, or stop a local UI prototype dev server and show its live URL and react-grab hint in Pi's persistent widget.",
      promptSnippet:
        "Scaffold a React + react-grab sandbox or manage a local UI dev server so Pi shows a persistent URL and react-grab banner.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          action: {
            type: "string",
            enum: ["init", "start", "stop", "status", "open"],
            description:
              "Lifecycle action: init scaffolds a react-grab sandbox; start/stop/status/open manage the dev server.",
          },
          directory: {
            type: "string",
            description:
              "Optional target directory relative to cwd (used with action=init or action=start).",
          },
          mode: {
            type: "string",
            enum: ["proto", "grab"],
            description:
              "Optional banner label mode (proto for prototype/sandbox, grab for existing frontend debugging).",
          },
        },
        required: ["action"],
      },
      async execute(_callId, params, _signal, _onUpdate, ctx) {
        uiCtx = ctx;
        const action = typeof params.action === "string" ? params.action : "";
        const directory =
          typeof params.directory === "string" ? params.directory : undefined;
        const mode = params.mode === "grab" ? "grab" : "proto";
        if (action === "init") {
          const result = await scaffoldPrototypeSandbox(ctx.cwd, directory);
          return {
            content: [{ type: "text", text: result.message }],
            details: { directory: result.directory },
            isError: !result.ok,
          };
        }
        if (action === "start") {
          const result = await startServer(ctx, directory, mode);
          return {
            content: [{ type: "text", text: result.message }],
            details: result.state ? { ...result.state } : {},
            isError: !result.ok,
          };
        }
        if (action === "stop") {
          const message = await stopServer(ctx);
          return { content: [{ type: "text", text: message }], details: {} };
        }
        if (action === "status") {
          const message = await formatStatus(ctx);
          return {
            content: [{ type: "text", text: message }],
            details: activeState ? { ...activeState } : {},
          };
        }
        if (action === "open") {
          if (!activeState?.url) {
            return {
              content: [
                {
                  type: "text",
                  text: "当前没有运行中的预览服务，无法打开浏览器。",
                },
              ],
              isError: true,
            };
          }
          await openUrl(activeState.url);
          return {
            content: [
              { type: "text", text: `已在浏览器打开 ${activeState.url}` },
            ],
            details: { url: activeState.url },
          };
        }
        return {
          content: [
            {
              type: "text",
              text: `不支持的 action：${action}。请使用 init、start、stop、status 或 open。`,
            },
          ],
          isError: true,
        };
      },
    });

    pi.registerTool?.({
      name: "react_grab_inspect",
      label: "React Grab Inspect",
      description:
        "Inspect an existing frontend directory to detect framework (Vite, Next.js, React), entry file, and DEV-only react-grab attachment status.",
      promptSnippet:
        "Inspect an existing frontend project for react-grab attachment status and DEV-only setup guidance.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          directory: {
            type: "string",
            description:
              "Optional frontend directory relative to cwd (defaults to cwd).",
          },
        },
      },
      async execute(_callId, params, _signal, _onUpdate, ctx) {
        const directory =
          typeof params.directory === "string" ? params.directory : undefined;
        const targetDir = directory ? resolve(ctx.cwd, directory) : ctx.cwd;
        const info = await detectPrototypeProject(targetDir);
        return {
          content: [
            { type: "text", text: formatGrabAttachGuide(targetDir, info) },
          ],
          details: { directory: targetDir, ...info },
          isError: !info.hasPackageJson,
        };
      },
    });
  };
}

export default createUiPrototypeExtension();
