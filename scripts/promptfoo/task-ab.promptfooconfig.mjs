import { TASK_AB_DEFINITIONS } from "./fixtures/task-ab-tasks.mjs";

const taskFilter = process.env.PI_BENCH_TASK_FILTER
  ? new Set(
      process.env.PI_BENCH_TASK_FILTER.split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    )
  : null;

const selectedTasks = taskFilter
  ? TASK_AB_DEFINITIONS.filter((t) => taskFilter.has(t.id))
  : TASK_AB_DEFINITIONS;

export default {
  description: "Agent Stack bare Pi vs stack A/B benchmark (6 tasks)",
  prompts: ["{{prompt}}"],
  providers: [
    {
      id: "file://./pi-provider.mjs",
      label: "bare",
      config: {
        arm: "bare",
        model: process.env.PI_BENCH_MODEL || "deepseek/deepseek-flash",
        thinking: process.env.PI_BENCH_THINKING || "low",
        piExecutable: process.env.PI_BENCH_PI || null,
        autoConfirmGate: true,
        timeoutMs: 240_000,
      },
    },
    {
      id: "file://./pi-provider.mjs",
      label: "stack",
      config: {
        arm: "stack",
        model: process.env.PI_BENCH_MODEL || "deepseek/deepseek-flash",
        thinking: process.env.PI_BENCH_THINKING || "low",
        tarballPath: process.env.PI_BENCH_TARBALL || null,
        piExecutable: process.env.PI_BENCH_PI || null,
        autoConfirmGate: true,
        timeoutMs: 240_000,
      },
    },
  ],
  evaluateOptions: {
    maxConcurrency: 1,
    cache: false,
  },
  tests: selectedTasks.map((task) => ({
    description: `${task.id} — ${task.name}`,
    vars: {
      taskId: task.id,
      prompt: task.prompt,
      autoConfirmGate: true,
    },
    assert: [
      {
        type: "javascript",
        value: (output) => {
          const parsed =
            typeof output === "string" ? JSON.parse(output) : output;
          const verdict = parsed?.verdict;
          if (!verdict || typeof verdict.pass !== "boolean") {
            return {
              pass: false,
              score: 0,
              reason: `Missing task verdict for ${task.id}`,
            };
          }
          return {
            pass: verdict.pass,
            score: verdict.pass ? 1 : 0,
            reason: verdict.reason || (verdict.pass ? "PASS" : "FAIL"),
          };
        },
      },
    ],
  })),
};
