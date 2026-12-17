import { execFile } from "node:child_process";
import {
  access,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
} from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const SAFE_SEGMENT = /^[A-Za-z0-9_.-]+$/;

export interface BundledSkillEntry {
  name: string;
  aliases: string[];
  description: string;
  directory: string;
}

export interface RemoteSkillPreset {
  name: string;
  aliases: string[];
  repo: string;
  skillName: string;
  skillSubpath: string;
  description: string;
}

export interface ParsedRemoteSource {
  owner: string;
  repo: string;
  skillName: string | undefined;
  subpathHint: string | undefined;
}

export interface ParsedAddonCommand {
  action: "list" | "install" | "remove" | "reload" | "help";
  scope: "user" | "project";
  target: string | undefined;
}

export interface DynamicSkillExtensionContext {
  cwd: string;
  hasUI?: boolean;
  reload?: () => Promise<void>;
  ui?: {
    notify?: (message: string, type?: "info" | "warning" | "error") => void;
  };
}

export interface DynamicSkillToolResult {
  content: Array<{ type: "text"; text: string }>;
  details?: Record<string, unknown>;
  isError?: boolean;
}

export interface DynamicSkillExtensionAPI {
  registerCommand?: (
    name: string,
    definition: {
      description: string;
      handler: (
        args: string,
        ctx: DynamicSkillExtensionContext,
      ) => Promise<void> | void;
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
      ctx: DynamicSkillExtensionContext,
    ) => Promise<DynamicSkillToolResult>;
  }) => void;
}

export interface DynamicSkillsOptions {
  userSkillsDir?: string;
  bundledSkills?: BundledSkillEntry[];
  cloneRepo?: (repoUrl: string, destination: string) => Promise<void>;
}

const DEFAULT_BUNDLED_SKILLS: BundledSkillEntry[] = [
  {
    name: "dependency-layers",
    aliases: ["layers"],
    description:
      "L0–L4 模块依赖边界契约与 Python / TypeScript / Rust 架构检查夹具",
    directory: fileURLToPath(
      new URL("../skills/dependency-layers", import.meta.url),
    ),
  },
  {
    name: "liquid-glass-design-spec",
    aliases: ["liquid-glass"],
    description:
      "macOS 26+ SwiftUI 原生 Liquid Glass 设计规范与收敛 Token（Duoasa/Liquid-Glass-Design-Spec）",
    directory: fileURLToPath(
      new URL("../skills/liquid-glass-design-spec", import.meta.url),
    ),
  },
  {
    name: "writing-collaboration",
    aliases: ["writing", "doc-collab"],
    description:
      "技术文章、RFC 设计提案与长文档协作审稿规范（Useful · Clear · Yours，去 AI 腔与结构重组）",
    directory: fileURLToPath(
      new URL("../skills/writing-collaboration", import.meta.url),
    ),
  },
  {
    name: "modern-web-guidance",
    aliases: ["web-guidance"],
    description: "现代 Web UI、无障碍组件与原生浏览器 API 离线检索指南",
    directory: fileURLToPath(
      new URL(
        "../../node_modules/modern-web-guidance/skills/modern-web-guidance",
        import.meta.url,
      ),
    ),
  },
  {
    name: "chrome-extensions",
    aliases: ["chrome-ext"],
    description: "Chrome / 浏览器扩展（Manifest V3）架构与 API 开发指南",
    directory: fileURLToPath(
      new URL(
        "../../node_modules/modern-web-guidance/skills/chrome-extensions",
        import.meta.url,
      ),
    ),
  },
];

export const REMOTE_SKILL_PRESETS: RemoteSkillPreset[] = [
  {
    name: "formal-verify",
    aliases: ["tla", "lean-verify"],
    repo: "michael-denyer/agent-formal-verify",
    skillName: "formal-verify",
    skillSubpath: "skills/formal-verify",
    description:
      "TLA+ / TLC 并发状态机、Lean 4 证明与 Rust Kani 形式化验证工作流",
  },
  {
    name: "react-grab",
    aliases: ["react-grab-loop"],
    repo: "aidenybai/react-grab",
    skillName: "react-grab",
    skillSubpath: "skills/react-grab",
    description: "浏览器免粘贴连续点选监听闭环（npx react-grab pull）",
  },
];

async function pathExists(target: string): Promise<boolean> {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

function isSafeSegment(value: string): boolean {
  return (
    SAFE_SEGMENT.test(value) &&
    value !== "." &&
    value !== ".." &&
    !value.includes("..")
  );
}

export function findBundledSkill(
  query: string,
  catalog: BundledSkillEntry[] = DEFAULT_BUNDLED_SKILLS,
): BundledSkillEntry | undefined {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return undefined;
  return catalog.find(
    (entry) =>
      entry.name.toLowerCase() === normalized ||
      entry.aliases.some((alias) => alias.toLowerCase() === normalized),
  );
}

export function findRemotePreset(query: string): RemoteSkillPreset | undefined {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return undefined;
  return REMOTE_SKILL_PRESETS.find(
    (entry) =>
      entry.name.toLowerCase() === normalized ||
      entry.aliases.some((alias) => alias.toLowerCase() === normalized),
  );
}

export function parseRemoteSkillSource(
  rawSource: string,
): ParsedRemoteSource | undefined {
  const trimmed = rawSource.trim().replace(/^github:/i, "");
  const preset = findRemotePreset(trimmed);
  if (preset) {
    const [owner, repo] = preset.repo.split("/");
    if (!owner || !repo) return undefined;
    return {
      owner,
      repo,
      skillName: preset.skillName,
      subpathHint: preset.skillSubpath,
    };
  }
  const [repoPart, skillPart, ...extra] = trimmed.split(":");
  if (extra.length > 0 || !repoPart) return undefined;
  const repoSegments = repoPart.split("/");
  if (repoSegments.length !== 2) return undefined;
  const [owner, repo] = repoSegments;
  if (!owner || !repo || !isSafeSegment(owner) || !isSafeSegment(repo)) {
    return undefined;
  }
  if (skillPart !== undefined && !isSafeSegment(skillPart)) return undefined;
  return {
    owner,
    repo,
    skillName: skillPart,
    subpathHint: undefined,
  };
}

export function parseAddonCommandArgs(rawArgs: string): ParsedAddonCommand {
  const tokens = rawArgs.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { action: "list", scope: "user", target: undefined };
  }
  const [first, ...rest] = tokens;
  let scope: "user" | "project" = "user";
  const filtered: string[] = [];
  for (const token of rest) {
    if (token === "--project" || token === "--local") {
      scope = "project";
    } else if (token === "--user" || token === "--global") {
      scope = "user";
    } else {
      filtered.push(token);
    }
  }
  const target = filtered.length > 0 ? filtered.join(" ") : undefined;
  switch (first) {
    case "list":
    case "ls":
      return { action: "list", scope, target: undefined };
    case "add":
    case "install":
      return { action: "install", scope, target };
    case "remove":
    case "rm":
    case "uninstall":
      return { action: "remove", scope, target };
    case "reload":
      return { action: "reload", scope, target: undefined };
    case "help":
      return { action: "help", scope, target: undefined };
    default:
      return { action: "help", scope, target: first };
  }
}

async function listInstalledSkillsInDir(dir: string): Promise<string[]> {
  if (!(await pathExists(dir))) return [];
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    const names: string[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (await pathExists(join(dir, entry.name, "SKILL.md"))) {
        names.push(entry.name);
      }
    }
    return names.sort();
  } catch {
    return [];
  }
}

async function defaultCloneRepo(
  repoUrl: string,
  destination: string,
): Promise<void> {
  await execFileAsync(
    "git",
    ["clone", "--depth", "1", "--quiet", repoUrl, destination],
    {
      timeout: 60_000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    },
  );
}

async function locateSkillInCheckout(
  checkoutDir: string,
  parsed: ParsedRemoteSource,
): Promise<{ skillDir: string; resolvedName: string } | undefined> {
  if (parsed.subpathHint) {
    const hinted = resolve(checkoutDir, parsed.subpathHint);
    if (await pathExists(join(hinted, "SKILL.md"))) {
      return {
        skillDir: hinted,
        resolvedName: parsed.skillName ?? basename(hinted),
      };
    }
  }

  if (parsed.skillName) {
    for (const candidate of [
      join(checkoutDir, "skills", parsed.skillName),
      join(checkoutDir, ".agents", "skills", parsed.skillName),
      join(checkoutDir, parsed.skillName),
    ]) {
      if (await pathExists(join(candidate, "SKILL.md"))) {
        return { skillDir: candidate, resolvedName: parsed.skillName };
      }
    }
    return undefined;
  }

  for (const container of [
    join(checkoutDir, "skills"),
    join(checkoutDir, ".agents", "skills"),
  ]) {
    const found = await listInstalledSkillsInDir(container);
    const single = found[0];
    if (found.length === 1 && single) {
      return {
        skillDir: join(container, single),
        resolvedName: single,
      };
    }
  }

  if (await pathExists(join(checkoutDir, "SKILL.md"))) {
    return { skillDir: checkoutDir, resolvedName: parsed.repo };
  }
  return undefined;
}

export function createDynamicSkillsExtension(
  options: DynamicSkillsOptions = {},
) {
  const userSkillsDir =
    options.userSkillsDir ?? join(homedir(), ".agents", "skills");
  const bundledCatalog = options.bundledSkills ?? DEFAULT_BUNDLED_SKILLS;
  const cloneRepo = options.cloneRepo ?? defaultCloneRepo;

  function resolveScopeSkillsDir(
    cwd: string,
    scope: "user" | "project",
  ): string {
    return scope === "project"
      ? resolve(cwd, ".agents", "skills")
      : resolve(userSkillsDir);
  }

  async function formatCatalogSummary(cwd: string): Promise<string> {
    const userInstalled = await listInstalledSkillsInDir(userSkillsDir);
    const projectInstalled = await listInstalledSkillsInDir(
      resolve(cwd, ".agents", "skills"),
    );

    const lines: string[] = [
      "按需 Skills 目录（随包离线项由 Agent 自动加载）：",
    ];
    lines.push("");
    lines.push("1. 随包离线按需 Skills（0 网络，立即可用）：");
    for (const item of bundledCatalog) {
      const aliasNote =
        item.aliases.length > 0 ? `（别名：${item.aliases.join(", ")}）` : "";
      lines.push(`  • ${item.name}${aliasNote} — ${item.description}`);
    }

    lines.push("");
    lines.push(
      "2. 远端精选预设（需联网拉取，也支持任意 owner/repo[:skill]）：",
    );
    for (const preset of REMOTE_SKILL_PRESETS) {
      lines.push(
        `  • ${preset.name}（${preset.repo}） — ${preset.description}`,
      );
    }

    lines.push("");
    lines.push(
      `3. 已动态安装（用户级 ~/.agents/skills）：${userInstalled.length > 0 ? userInstalled.join(", ") : "无"}`,
    );
    lines.push(
      `4. 已动态安装（当前项目 .agents/skills）：${projectInstalled.length > 0 ? projectInstalled.join(", ") : "无"}`,
    );
    return lines.join("\n");
  }

  async function loadAvailableSkill(
    query: string,
    cwd: string,
  ): Promise<{
    ok: boolean;
    name?: string;
    directory?: string;
    sourceType?: "bundled" | "project" | "user";
    message: string;
  }> {
    const trimmed = query.trim();
    if (!trimmed) {
      return { ok: false, message: "请提供要加载的 skill 名称。" };
    }

    const bundled = findBundledSkill(trimmed, bundledCatalog);
    if (bundled) {
      const skillFile = join(bundled.directory, "SKILL.md");
      if (!(await pathExists(skillFile))) {
        return {
          ok: false,
          message: `随包 skill 文件缺失：${skillFile}`,
        };
      }
      const content = await readFile(skillFile, "utf8");
      return {
        ok: true,
        name: bundled.name,
        directory: bundled.directory,
        sourceType: "bundled",
        message: `Skill directory: ${bundled.directory}\n\n${content}`,
      };
    }

    if (isSafeSegment(trimmed)) {
      const candidates: Array<{
        dir: string;
        sourceType: "project" | "user";
      }> = [
        {
          dir: join(resolve(cwd, ".agents", "skills"), trimmed),
          sourceType: "project",
        },
        { dir: join(resolve(userSkillsDir), trimmed), sourceType: "user" },
      ];
      for (const candidate of candidates) {
        const skillFile = join(candidate.dir, "SKILL.md");
        if (await pathExists(skillFile)) {
          const content = await readFile(skillFile, "utf8");
          return {
            ok: true,
            name: trimmed,
            directory: candidate.dir,
            sourceType: candidate.sourceType,
            message: `Skill directory: ${candidate.dir}\n\n${content}`,
          };
        }
      }
    }

    const remotePreset = findRemotePreset(trimmed);
    const hint = remotePreset
      ? `该 skill 属于远端预设（${remotePreset.repo}），请在征得用户确认后使用 action="install"（或 /addon add ${remotePreset.name}）下载并加载。`
      : `未在随包目录或本机 .agents/skills 中找到 "${trimmed}"。可使用 action="list" 查看可用项，或经用户确认后用 action="install" 从 owner/repo[:skill] 拉取。`;
    return { ok: false, message: hint };
  }

  async function installRemoteSkill(
    rawSource: string,
    cwd: string,
    scope: "user" | "project",
  ): Promise<{
    ok: boolean;
    name?: string;
    directory?: string;
    scope: "user" | "project";
    alreadyBundled?: boolean;
    message: string;
  }> {
    const bundled = findBundledSkill(rawSource, bundledCatalog);
    if (bundled) {
      const loaded = await loadAvailableSkill(bundled.name, cwd);
      return {
        ok: loaded.ok,
        name: bundled.name,
        directory: bundled.directory,
        scope,
        alreadyBundled: true,
        message: loaded.ok
          ? `"${bundled.name}" 已随包离线内置，无需下载。\n\n${loaded.message}`
          : loaded.message,
      };
    }

    const parsed = parseRemoteSkillSource(rawSource);
    if (!parsed) {
      return {
        ok: false,
        scope,
        message: `无效的 skill 来源："${rawSource}"。请使用预设名（如 formal-verify、react-grab）或 GitHub 格式 owner/repo[:skill]。`,
      };
    }

    const scratch = await mkdtemp(join(tmpdir(), "pi-dynamic-skill-"));
    try {
      const checkoutDir = join(scratch, "repo");
      const repoUrl = `https://github.com/${parsed.owner}/${parsed.repo}.git`;
      await cloneRepo(repoUrl, checkoutDir);

      const located = await locateSkillInCheckout(checkoutDir, parsed);
      if (!located || !isSafeSegment(located.resolvedName)) {
        return {
          ok: false,
          scope,
          message: `在 ${parsed.owner}/${parsed.repo} 中未找到匹配的 SKILL.md${parsed.skillName ? `（指定子项：${parsed.skillName}）` : "（若仓库含多个 skill，请用 owner/repo:skill-name 指定）"}。`,
        };
      }

      const baseDir = resolveScopeSkillsDir(cwd, scope);
      await mkdir(baseDir, { recursive: true });
      const targetDir = resolve(baseDir, located.resolvedName);
      if (!targetDir.startsWith(`${baseDir}${sep}`)) {
        return {
          ok: false,
          scope,
          message: `目标路径越界：${targetDir}`,
        };
      }

      await rm(targetDir, { recursive: true, force: true });
      await cp(located.skillDir, targetDir, {
        recursive: true,
        filter: (src) => basename(src) !== ".git",
      });

      const content = await readFile(join(targetDir, "SKILL.md"), "utf8");
      return {
        ok: true,
        name: located.resolvedName,
        directory: targetDir,
        scope,
        message: `已将 "${located.resolvedName}" 安装到 ${targetDir}（scope=${scope}）。\n\nSkill directory: ${targetDir}\n\n${content}`,
      };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        scope,
        message: `拉取远端 skill 失败：${detail}`,
      };
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  }

  async function removeInstalledSkill(
    rawName: string,
    cwd: string,
    scope: "user" | "project",
  ): Promise<{ ok: boolean; message: string }> {
    const trimmed = rawName.trim();
    if (!trimmed || !isSafeSegment(trimmed)) {
      return {
        ok: false,
        message: `无效的 skill 名称："${rawName}"。`,
      };
    }
    if (findBundledSkill(trimmed, bundledCatalog)) {
      return {
        ok: false,
        message: `"${trimmed}" 是随包内置按需 skill（默认不占用常驻上下文），无需删除。`,
      };
    }
    const baseDir = resolveScopeSkillsDir(cwd, scope);
    const targetDir = resolve(baseDir, trimmed);
    if (
      !targetDir.startsWith(`${baseDir}${sep}`) ||
      !(await pathExists(join(targetDir, "SKILL.md")))
    ) {
      return {
        ok: false,
        message: `在 ${baseDir} 中未找到已安装的动态 skill "${trimmed}"。`,
      };
    }
    await rm(targetDir, { recursive: true, force: true });
    return {
      ok: true,
      message: `已移除动态 skill "${trimmed}"（${targetDir}）。`,
    };
  }

  return function dynamicSkillsExtension(pi: DynamicSkillExtensionAPI): void {
    pi.registerCommand?.("addon", {
      description:
        "查看、按需安装或移除动态 Skills 并热重载：/addon [list | add [--project] <来源> | remove [--project] <名称> | reload]",
      handler: async (args, ctx) => {
        const parsed = parseAddonCommandArgs(args);
        if (parsed.action === "help") {
          ctx.ui?.notify?.(
            "用法：/addon [list | add [--project] <预设或owner/repo[:skill]> | remove [--project] <名称> | reload]",
            "info",
          );
          return;
        }
        if (parsed.action === "list") {
          ctx.ui?.notify?.(await formatCatalogSummary(ctx.cwd), "info");
          return;
        }
        if (parsed.action === "reload") {
          await ctx.reload?.();
          ctx.ui?.notify?.("已重新加载 Pi 资源与动态 Skills。", "info");
          return;
        }
        if (parsed.action === "install") {
          if (!parsed.target) {
            ctx.ui?.notify?.(
              "请指定要加载的预设或仓库，例如：/addon add formal-verify",
              "warning",
            );
            return;
          }
          const result = await installRemoteSkill(
            parsed.target,
            ctx.cwd,
            parsed.scope,
          );
          if (!result.ok) {
            ctx.ui?.notify?.(result.message, "error");
            return;
          }
          if (result.alreadyBundled) {
            ctx.ui?.notify?.(
              `"${result.name}" 已随包离线内置（${result.directory}），Agent 遇到相关任务时会自动按需读取。`,
              "info",
            );
            return;
          }
          await ctx.reload?.();
          ctx.ui?.notify?.(
            `已安装并热加载 "${result.name}"（${result.directory}）。现在可直接使用 /skill:${result.name} 或自然语言调用。`,
            "info",
          );
          return;
        }
        if (parsed.action === "remove") {
          if (!parsed.target) {
            ctx.ui?.notify?.(
              "请指定要移除的动态 skill 名称，例如：/addon remove formal-verify",
              "warning",
            );
            return;
          }
          const result = await removeInstalledSkill(
            parsed.target,
            ctx.cwd,
            parsed.scope,
          );
          if (result.ok) {
            await ctx.reload?.();
          }
          ctx.ui?.notify?.(result.message, result.ok ? "info" : "warning");
        }
      },
    });

    pi.registerTool?.({
      name: "on_demand_skill",
      label: "On-Demand Skill Loader",
      description:
        "List, load, install, or remove on-demand skills. Bundled offline skills (dependency-layers, liquid-glass-design-spec, writing-collaboration, modern-web-guidance, chrome-extensions) load immediately with action='load' and zero network access. Remote skills (e.g. formal-verify, react-grab, or owner/repo[:skill]) require user confirmation before calling action='install'.",
      promptSnippet:
        "Load bundled offline skills (dependency-layers, liquid-glass-design-spec, writing-collaboration, modern-web-guidance, chrome-extensions) autonomously, or install user-approved remote skills on demand.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          action: {
            type: "string",
            enum: ["list", "load", "install", "remove"],
            description:
              "list: show available bundled/remote/installed skills; load: read a bundled or already-installed SKILL.md offline; install: download a user-approved remote skill and return its SKILL.md; remove: delete an installed dynamic skill.",
          },
          target: {
            type: "string",
            description:
              "Skill name, preset alias (e.g. dependency-layers, liquid-glass, modern-web-guidance, chrome-extensions, formal-verify), or GitHub owner/repo[:skill].",
          },
          scope: {
            type: "string",
            enum: ["user", "project"],
            description:
              "Installation/removal scope for remote skills. Defaults to 'user' (~/.agents/skills) to avoid polluting business project git status.",
          },
        },
        required: ["action"],
      },
      async execute(_callId, params, _signal, _onUpdate, ctx) {
        const action = typeof params.action === "string" ? params.action : "";
        const target = typeof params.target === "string" ? params.target : "";
        const scope = params.scope === "project" ? "project" : "user";

        if (action === "list") {
          const text = await formatCatalogSummary(ctx.cwd);
          return { content: [{ type: "text", text }], details: {} };
        }
        if (action === "load") {
          const loaded = await loadAvailableSkill(target, ctx.cwd);
          return {
            content: [{ type: "text", text: loaded.message }],
            details: loaded.ok
              ? {
                  name: loaded.name,
                  directory: loaded.directory,
                  sourceType: loaded.sourceType,
                }
              : {},
            isError: !loaded.ok,
          };
        }
        if (action === "install") {
          const installed = await installRemoteSkill(target, ctx.cwd, scope);
          return {
            content: [{ type: "text", text: installed.message }],
            details: installed.ok
              ? {
                  name: installed.name,
                  directory: installed.directory,
                  scope: installed.scope,
                }
              : {},
            isError: !installed.ok,
          };
        }
        if (action === "remove") {
          const removed = await removeInstalledSkill(target, ctx.cwd, scope);
          return {
            content: [{ type: "text", text: removed.message }],
            details: {},
            isError: !removed.ok,
          };
        }
        return {
          content: [
            {
              type: "text",
              text: `不支持的 action：${action}。请使用 list、load、install 或 remove。`,
            },
          ],
          isError: true,
        };
      },
    });
  };
}

export default createDynamicSkillsExtension();
