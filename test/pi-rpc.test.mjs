import assert from "node:assert/strict";
import { test } from "node:test";
import { readPiCommands } from "../scripts/lib/pi-rpc.mjs";

const reply = `process.stdin.once("data", () => {
  console.log(JSON.stringify({ id: "resources", success: true, data: { commands: [] } }));
});
process.stdin.on("end", () => `;

test("RPC requires a successful exit after get_commands", async () => {
  const run = (code) =>
    readPiCommands(process.execPath, ["-e", `${reply}${code});`], {});
  assert.deepEqual(await run("process.exit(0)"), []);
  await assert.rejects(run("process.exit(7)"), { code: 7 });
  if (process.platform !== "win32")
    await assert.rejects(run('process.kill(process.pid, "SIGTERM")'), {
      signal: "SIGTERM",
    });
});

test("RPC deadline also terminates a child that hangs after replying", async () => {
  const script = `${reply}setInterval(() => {}, 1000));`;
  await assert.rejects(
    readPiCommands(process.execPath, ["-e", script], {}, 1200),
    (error) => error.killed === true,
  );
});
