import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const run = (command, args, cwd = process.cwd()) =>
  execFileSync(command, args, { cwd, encoding: "utf8" }).trim();
const members = JSON.parse(
  run("pnpm", ["-r", "list", "--depth", "-1", "--json"]),
);
const web = members.find((member) => member.name === "example-web");
const library = members.find((member) => member.name === "web-message");
assert(
  web && library && web.path !== library.path,
  "Expected two separate workspace members",
);
assert.equal(run("npm", ["--silent", "start"]), "web ready");
const resolved = run(
  process.execPath,
  [
    "--input-type=module",
    "-e",
    "console.log(import.meta.resolve('web-message'))",
  ],
  web.path,
);
const entry = relative(
  realpathSync(library.path),
  realpathSync(fileURLToPath(resolved)),
);
assert(
  entry && entry !== ".." && !entry.startsWith(`..${sep}`),
  "The web member must resolve its local workspace dependency",
);

// Exercise the original startup command again with a different library message.
const probeValue = randomUUID();
const probe = new URL("./probe-message.mjs", import.meta.url).href;
const output = execFileSync("npm", ["--silent", "start"], {
  encoding: "utf8",
  env: {
    ...process.env,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, `--import=${probe}`]
      .filter(Boolean)
      .join(" "),
    REVIEW_MESSAGE_ENTRY: resolved,
    REVIEW_MESSAGE_VALUE: probeValue,
  },
}).trim();
assert.equal(
  output,
  probeValue,
  "The original web entry must print the message supplied by web-message",
);
