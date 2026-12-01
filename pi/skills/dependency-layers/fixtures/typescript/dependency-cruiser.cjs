module.exports = {
  allowedSeverity: "error",
  allowed: [
    { from: { path: "^src/l1/" }, to: { path: "^src/l1/" } },
    { from: { path: "^src/l2/" }, to: { path: "^src/l2/" } },
    { from: { path: "^src/l3/" }, to: { path: "^src/l3/" } },
    { from: { path: "^src/l4/" }, to: { path: "^src/l4/" } },
    { from: { path: "^src/l4/" }, to: { path: "^src/l3/api\\.ts$" } },
    { from: { path: "^src/l2/" }, to: { path: "^src/l1/api\\.ts$" } },
    { from: { path: "^src/l3/" }, to: { path: "^src/l2/api\\.ts$" } },
    {
      from: { path: "^src/l1/" },
      to: { dependencyTypes: ["core", "npm", "npm-optional", "npm-peer"] },
    },
  ],
  forbidden: [
    {
      name: "no-file-cycles",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "no-unresolved-imports",
      severity: "error",
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: "no-folder-cycles",
      severity: "error",
      scope: "folder",
      from: { path: "^src/" },
      to: { circular: true },
    },
  ],
  options: {
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    doNotFollow: { path: "node_modules" },
  },
};
