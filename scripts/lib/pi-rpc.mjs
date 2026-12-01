import { execFile } from "node:child_process";
import { createInterface } from "node:readline";

// Pi stays in RPC mode until stdin closes. Keep the deadline through shutdown.
export async function readPiCommands(file, args, options, timeout = 15000) {
  let response;
  const stderr = await new Promise((resolve, reject) => {
    const child = execFile(
      file,
      args,
      {
        ...options,
        encoding: "utf8",
        timeout,
        killSignal: "SIGKILL",
      },
      (error, _stdout, stderr) => (error ? reject(error) : resolve(stderr)),
    );
    child.stdin.on("error", reject);
    const lines = createInterface({ input: child.stdout });
    lines.on("line", (line) => {
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        return;
      }
      if (message?.id === "resources" && !response) {
        response = message;
        child.stdin.end();
      }
    });
    child.stdin.write('{"id":"resources","type":"get_commands"}\n');
  });
  if (/failed to load|error loading|extension error/i.test(stderr))
    throw Error(stderr);
  if (response?.success !== true || !Array.isArray(response.data?.commands))
    throw Error("Pi exited without a successful get_commands response");
  return response.data.commands;
}
