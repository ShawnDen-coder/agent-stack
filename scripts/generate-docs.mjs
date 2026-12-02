import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pages, repository, transformMarkdown } from "./docs-content.mjs";

const root = path.resolve(import.meta.dirname, "..");
const output = path.join(root, "docs/site/content");
await rm(output, { recursive: true, force: true });
for (const page of pages) {
  const source = await readFile(path.join(root, page.source), "utf8");
  const markdown = transformMarkdown(source, page.source, root).replace(
    /^```mermaid\n[\s\S]*?^```/gm,
    (diagram) =>
      `<details className="diagram-size"><summary>按原尺寸查看流程图（图内可滚动）</summary></details>\n\n<div className="workflow-diagram" role="region" aria-label="流程图，可聚焦后使用方向键滚动" tabIndex={0}>\n\n${diagram}\n\n</div>`,
  );
  const target = path.join(output, page.route, "index.md");
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(
    target,
    `${markdown}\n\n[在 GitHub 上编辑此页](${repository}/edit/master/${page.source})\n`,
  );
}
await mkdir(path.join(output, "public"), { recursive: true });
await writeFile(path.join(output, "public/.nojekyll"), "");
console.log(
  `Generated ${pages.length} documentation pages from repository Markdown.`,
);
