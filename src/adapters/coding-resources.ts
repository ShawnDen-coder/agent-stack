import { createHash, randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parse as parseToml } from "smol-toml";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import {
  type CodingResourcePlan,
  codingResourcePlanSchema,
  mergeHerdrConfig,
  mergePiSettings,
} from "../core/coding-resources.js";
import {
  importedPackageSchema,
  retirePiPreferences,
  retireReui,
} from "../core/retired-pi-config.js";
import {
  publishCodingResources,
  recoverCodingResources,
} from "./coding-resource-transaction.js";

const herdrDefaults = z.strictObject({
  update: z.strictObject({
    version_check: z.boolean(),
    manifest_check: z.boolean(),
  }),
});

const legacyReceiptSchema = z.strictObject({
  schemaVersion: z.literal(1),
  piDefaults: z.record(z.string(), z.string()).optional(),
  piPackages: z.array(importedPackageSchema).optional(),
  mcpUrl: z.string().optional(),
  skills: z.array(z.string()),
  herdr: z.record(z.string(), z.boolean()),
  backupDirectory: z
    .string()
    .regex(/^resource-stage-[a-f0-9]{32}$/)
    .nullable()
    .optional(),
  extensionHash: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
});
const receiptSchema = legacyReceiptSchema.extend({
  schemaVersion: z.literal(2),
  targets: z.strictObject({
    pi: z.string().refine(isAbsolute),
    herdr: z.string().refine(isAbsolute),
    extension: z.string().refine(isAbsolute),
  }),
});
function previousOwnership(
  bytes: Buffer | null,
  targets: z.infer<typeof receiptSchema>["targets"],
) {
  const value =
    bytes === null
      ? null
      : z
          .union([receiptSchema, legacyReceiptSchema])
          .parse(JSON.parse(bytes.toString("utf8")));
  // Legacy receipts have no destination identity. Read them conservatively as
  // unowned values; a different target can never inherit a previous write grant.
  const previous = value?.schemaVersion === 2 ? value : null;
  return {
    backupDirectory: value?.backupDirectory ?? null,
    skills: previous?.targets.pi === targets.pi ? previous.skills : [],
    piDefaults:
      previous?.targets.pi === targets.pi ? (previous.piDefaults ?? {}) : {},
    piPackages:
      previous?.targets.pi === targets.pi ? (previous.piPackages ?? []) : [],
    mcpUrl:
      previous?.targets.pi === targets.pi ? (previous.mcpUrl ?? null) : null,
    herdr: previous?.targets.herdr === targets.herdr ? previous.herdr : {},
    extensionHash:
      previous?.targets.extension === targets.extension
        ? previous.extensionHash
        : null,
  };
}
const digest = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
async function read(path: string, required = false): Promise<Buffer | null> {
  try {
    const file = await open(
      path,
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    );
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > 1024 * 1024)
        throw new Error("Invalid coding resource file");
      const buffer = Buffer.alloc(stat.size + 1);
      let length = 0;
      while (length < buffer.length) {
        const { bytesRead } = await file.read(
          buffer,
          length,
          buffer.length - length,
          null,
        );
        if (!bytesRead) break;
        length += bytesRead;
      }
      const bytes = buffer.subarray(0, length);
      const after = await file.stat();
      if (
        stat.dev !== after.dev ||
        stat.ino !== after.ino ||
        stat.size !== after.size ||
        length !== stat.size ||
        stat.mtimeMs !== after.mtimeMs
      )
        throw new Error("Coding resource changed during reading");
      return bytes;
    } finally {
      await file.close();
    }
  } catch (error) {
    if (!required && (error as NodeJS.ErrnoException).code === "ENOENT")
      return null;
    throw error;
  }
}
const hash = (bytes: Buffer | null) => (bytes === null ? null : digest(bytes));
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(",")}}`;
  const result = JSON.stringify(value);
  if (result === undefined) throw new Error("Invalid resource setting");
  return result;
}

async function fileMode(path: string, exists: boolean) {
  if (!exists) return null;
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink())
    throw new Error("Invalid coding resource file");
  return info.mode & 0o777;
}
function nativePath(value: string, label: string) {
  if (!isAbsolute(value)) throw new Error(`${label} must be absolute`);
  return resolve(value);
}
// The Pi package is the single resource declaration. Limit it to direct skill
// directories and reject symlink escapes before using any checkout paths.
export async function readCodingSkills(repo: string): Promise<string[]> {
  const root = nativePath(repo, "Repository");
  const stackRoot = await realpath(join(root, "stack"));
  const checkout = await realpath(root);
  const stackRelative = relative(checkout, stackRoot);
  if (
    !stackRelative ||
    stackRelative === ".." ||
    stackRelative.startsWith(`..${sep}`) ||
    isAbsolute(stackRelative)
  )
    throw new Error("Pi package escapes checkout");
  const manifest = await read(join(root, "stack", "package.json"), true);
  if (!manifest) throw new Error("Missing Pi package manifest");
  const paths = z
    .object({ pi: z.object({ skills: z.array(z.string()).min(1) }) })
    .parse(JSON.parse(manifest.toString("utf8"))).pi.skills;
  if (new Set(paths).size !== paths.length)
    throw new Error("Duplicate Pi skills in manifest");
  const result: string[] = [];
  const physical = new Set<string>();
  for (const path of paths) {
    if (!/^\.\/skills\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(path))
      throw new Error(`Invalid Pi skill path: ${path}`);
    const directory = join(root, "stack", path);
    const actual = await realpath(directory);
    const inside = relative(stackRoot, actual);
    if (
      !inside ||
      inside === ".." ||
      inside.startsWith(`..${sep}`) ||
      isAbsolute(inside)
    )
      throw new Error(`Pi skill escapes checkout: ${path}`);
    if (physical.has(actual)) throw new Error("Duplicate Pi skill directories");
    physical.add(actual);
    result.push(directory);
  }
  return result;
}

export type CodingResourceInput = {
  repo: string;
  home: string;
  profile: string;
  target: string;
  piVersion: string;
  herdrVersion: string;
  env: NodeJS.ProcessEnv;
};
export async function planCodingResources(input: CodingResourceInput) {
  const repo = nativePath(input.repo, "Repository"),
    home = nativePath(input.home, "HOME");
  const piOverride = input.env.PI_CODING_AGENT_DIR;
  const piValue = !piOverride
    ? join(home, ".pi", "agent")
    : piOverride === "~"
      ? home
      : piOverride.startsWith("~/")
        ? join(home, piOverride.slice(2))
        : piOverride;
  const pi = nativePath(piValue, "Pi agent directory");
  const herdr = nativePath(
    input.env.HERDR_CONFIG_PATH ??
      join(
        input.env.XDG_CONFIG_HOME ?? join(home, ".config"),
        "herdr",
        "config.toml",
      ),
    "Herdr config path",
  );
  const statePath = join(home, ".agent-stack", "coding-resources.json");
  const stateBytes = await read(statePath);
  const desiredSkills = await readCodingSkills(repo);
  const skillNames = desiredSkills.map((path) => path.split(sep).at(-1) ?? "");
  const sources = [
    "stack/configs/pi/settings.json",
    "stack/configs/herdr/config.toml",
    "stack/configs/pi/extensions/herdr-agent-state.ts",
    "stack/agents/coding.md",
    ...skillNames.map((name) => `stack/skills/${name}/SKILL.md`),
  ];
  const data = await Promise.all(
    sources.map((name) => read(join(repo, name), true)),
  );
  if (data.some((item) => item === null))
    throw new Error("Missing coding resource");
  const targets = [
    join(pi, "settings.json"),
    herdr,
    join(pi, "extensions", "herdr-agent-state.ts"),
    ...sources.slice(3).map((name) => join(repo, name)),
  ];
  const previous = previousOwnership(stateBytes, {
    pi: join(pi, "settings.json"),
    herdr,
    extension: join(pi, "extensions", "herdr-agent-state.ts"),
  });
  const current = await Promise.all(targets.map((target) => read(target)));
  const modes = await Promise.all(
    targets.map((target, index) => fileMode(target, current[index] != null)),
  );
  const receiptMode = await fileMode(statePath, stateBytes !== null);
  const blockers: string[] = [];
  const mcpPath = join(pi, "mcp.json");
  const oldMcp = previous.mcpUrl ? await read(mcpPath) : null;
  const mcpText = oldMcp?.toString("utf8") ?? null;
  const retiredMcp =
    oldMcp && retireReui(mcpText, previous.mcpUrl) !== mcpText
      ? {
          target: mcpPath,
          beforeHash: digest(oldMcp),
          mode: (await lstat(mcpPath)).mode & 0o777,
        }
      : null;
  const writable = [
    ...targets.slice(0, 3),
    ...(retiredMcp ? [mcpPath] : []),
    statePath,
  ];
  if (new Set(writable).size !== writable.length)
    blockers.push("Coding resource targets overlap");
  if (
    writable.some((target) => {
      const path = relative(repo, target);
      return (
        path === "" ||
        (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path))
      );
    })
  )
    blockers.push("Coding resource target is inside the source checkout");
  if (await read(join(home, ".agent-stack", "resources.pending.json")))
    blockers.push("Pending resource operation requires recovery");
  if (input.profile !== "coding")
    blockers.push("Coding resources require the coding profile");
  if (!["darwin-arm64", "darwin-x64"].includes(input.target))
    blockers.push("Coding resources are not verified for this target");
  if (input.piVersion !== "1.5.2" || input.herdrVersion !== "0.9.5")
    blockers.push("Pi/Herdr resource version is not verified");
  let piText = "",
    herdrText = "",
    skills: string[] = [],
    herdrOwned: Record<string, boolean> = {};
  try {
    const defaults = JSON.parse(data[0]?.toString("utf8") ?? "");
    z.object({ skills: z.array(z.string()).length(0) }).parse(defaults);
    const merged = mergePiSettings(
      retirePiPreferences(
        current[0]?.toString("utf8") ?? null,
        previous.piDefaults,
        previous.piPackages,
      ),
      desiredSkills,
      previous.skills,
    );
    piText = merged.text;
    skills = merged.owned;
  } catch (error) {
    blockers.push(error instanceof Error ? error.message : String(error));
  }
  try {
    const defaults = herdrDefaults.parse(
      parseToml(data[1]?.toString("utf8") ?? ""),
    );
    const merged = mergeHerdrConfig(
      current[1]?.toString("utf8") ?? null,
      previous.herdr,
      defaults.update,
    );
    herdrText = merged.text;
    herdrOwned = merged.owned;
  } catch (error) {
    blockers.push(error instanceof Error ? error.message : String(error));
  }
  const extension = data[2];
  if (!extension) throw new Error("Missing extension");
  if (
    digest(extension) !==
    "2c5272d732b475bbf91a027203b1f98d25fe43d2c1402530a442b288aeaca1e4"
  )
    blockers.push(
      "Pi extension does not match the verified Herdr 0.9.5 source",
    );
  if (!data[3]?.toString("utf8").trim()) blockers.push("Coding agent is empty");
  for (const [index, name] of skillNames.entries()) {
    try {
      const source = data[index + 4]?.toString("utf8") ?? "";
      const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(source);
      if (!match?.[1]) throw new Error("Missing skill front matter");
      const frontmatter = z
        .object({
          name: z.literal(name),
          description: z.string().trim().min(1),
        })
        .parse(parseYaml(match[1]));
      if (!frontmatter || !source.slice(match[0].length).trim())
        throw new Error("Empty skill body");
    } catch {
      blockers.push(`Invalid ${name} skill`);
    }
  }
  const currentExtension = current[2];
  const managedExtension =
    currentExtension === null || previous.extensionHash !== null;
  if (currentExtension === null && previous.extensionHash !== null)
    blockers.push("Managed Pi extension was removed locally");
  if (
    currentExtension &&
    !currentExtension.equals(extension) &&
    hash(currentExtension) !== previous.extensionHash
  )
    blockers.push("Pi extension conflicts with local content");
  const desired = [
    Buffer.from(piText),
    Buffer.from(herdrText),
    extension,
    ...data.slice(3),
  ];
  const files = sources.map((source, index) => {
    const sourceBytes = data[index],
      actual = current[index],
      next = desired[index],
      target = targets[index];
    if (!sourceBytes || !next || !target)
      throw new Error("Incomplete resource plan");
    return {
      source,
      target,
      sourceHash: digest(sourceBytes),
      targetHash: hash(actual ?? null),
      targetMode: modes[index] ?? null,
      action:
        actual == null
          ? "create"
          : actual.equals(next)
            ? "unchanged"
            : blockers.length
              ? "conflict"
              : "update",
    };
  });
  return codingResourcePlanSchema.parse({
    kind: "coding-resources-plan",
    repo,
    home,
    backupRoot: join(home, ".agent-stack"),
    profile: input.profile,
    target: input.target,
    piVersion: input.piVersion,
    herdrVersion: input.herdrVersion,
    environment: {
      pi: input.env.PI_CODING_AGENT_DIR ?? null,
      herdr: input.env.HERDR_CONFIG_PATH ?? null,
      xdg: input.env.XDG_CONFIG_HOME ?? null,
    },
    receiptHash: hash(stateBytes),
    receiptMode,
    retiredMcp,
    managedSkills: skills,
    managedHerdr: herdrOwned,
    managedExtension,
    files,
    blockers,
  });
}
export async function inspectCodingResources(input: CodingResourceInput) {
  const plan = await planCodingResources(input);
  const ready =
    plan.receiptHash !== null &&
    !plan.retiredMcp &&
    !plan.blockers.length &&
    plan.files.every((file) => file.action === "unchanged");
  let verification: string | null = null;
  if (ready) {
    const settingsPath = plan.files[0]?.target;
    if (!settingsPath) throw new Error("Missing Pi settings target");
    const bytes = await read(settingsPath, true);
    if (!bytes) throw new Error("Missing Pi settings");
    const settings = z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(bytes.toString("utf8")));
    // Pi 1.5.2 writes this informational field during ordinary startup. It is
    // not a resource-loading input; every other settings field remains bound.
    delete settings.lastChangelogVersion;
    delete settings.extensionChangelogVersions;
    const settingsHash = digest(Buffer.from(canonicalJson(settings)));
    const files = plan.files.map((file, index) =>
      index === 0 ? { ...file, targetHash: settingsHash } : file,
    );
    verification = digest(Buffer.from(canonicalJson({ ...plan, files })));
  }
  return {
    ready,
    verification,
    scope:
      "files only; runtime resource loading and integration are not verified",
    plan,
  };
}

// The caller holds the shared setup operation lease. The plan is an in-memory
// snapshot; every source, target and receipt is re-read before publication.
export async function applyCodingResources(
  planInput: CodingResourcePlan,
  options: {
    signal: AbortSignal;
    recheck: () => Promise<void>;
    env?: NodeJS.ProcessEnv;
  },
) {
  const plan = codingResourcePlanSchema.parse(planInput);
  if (plan.files.length < 5) throw new Error("Invalid coding resource plan");
  const piSettings = plan.files[0]?.target,
    herdr = plan.files[1]?.target,
    extensionPath = plan.files[2]?.target;
  if (!piSettings || !herdr || !extensionPath)
    throw new Error("Invalid coding resource targets");
  const receiptPath = join(plan.home, ".agent-stack", "coding-resources.json");
  const input: CodingResourceInput = {
    repo: plan.repo,
    home: plan.home,
    profile: plan.profile,
    target: plan.target,
    piVersion: plan.piVersion,
    herdrVersion: plan.herdrVersion,
    env: {
      ...(plan.environment.pi === null
        ? {}
        : { PI_CODING_AGENT_DIR: plan.environment.pi }),
      ...(plan.environment.herdr === null
        ? {}
        : { HERDR_CONFIG_PATH: plan.environment.herdr }),
      ...(plan.environment.xdg === null
        ? {}
        : { XDG_CONFIG_HOME: plan.environment.xdg }),
    },
  };
  const mcpPath = join(dirname(piSettings), "mcp.json");
  const allowed = [
    piSettings,
    herdr,
    extensionPath,
    ...(plan.retiredMcp ? [mcpPath] : []),
    receiptPath,
  ];
  if (new Set(allowed).size !== allowed.length)
    throw new Error("Coding resource targets overlap");
  const verifyEnvironment = () => {
    const env = options.env ?? process.env;
    if (
      (env.PI_CODING_AGENT_DIR ?? null) !== plan.environment.pi ||
      (env.HERDR_CONFIG_PATH ?? null) !== plan.environment.herdr ||
      (env.XDG_CONFIG_HOME ?? null) !== plan.environment.xdg
    )
      throw new Error("Coding resource environment changed after planning");
  };
  if (options.signal.aborted) throw new Error("Cancelled");
  verifyEnvironment();
  await options.recheck();
  if (await recoverCodingResources(plan.home, [...allowed, mcpPath]))
    throw new Error(
      "Previous resource operation recovered; replan before retrying",
    );
  const fresh = await planCodingResources(input);
  if (JSON.stringify(fresh) !== JSON.stringify(plan))
    throw new Error("Coding resource plan changed before application");
  if (plan.blockers.length) throw new Error("Coding resource plan is blocked");
  const receiptBytes = await read(receiptPath);
  const receiptTargets = { pi: piSettings, herdr, extension: extensionPath };
  const previous = previousOwnership(receiptBytes, receiptTargets);
  const before = await Promise.all(
    allowed.slice(0, -1).map((path) => read(path)),
  );
  if (
    hash(receiptBytes) !== plan.receiptHash ||
    before
      .slice(0, 3)
      .some((value, i) => hash(value) !== plan.files[i]?.targetHash)
  )
    throw Error("Coding resource target changed after planning");
  const skills = await readCodingSkills(plan.repo);
  const plannedSkills = plan.files.slice(4).map((file) => dirname(file.target));
  if (JSON.stringify(skills) !== JSON.stringify(plannedSkills))
    throw new Error("Pi skill manifest changed after planning");
  const pi = mergePiSettings(
    retirePiPreferences(
      before[0]?.toString("utf8") ?? null,
      previous.piDefaults,
      previous.piPackages,
    ),
    skills,
    previous.skills,
  );
  const defaults = await read(
    join(plan.repo, plan.files[1]?.source ?? ""),
    true,
  );
  if (!defaults) throw new Error("Missing Herdr defaults");
  const desired = herdrDefaults.parse(
    parseToml(defaults.toString("utf8")),
  ).update;
  const config = mergeHerdrConfig(
    before[1]?.toString("utf8") ?? null,
    previous.herdr,
    desired,
  );
  const extension = await read(
    join(plan.repo, plan.files[2]?.source ?? ""),
    true,
  );
  if (!extension) throw new Error("Missing Pi extension");
  if (
    JSON.stringify(pi.owned) !== JSON.stringify(plan.managedSkills) ||
    JSON.stringify(config.owned) !== JSON.stringify(plan.managedHerdr)
  )
    throw new Error("Resource ownership changed after planning");
  const resourceAfter = [
    Buffer.from(pi.text),
    Buffer.from(config.text),
    extension,
  ];
  if (plan.retiredMcp) {
    const bytes = before[3];
    if (!bytes || digest(bytes) !== plan.retiredMcp.beforeHash)
      throw Error("Pi MCP changed after planning");
    const text = retireReui(bytes.toString("utf8"), previous.mcpUrl);
    if (text === null) throw Error("Missing owned MCP setting");
    resourceAfter.push(Buffer.from(text));
  }
  const baseReceipt = {
    schemaVersion: 2,
    targets: receiptTargets,
    skills: pi.owned,
    herdr: config.owned,
    extensionHash: plan.managedExtension ? digest(extension) : null,
    backupDirectory: previous.backupDirectory,
  };
  const changed =
    resourceAfter.some((bytes, index) => !before[index]?.equals(bytes)) ||
    !receiptBytes?.equals(Buffer.from(JSON.stringify(baseReceipt)));
  const backupDirectory = changed
    ? `resource-stage-${randomBytes(16).toString("hex")}`
    : previous.backupDirectory;
  const receipt = Buffer.from(
    JSON.stringify({ ...baseReceipt, backupDirectory }),
  );
  const after = [...resourceAfter, receipt];
  const prior = [...before, receiptBytes];
  const plannedMode = (index: number) =>
    index === allowed.length - 1
      ? plan.receiptMode
      : index === 3
        ? plan.retiredMcp?.mode
        : plan.files[index]?.targetMode;
  const files = allowed.flatMap((target, index) => {
    const old = prior[index] ?? null,
      next = after[index];
    if (!next) throw new Error("Invalid resource output");
    const beforeMode = plannedMode(index) ?? null;
    return old?.equals(next)
      ? []
      : [{ target, before: old, beforeMode, after: next }];
  });
  const recheck = async () => {
    if (options.signal.aborted) throw new Error("Cancelled");
    verifyEnvironment();
    await options.recheck();
    if (
      JSON.stringify(await readCodingSkills(plan.repo)) !==
      JSON.stringify(skills)
    )
      throw new Error("Pi skill manifest changed after planning");
    for (const file of plan.files) {
      const source = await read(join(plan.repo, file.source), true);
      if (!source || digest(source) !== file.sourceHash)
        throw new Error("Coding resource source changed after planning");
    }
    for (const [index, target] of allowed.entries()) {
      if (files.some((file) => file.target === target)) continue;
      const expected = prior[index] ?? null;
      const actual = await read(target);
      const expectedMode = plannedMode(index);
      if (
        hash(actual) !== hash(expected) ||
        (await fileMode(target, actual !== null)) !== expectedMode
      )
        throw Error("Unchanged coding resource target changed after planning");
    }
  };
  await recheck();
  const published = files.length
    ? await publishCodingResources({
        home: plan.home,
        ...(backupDirectory ? { directory: backupDirectory } : {}),
        files,
        signal: options.signal,
        recheck,
      })
    : [];
  const publishedModes = new Map(
    published.map((item) => [item.target, item.mode]),
  );
  await recheck();
  for (const [index, target] of allowed.entries()) {
    const expected = after[index];
    const actual = await read(target);
    const mode = publishedModes.get(target) ?? plannedMode(index) ?? 0o600;
    if (
      !expected ||
      hash(actual) !== digest(expected) ||
      (await fileMode(target, actual !== null)) !== mode
    )
      throw Error("Coding resource target changed before completion");
  }
  return {
    kind: "coding-resources-applied" as const,
    files: files.map((file) => file.target),
    backupDirectory: backupDirectory
      ? join(plan.home, ".agent-stack", backupDirectory)
      : null,
  };
}
