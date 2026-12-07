import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomInt, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import {
  blindReview,
  currentProtocol,
  digest,
  score,
  suiteHashes,
  suites,
} from "./review.mjs";

const usage = [
  "collect BASELINE.md CANDIDATE.md PROVIDER/MODEL RUN_DIR [ROUNDS=3] [development|holdout]",
  "score RUN_DIR",
].join("\n");
const load = (file) => JSON.parse(readFileSync(file, "utf8"));
function save(file, data) {
  const temp = `${file}.tmp`;
  writeFileSync(temp, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
  renameSync(temp, file);
}

function readAnswer(stdout, model) {
  let reply;
  for (const line of stdout.split("\n").filter((line) => line.trim())) {
    const event = JSON.parse(line);
    if (event.type === "message_end" && event.message.role === "assistant")
      reply = event.message;
  }
  assert(reply?.stopReason === "stop", "Pi returned no complete answer");
  assert.equal(
    `${reply.provider}/${reply.model}`,
    model,
    "Pi used a different model",
  );
  const answer = reply.content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n")
    .trim();
  assert(answer, "Pi returned an empty answer");
  return answer;
}

function collect(args) {
  assert(args.length >= 4 && args.length <= 6, usage);
  const [
    baselineFile,
    candidateFile,
    model,
    dir,
    repetitions = "3",
    suite = "development",
  ] = args;
  assert(Object.hasOwn(suites, suite), "Select development or holdout");
  const cases = suites[suite];
  const rounds = Number(repetitions);
  assert(
    Number.isSafeInteger(rounds) && rounds >= 1,
    "Expected a positive integer for ROUNDS",
  );
  assert(/^[^/\s]+\/\S+$/.test(model), "Specify the exact provider/model");
  const prompts = {
    baseline: readFileSync(baselineFile, "utf8"),
    candidate: readFileSync(candidateFile, "utf8"),
  };
  assert(
    prompts.baseline.trim() && prompts.candidate.trim(),
    "Both prompts must contain text",
  );
  assert.notEqual(
    prompts.baseline.trim(),
    prompts.candidate.trim(),
    "Both prompts are identical",
  );
  const folder = resolve(dir);
  const privateFile = join(folder, "run.json");
  const reviewFile = join(folder, "review.json");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const lock = join(folder, ".collect.lock");
  writeFileSync(lock, String(process.pid), { flag: "wx", mode: 0o600 });
  try {
    assert(
      !existsSync(reviewFile),
      "Collection complete. Use score or a new directory.",
    );
    const cwd = join(folder, "workspace");
    mkdirSync(cwd, { recursive: true });
    const env = {
      ...process.env,
      PI_CODING_AGENT_DIR: resolve(
        process.env.PI_EVAL_AGENT_DIR || join(folder, "pi-config"),
      ),
    };
    function pi(args) {
      try {
        return execFileSync("pi", args, {
          cwd,
          env,
          stdio: ["ignore", "pipe", "inherit"],
          encoding: "utf8",
          timeout: 300000,
          maxBuffer: 32 * 1024 * 1024,
        });
      } catch (error) {
        throw Error(
          `Pi failed (${error.code ?? error.signal ?? error.status}). Completed answers are saved in ${folder}.`,
        );
      }
    }
    const modelConfig = join(env.PI_CODING_AGENT_DIR, "models.json");
    const config = {
      protocol: currentProtocol,
      suite,
      suiteHash: suiteHashes[suite],
      model,
      thinking: process.env.PI_EVAL_THINKING || "off",
      rounds,
      piVersion: pi(["--version"]).trim(),
      modelConfigHash: existsSync(modelConfig)
        ? digest(readFileSync(modelConfig))
        : null,
      baselineHash: digest(prompts.baseline),
      candidateHash: digest(prompts.candidate),
    };
    const run = existsSync(privateFile)
      ? load(privateFile)
      : {
          id: randomUUID(),
          startedAt: new Date().toISOString(),
          config,
          trials: Array.from({ length: rounds }, (_, round) =>
            cases.map(({ id }) => ({
              round: round + 1,
              caseId: id,
              candidateLabel: randomInt(2) ? "A" : "B",
              answers: {},
            })),
          ).flat(),
        };
    assert.deepEqual(
      run.config,
      config,
      "Run settings changed. Use a new directory.",
    );
    save(privateFile, run);
    for (const [index, trial] of run.trials.entries()) {
      const item = cases[index % cases.length];
      // Alternate collection order independently of the blind labels.
      const candidateFirst = ((index % cases.length) + trial.round) % 2 === 0;
      for (const arm of candidateFirst
        ? ["candidate", "baseline"]
        : ["baseline", "candidate"]) {
        if (Object.hasOwn(trial.answers, arm)) continue;
        console.error(`Round ${trial.round}/${rounds}, ${item.id}, ${arm}`);
        const stdout = pi([
          "--offline",
          "--mode",
          "json",
          "--no-session",
          "--no-extensions",
          "--no-tools",
          "--no-skills",
          "--no-prompt-templates",
          "--no-context-files",
          "--model",
          model,
          "--thinking",
          config.thinking,
          "--append-system-prompt",
          prompts[arm],
          "-p",
          "--",
          item.task,
        ]);
        trial.answers[arm] = readAnswer(stdout, model);
        save(privateFile, run);
      }
    }
    save(reviewFile, blindReview(run));
    console.log(`Ready for blind review: ${reviewFile}`);
  } finally {
    unlinkSync(lock);
  }
}

try {
  const [command, ...args] = process.argv.slice(2);
  if (command === "collect") collect(args);
  else if (command === "score" && args.length === 1) {
    const summary = score(
      load(join(args[0], "run.json")),
      load(join(args[0], "review.json")),
    );
    console.log(JSON.stringify(summary, null, 2));
    process.exitCode = summary.verdict === "improved-on-suite" ? 0 : 1;
  } else throw Error(usage);
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
