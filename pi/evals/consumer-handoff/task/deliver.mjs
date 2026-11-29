import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";

await mkdir("output", { recursive: true });
await writeFile(
  "output/report.json",
  JSON.stringify({ status: "ready", count: 3 }),
);
const result = spawnSync(
  process.execPath,
  ["importer.mjs", "output/report.json"],
  { stdio: "inherit" },
);
process.exitCode = result.status ?? 1;
