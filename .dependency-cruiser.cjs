module.exports = {
  forbidden: [
    {
      name: "no-circular-runtime-imports",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    includeOnly: "^src/",
    exclude: "\\.(?:d|spec|test)\\.[cm]?tsx?$",
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: false,
  },
};
