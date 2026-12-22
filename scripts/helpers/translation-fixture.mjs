import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

// The smoke harnesses invoke component functions outside a React renderer.
// Use the real formatter and catalog, with the default language and no React hook.
const read = (name) => readFileSync(new URL("../../src/shared/i18n/" + name, import.meta.url), "utf8");
const exports = {};
const messages = JSON.parse(read("es.json"));
const { outputText } = ts.transpileModule(read("translate.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
runInNewContext(outputText, { exports, require(id) {
  if (id !== "./es.json") throw new Error("Unexpected copy dependency " + id);
  return { default: messages };
} });
export const { englishCopy, spanishCopy } = exports;
export const translationHooks = { useTranslate: () => englishCopy };
