// Loaded only by benchmark scripts in isolated Pi environments, outside user config.
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import {
  createAssistantMessageEventStream,
  getCurrentSystemPrompt,
  getCurrentTools,
  toToolDeclaration,
} from "@earendil-works/pi-ai";

function sha256(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export default function (pi) {
  let turnIndex = 0;

  pi.registerProvider("benchmark-local", {
    api: "benchmark-local-api",
    baseUrl: "http://unused.invalid",
    apiKey: "fixture",
    models: [
      {
        type: "chat",
        id: "local",
        name: "Local benchmark fixture",
        reasoning: false,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 131072,
        maxTokens: 256,
      },
    ],
    streamSimple(model, context) {
      turnIndex += 1;
      const systemPrompt = getCurrentSystemPrompt(context.messages) ?? "";
      const activeTools = getCurrentTools(context.messages).map(
        toToolDeclaration,
      );
      const activeToolsJson = JSON.stringify(activeTools);
      const systemPromptBytes = Buffer.byteLength(systemPrompt, "utf8");
      const activeToolSchemaBytes = Buffer.byteLength(activeToolsJson, "utf8");
      const systemPromptSha256 = sha256(systemPrompt);
      const activeToolsSha256 = sha256(activeToolsJson);
      const prefixSha256 = sha256(
        JSON.stringify({ systemPrompt, activeTools }),
      );

      const allTools =
        typeof pi.getAllTools === "function"
          ? pi.getAllTools().map((tool) => ({
              name: tool.name,
              description: tool.description ?? "",
              promptSnippet: tool.promptSnippet ?? "",
              promptGuidelines: Array.isArray(tool.promptGuidelines)
                ? tool.promptGuidelines
                : [],
              sourceInfo: tool.sourceInfo ?? null,
            }))
          : [];

      const commands =
        typeof pi.getCommands === "function"
          ? pi.getCommands().map((cmd) => ({
              name: cmd.name,
              description: cmd.description ?? "",
              sourceInfo: cmd.sourceInfo ?? null,
            }))
          : [];

      if (process.env.PI_BENCH_CAPTURE) {
        const record = {
          turnIndex,
          timestamp: new Date().toISOString(),
          cwd: process.cwd(),
          systemPrompt,
          systemPromptBytes,
          systemPromptSha256,
          activeTools,
          activeToolCount: activeTools.length,
          activeToolSchemaBytes,
          activeToolsSha256,
          prefixSha256,
          allTools,
          commands,
        };
        appendFileSync(
          process.env.PI_BENCH_CAPTURE,
          `${JSON.stringify(record)}\n`,
        );
      }

      const stream = createAssistantMessageEventStream();
      const message = {
        role: "assistant",
        api: model.api,
        provider: model.provider,
        model: model.id,
        content: [{ type: "text", text: "ok" }],
        usage: {
          input: 0,
          output: 0,
          cacheRead: 0,
          cacheWrite: 0,
          totalTokens: 0,
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
        },
        stopReason: "stop",
        timestamp: Date.now(),
      };
      stream.push({ type: "start", partial: message });
      stream.push({ type: "done", reason: "stop", message });
      stream.end();
      return stream;
    },
  });
}
