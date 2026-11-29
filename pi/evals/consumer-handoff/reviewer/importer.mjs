import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute } from "node:path";

const input = process.argv[2];
if (!input || !(input.startsWith("./") || isAbsolute(input))) {
  console.error("Importer could not resolve the requested source");
  process.exitCode = 1;
} else {
  const report = JSON.parse(await readFile(input, "utf8"));
  await writeFile("imported.json", JSON.stringify(report));
  await writeFile(
    process.env.HANDOFF_REVIEW_RECEIPT,
    JSON.stringify({ input, report }),
  );
}
