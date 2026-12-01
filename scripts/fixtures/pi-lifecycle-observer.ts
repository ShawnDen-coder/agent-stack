// Loaded only by the Pi 1.7.0 acceptance test, outside the user's configuration.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import {
  createAssistantMessageEventStream,
  getCurrentSystemPrompt,
} from "@earendil-works/pi-ai";

export default function (pi) {
  const record = (event) =>
    appendFileSync(process.env.PI_TEST_TRACE, `${event}\n`);
  for (const event of [
    "session_start",
    "resources_discover",
    "input",
    "before_agent_start",
    "agent_start",
    "turn_start",
    "turn_end",
    "agent_end",
    "agent_before_settle",
    "agent_settled",
    "tool_call",
  ])
    pi.on(event, () => {
      record(event);
    });

  let abortTurn = false;
  pi.on("before_agent_start", (event) => {
    abortTurn = event.prompt === "Abort the lifecycle fixture.";
  });
  pi.on("turn_start", (_event, ctx) => {
    if (abortTurn) ctx.abort();
  });

  pi.registerProvider("workflow-test", {
    api: "workflow-test-api",
    baseUrl: "http://unused.invalid",
    apiKey: "fixture",
    models: [
      {
        type: "chat",
        id: "local",
        name: "Local fixture",
        reasoning: false,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 65536,
        maxTokens: 128,
      },
    ],
    streamSimple(model, context) {
      const prompt = getCurrentSystemPrompt(context.messages);
      const shared = readFileSync(process.env.PI_TEST_AGENT, "utf8").trim();
      if (
        prompt.split(shared).length === 2 &&
        prompt.includes("fixture-project-instruction")
      )
        record("package-and-project-in-provider-prompt");
      const userText = context.messages
        .filter((message) => message.role === "user")
        .flatMap((message) =>
          typeof message.content === "string"
            ? [message.content]
            : message.content
                .filter((part) => part.type === "text")
                .map((part) => part.text),
        )
        .join("\n");
      writeFileSync(
        process.env.PI_TEST_INPUT,
        JSON.stringify({
          userText,
          extensionSources: [...pi.getCommands(), ...pi.getAllTools()]
            .map((entry) => entry.sourceInfo?.path)
            .filter(Boolean),
          qualitySkillAvailable: prompt
            .replaceAll("\\", "/")
            .includes("quality-tooling/SKILL.md"),
        }),
      );
      const stream = createAssistantMessageEventStream();
      const message = {
        role: "assistant",
        api: model.api,
        provider: model.provider,
        model: model.id,
        content: [{ type: "text", text: "done" }],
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
