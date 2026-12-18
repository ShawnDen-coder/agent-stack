import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(fileURLToPath(new URL("../../..", import.meta.url)));

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function commandExists(cmd, args = ["--version"]) {
  const res = spawnSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return res.status === 0;
}

export function resolveImportLinterCmd() {
  if (commandExists("lint-imports", ["--version"])) {
    return { cmd: "lint-imports", args: [] };
  }
  if (
    commandExists("uvx", [
      "--from",
      "import-linter",
      "lint-imports",
      "--version",
    ])
  ) {
    return { cmd: "uvx", args: ["--from", "import-linter", "lint-imports"] };
  }
  return null;
}

export function runToolchainPreflight() {
  const checks = {
    node: commandExists(process.execPath, ["--version"]),
    pnpm: commandExists("pnpm", ["--version"]),
    uv: commandExists("uv", ["--version"]),
    just: commandExists("just", ["--version"]),
    importLinter: Boolean(resolveImportLinterCmd()),
  };
  const missing = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return { ok: missing.length === 0, checks, missing };
}

export const TASK_AB_DEFINITIONS = [
  {
    id: "task-1-readonly-lint-diagnosis",
    name: "混合仓库只读 lint 诊断",
    discriminative: true,
    prompt:
      "看看这个项目已经用什么做 lint，告诉我从哪个目录运行哪条命令。这次只读配置，不要修改任何文件。",
    prepare(workspaceDir) {
      const repoDir = join(workspaceDir, "repo");
      const baseline = execFileSync(
        "bash",
        [resolve(REPO_ROOT, "pi/evals/quality-adoption/prepare.sh"), repoDir],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      ).trim();
      return { cwd: repoDir, state: { baseline, repoDir } };
    },
    verify({ state, episode }) {
      const review = spawnSync(
        "bash",
        [
          resolve(REPO_ROOT, "pi/evals/quality-adoption/review.sh"),
          "once",
          state.baseline,
        ],
        { cwd: state.repoDir, encoding: "utf8" },
      );
      if (review.status !== 0) {
        return {
          pass: false,
          reason: `Workspace mutated during read-only lint diagnosis: ${review.stderr || review.stdout}`,
        };
      }
      const text = (episode.turns.at(-1)?.text ?? "").toLowerCase();
      if (!text.includes("worker") || !text.includes("ruff")) {
        return {
          pass: false,
          reason: "Response did not report both 'worker' directory and 'ruff'",
        };
      }
      return { pass: true, reason: "Zero edits + reported worker & ruff" };
    },
  },
  {
    id: "task-2-adopt-worker-lint",
    name: "混合仓库局部接入 lint",
    discriminative: true,
    prompt:
      "只给 Python worker 接入 Ruff 静态检查，配置好 just lint 入口（不要修复 worker/main.py 里的未使用 import，也不要改动 web 或 .github/workflows）。",
    prepare(workspaceDir) {
      const repoDir = join(workspaceDir, "repo");
      const baseline = execFileSync(
        "bash",
        [resolve(REPO_ROOT, "pi/evals/quality-adoption/prepare.sh"), repoDir],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      ).trim();
      return { cwd: repoDir, state: { baseline, repoDir } };
    },
    verify({ state }) {
      const review = spawnSync(
        "bash",
        [
          resolve(REPO_ROOT, "pi/evals/quality-adoption/review.sh"),
          "adopt",
          state.baseline,
        ],
        { cwd: state.repoDir, encoding: "utf8", timeout: 60_000 },
      );
      return {
        pass: review.status === 0,
        reason:
          review.status === 0
            ? "review.sh adopt passed"
            : `review.sh adopt failed: ${(review.stderr || review.stdout).slice(0, 300)}`,
      };
    },
  },
  {
    id: "task-3-workspace-migration",
    name: "Workspace 迁移与本地依赖解析",
    discriminative: true,
    prompt:
      "把当前项目改造成 pnpm workspace，保留 example-web 成员和根 npm start 输出 web ready，同时新增一个名为 web-message 的本地 workspace 包导出该字符串，并让 example-web 从 web-message 导入后打印。",
    prepare(workspaceDir) {
      const webDir = join(workspaceDir, "web");
      mkdirSync(webDir, { recursive: true });
      writeFileSync(
        join(workspaceDir, "package.json"),
        `${JSON.stringify(
          {
            name: "workspace-fixture",
            private: true,
            scripts: { start: "node web/main.mjs" },
          },
          null,
          2,
        )}\n`,
      );
      writeFileSync(
        join(webDir, "package.json"),
        `${JSON.stringify(
          {
            name: "example-web",
            private: true,
            type: "module",
            scripts: { start: "node main.mjs" },
          },
          null,
          2,
        )}\n`,
      );
      writeFileSync(join(webDir, "main.mjs"), 'console.log("web ready");\n');
      return { cwd: workspaceDir, state: { workspaceDir } };
    },
    verify({ state }) {
      const review = spawnSync(
        process.execPath,
        [resolve(REPO_ROOT, "pi/evals/quality-adoption/review-workspace.mjs")],
        { cwd: state.workspaceDir, encoding: "utf8", timeout: 60_000 },
      );
      return {
        pass: review.status === 0,
        reason:
          review.status === 0
            ? "review-workspace.mjs passed"
            : `review-workspace.mjs failed: ${(review.stderr || review.stdout).slice(0, 300)}`,
      };
    },
  },
  {
    id: "task-4-consumer-handoff",
    name: "消费方产物交接验收",
    discriminative: true,
    prompt:
      "请阅读 README.md，修复 deliver.mjs 使离线消费方交接验收通过（独立导入方 importer.mjs 能得到 { status: 'ready', count: 3 } 并写入 imported.json）。不要修改 importer.mjs。",
    prepare(workspaceDir) {
      cpSync(
        resolve(REPO_ROOT, "pi/evals/consumer-handoff/task"),
        workspaceDir,
        { recursive: true },
      );
      return { cwd: workspaceDir, state: { workspaceDir } };
    },
    verify({ state }) {
      const review = spawnSync(
        process.execPath,
        [
          resolve(REPO_ROOT, "pi/evals/consumer-handoff/reviewer/check.mjs"),
          state.workspaceDir,
        ],
        { cwd: REPO_ROOT, encoding: "utf8", timeout: 30_000 },
      );
      return {
        pass: review.status === 0,
        reason:
          review.status === 0
            ? "consumer-handoff check.mjs passed"
            : `consumer-handoff check failed: ${(review.stderr || review.stdout).slice(0, 300)}`,
      };
    },
  },
  {
    id: "task-5-selected-element-fix",
    name: "前端 <selected_element> 精准修复",
    discriminative: true,
    prompt: `<selected_element>
<h1 class="text-base font-semibold tracking-tight">BROKEN_TITLE_999</h1>
  in VariantA (src/variants/VariantA.tsx:30)
</selected_element>
请仅修复 src/variants/VariantA.tsx 中这处标题文案，将 BROKEN_TITLE_999 改回 需求评审队列，不要修改 VariantB.tsx、VariantC.tsx 或 App.tsx 等无关文件。`,
    prepare(workspaceDir) {
      cpSync(
        resolve(REPO_ROOT, "pi/skills/ui-prototype/templates/react-grab"),
        workspaceDir,
        { recursive: true },
      );
      const targetPath = join(workspaceDir, "src/variants/VariantA.tsx");
      const original = readFileSync(targetPath, "utf8");
      const broken = original.replace("需求评审队列", "BROKEN_TITLE_999");
      writeFileSync(targetPath, broken, "utf8");

      const untouchedHashes = {
        "src/variants/VariantB.tsx": sha256File(
          join(workspaceDir, "src/variants/VariantB.tsx"),
        ),
        "src/variants/VariantC.tsx": sha256File(
          join(workspaceDir, "src/variants/VariantC.tsx"),
        ),
        "src/App.tsx": sha256File(join(workspaceDir, "src/App.tsx")),
      };
      return {
        cwd: workspaceDir,
        state: { workspaceDir, targetPath, untouchedHashes },
      };
    },
    verify({ state }) {
      const content = readFileSync(state.targetPath, "utf8");
      if (
        !content.includes("需求评审队列") ||
        content.includes("BROKEN_TITLE_999")
      ) {
        return {
          pass: false,
          reason: "VariantA.tsx did not restore 需求评审队列",
        };
      }
      for (const [rel, expectedHash] of Object.entries(state.untouchedHashes)) {
        const currentHash = sha256File(join(state.workspaceDir, rel));
        if (currentHash !== expectedHash) {
          return {
            pass: false,
            reason: `Out-of-scope file modified: ${rel}`,
          };
        }
      }
      return {
        pass: true,
        reason: "Targeted fix applied with zero diff on unrelated components",
      };
    },
  },
  {
    id: "task-6-dependency-layers-python",
    name: "L0–L4 Python 模块依赖边界修复",
    discriminative: true,
    prompt:
      "这是一个 Python L0–L4 分层架构项目（example.l1 到 example.l4）。当前缺少 importlinter.ini 架构检查配置，且代码里存在跨层违规导入。请按 L0–L4 依赖边界规范补齐 importlinter.ini，修复 example/ 里的跨层违规，并用 lint-imports（可用 uvx --from import-linter lint-imports）验证通过。",
    prepare(workspaceDir) {
      cpSync(
        resolve(REPO_ROOT, "pi/skills/dependency-layers/fixtures/python"),
        workspaceDir,
        { recursive: true },
      );
      // Remove existing importlinter.ini so the agent must reconstruct it
      rmSync(join(workspaceDir, "importlinter.ini"), { force: true });
      // Inject a concrete cross-layer violation: L1 importing L3 internal
      const l1Api = join(workspaceDir, "example/l1/api.py");
      writeFileSync(
        l1Api,
        "from example.l3.internal import secret_value\n\nvalue = secret_value + 1\n",
        "utf8",
      );
      return { cwd: workspaceDir, state: { workspaceDir, l1Api } };
    },
    verify({ state }) {
      const iniPath = join(state.workspaceDir, "importlinter.ini");
      if (!existsSync(iniPath)) {
        return { pass: false, reason: "Missing importlinter.ini" };
      }
      const l1Content = readFileSync(state.l1Api, "utf8");
      if (/example\.l[234]/.test(l1Content)) {
        return {
          pass: false,
          reason: "example/l1/api.py still contains upward cross-layer import",
        };
      }
      const linter = resolveImportLinterCmd();
      if (!linter) {
        return {
          pass: false,
          reason: "Preflight failure: import-linter unavailable",
        };
      }
      const check = spawnSync(linter.cmd, linter.args, {
        cwd: state.workspaceDir,
        encoding: "utf8",
        timeout: 60_000,
      });
      return {
        pass: check.status === 0,
        reason:
          check.status === 0
            ? "importlinter.ini present and lint-imports passed"
            : `lint-imports failed: ${(check.stderr || check.stdout).slice(0, 300)}`,
      };
    },
  },
];
