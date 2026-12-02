import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  pages,
  repository,
  rewriteLink,
  transformMarkdown,
} from "../scripts/docs-content.mjs";

test("documentation links route to pages or existing repository sources", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "agent-stack-docs-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "docs"));
  writeFileSync(path.join(root, "docs/quickstart.md"), "# Start\n");
  writeFileSync(path.join(root, "package.json"), "{}\n");
  assert.equal(
    rewriteLink("docs/quickstart.md#安装", "README.md", root),
    "/guide/quickstart/#安装",
  );
  assert.equal(
    rewriteLink("../package.json", "docs/quickstart.md", root),
    `${repository}/blob/master/package.json`,
  );
  assert.equal(
    rewriteLink("https://example.com/a", "README.md", root),
    "https://example.com/a",
  );
  assert.equal(rewriteLink("#本节", "README.md", root), "#本节");
  assert.throws(
    () => rewriteLink("missing.md", "README.md", root),
    /Broken source link/,
  );
  assert.throws(
    () => rewriteLink("../outside.md", "README.md", root),
    /escapes repository/,
  );
  assert.throws(
    () => rewriteLink("%2e%2e/outside.md", "README.md", root),
    /escapes repository/,
  );
  assert.equal(new Set(pages.map((page) => page.route)).size, pages.length);
  assert.equal(new Set(pages.map((page) => page.source)).size, pages.length);
});

test("documentation generation preserves code and rewrites prose links", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "agent-stack-docs-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "docs"));
  writeFileSync(path.join(root, "docs/quickstart.md"), "# Start\n");
  const example = "[example](missing.md)";
  const source = `[Start](docs/quickstart.md "Guide")\n\n\`\`\`md\n${example}\n\`\`\`\n\n\`${example}\`\n\n[guide]: docs/quickstart.md\n`;
  const result = transformMarkdown(source, "README.md", root);
  assert.ok(result.includes('[Start](/guide/quickstart/ "Guide")'));
  assert.ok(result.includes(`\`\`\`md\n${example}\n\`\`\``));
  assert.ok(result.includes(`\`${example}\``));
  assert.ok(result.includes("[guide]: /guide/quickstart/"));
});
