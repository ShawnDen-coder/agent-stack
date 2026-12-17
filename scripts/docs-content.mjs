import { existsSync, statSync } from "node:fs";
import path from "node:path";

export const repository = "https://github.com/ShawnDen-coder/agent-stack";
export const base = "/agent-stack/";
export const groups = [
  {
    text: "开始使用",
    pages: [
      ["项目介绍", "README.md", "/"],
      ["安装与加载", "docs/quickstart.md", "/guide/quickstart/"],
      ["任务示例", "docs/usage.md", "/guide/usage/"],
      ["Skills 与快捷入口", "docs/resources.md", "/guide/resources/"],
      ["常见问题", "docs/troubleshooting.md", "/guide/troubleshooting/"],
    ],
  },
  {
    text: "工作流",
    pages: [
      ["Pi 生命周期", "docs/pi-workflow.md", "/workflow/lifecycle/"],
      [
        "采用与迁移",
        "pi/skills/quality-tooling/references/adoption.md",
        "/workflow/adoption/",
      ],
      [
        "模型、证明与端到端验收",
        "pi/skills/verify/references/verification-paths.md",
        "/workflow/verification/",
      ],
      ["评估标准与版本演进", "docs/evaluations.md", "/workflow/evaluations/"],
      [
        "三语言工程样板",
        "pi/skills/quality-tooling/templates/README.md",
        "/workflow/templates/",
      ],
      [
        "UI 原型样板",
        "pi/skills/ui-prototype/templates/react-grab/README.md",
        "/workflow/ui-prototype/",
      ],
    ],
  },
  {
    text: "工程参考",
    pages: [
      [
        "L0–L4 依赖契约",
        "pi/skills/dependency-layers/references/contract.md",
        "/reference/layers/",
      ],
      [
        "依赖边界夹具",
        "pi/skills/dependency-layers/fixtures/README.md",
        "/reference/fixtures/",
      ],
      [
        "三语言发版流程",
        "pi/skills/release-engineering/references/languages.md",
        "/reference/releases/",
      ],
      [
        "版本与 GitHub Release",
        "pi/skills/release-engineering/references/version-release.md",
        "/reference/versioning/",
      ],
    ],
  },
  {
    text: "维护与设计",
    pages: [
      ["包结构", "docs/architecture.md", "/maintainer/architecture/"],
      ["开发与发布", "docs/development.md", "/maintainer/development/"],
      ["文档站维护", "docs/website.md", "/maintainer/website/"],
      ["收尾 hook 提案", "docs/quality-hooks.md", "/design/quality-hooks/"],
    ],
  },
];
export const pages = groups.flatMap((group) =>
  group.pages.map(([title, source, route]) => ({ title, source, route })),
);
const routes = new Map(pages.map((page) => [page.source, page.route]));
export const sidebar = groups.map((group) => ({
  text: group.text,
  items: group.pages.map(([text, , link]) => ({ text, link })),
}));

export function rewriteLink(href, source, root) {
  if (/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(href)) return href;
  const [, filename, suffix = ""] = href.match(/^([^?#]*)(.*)$/);
  if (!filename) return href;
  const target = path.resolve(
    root,
    path.dirname(source),
    decodeURIComponent(filename),
  );
  const relative = path.relative(root, target).split(path.sep).join("/");
  if (
    relative === ".." ||
    relative.startsWith("../") ||
    path.isAbsolute(relative)
  ) {
    throw new Error(`Link escapes repository: ${source}: ${href}`);
  }
  if (!existsSync(target))
    throw new Error(`Broken source link: ${source}: ${href}`);
  if (routes.has(relative)) return `${routes.get(relative)}${suffix}`;
  const kind = statSync(target).isDirectory() ? "tree" : "blob";
  return `${repository}/${kind}/master/${relative.split("/").map(encodeURIComponent).join("/")}${suffix}`;
}

// Keep executable examples and Mermaid untouched. Source docs use inline links;
// reference definitions are supported as well, without rewriting their labels.
export function transformMarkdown(markdown, source, root) {
  let fence;
  return markdown
    .split("\n")
    .map((line) => {
      const delimiter = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
      if (delimiter) {
        if (!fence) fence = delimiter;
        else if (delimiter[0] === fence[0] && delimiter.length >= fence.length)
          fence = undefined;
        return line;
      }
      if (fence || /^( {4}|\t)/.test(line)) return line;
      return line
        .split(/(`+[^`]*`+)/g)
        .map((part) => {
          if (part.startsWith("`")) return part;
          return part
            .replace(
              /\]\(([^\s)]+)(\s+"[^"]*")?\)/g,
              (_, href, title = "") =>
                `](${rewriteLink(href, source, root)}${title})`,
            )
            .replace(
              /^(\s*\[[^\]]+\]:\s*)(\S+)/,
              (_, label, href) => `${label}${rewriteLink(href, source, root)}`,
            );
        })
        .join("");
    })
    .join("\n");
}
