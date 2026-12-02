# 文档站维护

文档站采用与 [Full Stack Example](https://shawnden-coder.github.io/full-stack-example/) 相同的 Rspress 文档布局，提供分类导航、页内目录、本地全文搜索、明暗主题和 Mermaid 流程图。内容从本仓库 Markdown 生成，网站不另存一份手写正文。

## 本地预览

使用 Node.js 24+ 和根 `package.json` 指定的 pnpm 版本：

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm docs:dev
```

打开终端显示的地址，访问 `/agent-stack/`。`docs:dev` 启动前生成文档；修改原始 Markdown 后，需要重新运行命令生成。修改主题样式由开发服务器热更新。

验证生产构建：

```sh
pnpm check
pnpm docs:build
pnpm docs:preview
```

`docs:build` 会重新生成内容、静态渲染站点，再检查每页正文、站内链接、锚点和资源是否存在。最终产物位于 `dist/docs/`。预览生产产物时也保留 `/agent-stack/` 子路径。

## 内容与导航

| 位置                          | 维护内容                                      |
| ----------------------------- | --------------------------------------------- |
| `README.md`、`docs/*.md`      | 项目介绍、用户指南和维护文档。                |
| `pi/skills/` 中的参考文档     | 随包分发的规则、样板说明和发布流程。          |
| `scripts/docs-content.mjs`    | 页面来源、路由、侧栏分类和链接转换。          |
| `docs/site/rspress.config.ts` | 站点标题、Pages 子路径、主题与 Mermaid 插件。 |
| `docs/site/styles.css`        | 中文排版、绿色链接和焦点样式。                |

新增页面时，在 `groups` 中登记标题、源文件和唯一的站内路由。相对 Markdown 链接若目标已登记，就转换成站内链接；其他已存在的源码文件和目录转换到 GitHub。缺失文件会使生成失败。代码块、行内代码和 Mermaid 源码保留原样。

`docs/site/content/` 是生成目录，`dist/docs/` 是构建目录，两者均不提交。文档工具只放在开发依赖，站点产物不随 Pi 包发布。

当前使用 Rspress 2.1.5 与 rspress-plugin-mermaid 2.0.0。插件采用 Mermaid 12，要求支持 ES2024 的浏览器（Safari 17.4+）；站点显式使用 `layout: "dagre"` 与 `look: "classic"` 保留已有图形布局风格，明暗主题仍随站点切换。升级后需在浏览器中确认流程图，不能只看构建是否成功。[插件兼容性说明](https://github.com/rstackjs/rspress-plugins/tree/main/packages/rspress-plugin-mermaid#mermaid-12-compatibility)

## GitHub Pages 部署

目标地址为 `https://shawnden-coder.github.io/agent-stack/`。首次启用时，在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。目标地址只有在部署成功后才可访问。

[Documentation 工作流](../.github/workflows/pages.yml)在 PR 中仅构建和检查；合入 `master` 或在该分支手动运行后，上传 `dist/docs/` 并部署到 `github-pages` 环境。其他分支的手动执行只构建。构建作业只有源码读取权限，部署作业单独授予 `pages: write` 与 `id-token: write`。

GitHub Pages 与 npm 包发布是独立流程，不生成版本标签、不上传 npm 包。仓库 Pages 设置和上线操作需要仓库管理员按授权执行。

## 排查构建或部署

- **页面存在但资源 404**：检查 `base` 与仓库路径是否一致；不要把 `dist/docs/` 当作根路径预览。参见 [Rspress 部署说明](https://rspress.rs/guide/basic/deploy)。
- **链接或锚点检查失败**：修正原 Markdown 的目标或标题，再重新构建；不要编辑生成文件。
- **Mermaid 报错**：检查原始代码块，确认生产预览能渲染。静态 HTML 检查不代替浏览器渲染验证。
- **部署作业失败**：确认 Pages 来源为 GitHub Actions，检查 `github-pages` 环境的分支限制和作业权限。参见 [GitHub Pages 配置说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
