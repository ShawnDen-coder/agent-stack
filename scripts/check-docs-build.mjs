import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { base, pages } from "./docs-content.mjs";

const output = path.resolve(import.meta.dirname, "../dist/docs");
let checked = 0;
for (const page of pages) {
  const file = path.join(output, page.route, "index.html");
  assert.ok(existsSync(file), `Missing page: ${page.route}`);
  const html = readFileSync(file, "utf8");
  assert.match(html, /<h1\b/, `Missing prerendered content: ${page.route}`);
  const pageUrl = new URL(
    `${base}${page.route.slice(1)}`,
    "https://docs.invalid",
  );
  for (const [, raw] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = new URL(raw.replaceAll("&amp;", "&"), pageUrl);
    if (url.origin !== pageUrl.origin) continue;
    assert.ok(
      url.pathname.startsWith(base),
      `Link lost Pages base: ${page.route}: ${raw}`,
    );
    let target = path.resolve(
      output,
      decodeURIComponent(url.pathname.slice(base.length)),
    );
    assert.ok(target === output || target.startsWith(`${output}${path.sep}`));
    if (existsSync(target) && statSync(target).isDirectory())
      target = path.join(target, "index.html");
    assert.ok(
      existsSync(target),
      `Missing link or asset: ${page.route}: ${raw}`,
    );
    if (url.hash && target.endsWith(".html")) {
      const anchor = decodeURIComponent(url.hash.slice(1));
      const content = readFileSync(target, "utf8");
      assert.ok(
        content.includes(`id="${anchor}"`),
        `Missing anchor: ${page.route}: ${raw}`,
      );
    }
    checked += 1;
  }
}
assert.ok(existsSync(path.join(output, "404.html")), "Missing static 404 page");
assert.ok(existsSync(path.join(output, ".nojekyll")), "Missing .nojekyll");
console.log(
  `Verified ${pages.length} prerendered pages and ${checked} local links/assets under ${base}.`,
);
