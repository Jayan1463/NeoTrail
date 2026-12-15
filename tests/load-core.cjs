const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");
const cache = new Map();
exports.loadCore = function loadCore(filename, mocks = {}) {
  filename = path.resolve(filename);
  if (!path.extname(filename)) filename += ".ts";
  if (cache.has(filename)) return cache.get(filename).exports;
  if (filename.endsWith(".json"))
    return JSON.parse(fs.readFileSync(filename, "utf8"));
  const module = { exports: {} };
  cache.set(filename, module);
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      resolveJsonModule: true,
    },
  }).outputText;
  const localRequire = (id) =>
    id in mocks
      ? mocks[id]
      : id.startsWith(".")
        ? loadCore(path.resolve(path.dirname(filename), id), mocks)
        : require(id);
  new Function("require", "module", "exports", output)(
    localRequire,
    module,
    module.exports,
  );
  return module.exports;
};
