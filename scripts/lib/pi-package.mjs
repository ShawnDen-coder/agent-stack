// Validate only explicit Pi entries against actual files in an npm archive.
// Paths under node_modules must belong to an explicitly bundled dependency.
export function validatePiPackageEntries(manifest, archiveFiles) {
  const bundled =
    manifest.bundleDependencies ?? manifest.bundledDependencies ?? [];
  if (
    !Array.isArray(bundled) ||
    bundled.some((name) => typeof name !== "string") ||
    new Set(bundled).size !== bundled.length
  )
    throw Error("Invalid bundled dependencies");
  const files = new Set(
    archiveFiles.map((name) =>
      name
        .replace(/^\.\//, "")
        .replace(/^package\//, "")
        .replace(/\/$/, ""),
    ),
  );
  const exists = (path) =>
    [...files].some((file) => file === path || file.startsWith(`${path}/`));
  for (const dependency of bundled) {
    if (
      !manifest.dependencies?.[dependency] ||
      !exists(`node_modules/${dependency}`)
    )
      throw Error(`Missing declared bundled dependency: ${dependency}`);
  }
  const fields = ["extensions", "skills", "prompts"];
  for (const field of fields) {
    const entries = manifest.pi?.[field] ?? [];
    if (
      !Array.isArray(entries) ||
      entries.some((path) => typeof path !== "string") ||
      new Set(entries).size !== entries.length
    )
      throw Error(`Invalid Pi ${field}`);
    for (const entry of entries) {
      if (
        !entry.startsWith("./") ||
        entry.includes("\\") ||
        entry
          .slice(2)
          .split("/")
          .some((part) => !part || part === "." || part === "..")
      )
        throw Error(`Invalid Pi resource path: ${entry}`);
      const path = entry.slice(2);
      const local = path.startsWith(`pi/${field}/`);
      const bundledPath = bundled.some((dependency) =>
        path.startsWith(`node_modules/${dependency}/`),
      );
      if ((!local && !bundledPath) || !exists(path))
        throw Error(`Missing or unbundled Pi ${field} entry: ${entry}`);
    }
  }
}
