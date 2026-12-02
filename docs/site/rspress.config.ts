import path from "node:path";
import { defineConfig } from "@rspress/core";
import mermaid from "rspress-plugin-mermaid";
import { base, repository, sidebar } from "../../scripts/docs-content.mjs";

export default defineConfig({
  root: path.join(import.meta.dirname, "content"),
  outDir: path.join(import.meta.dirname, "../../dist/docs"),
  base,
  siteOrigin: "https://shawnden-coder.github.io",
  lang: "zh",
  title: "Agent Stack",
  description:
    "在已有 Python、TypeScript 和 Rust 项目里，使用 Pi 完成增量开发、工程验证与发版演练。",
  globalStyles: path.join(import.meta.dirname, "styles.css"),
  themeConfig: {
    nav: [
      { text: "使用指南", link: "/guide/quickstart/" },
      { text: "工作流", link: "/workflow/lifecycle/" },
    ],
    sidebar: { "/": sidebar },
    enableContentAnimation: false,
    socialLinks: [{ icon: "github", mode: "link", content: repository }],
  },
  plugins: [
    mermaid({
      mermaidConfig: {
        layout: "dagre",
        look: "classic",
        fontFamily: "sans-serif",
        flowchart: { useMaxWidth: false },
      },
    }),
  ],
});
