import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import type { SourceCase } from "../../../../domain/rule-set/rule-set-types.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { createEslintPort } from "../../eslint/runner/eslint-port/surface-port.ts";
import { eslintPluginModuleSchema } from "../../eslint/runner/pieces/eslint-plugin-schema.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../eslint/runner/toolchain/reused-rule-sources.ts";
import implicitAnyPlugin from "./implicit-any-let.ts";

const implicitFlagCases = [
  {
    name: "a bare let declaration",
    fileName: "bare-let.ts",
    source: "let pending;\npending = 1;\nexport { pending };\n",
    expectedLines: [1],
  },
  {
    name: "a bare var declaration inside a function",
    fileName: "bare-var.ts",
    source: "export function run(): void {\n  var legacy;\n  legacy = 1;\n}\n",
    expectedLines: [2],
  },
  {
    name: "the first untyped declarator among several",
    fileName: "mixed-declarators.ts",
    source:
      "const ready = 1;\nlet counted: number = 1, loose;\nloose = ready;\nexport { counted, loose };\n",
    expectedLines: [2],
  },
  {
    name: "a tsx file is governed",
    fileName: "bare-let.tsx",
    source: "let element;\nelement = 1;\nexport { element };\n",
    expectedLines: [1],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

const implicitAllowCases = [
  {
    name: "a let with a type annotation",
    fileName: "typed-let.ts",
    source: "let counted: number;\ncounted = 1;\nexport { counted };\n",
    expectedLines: [],
  },
  {
    name: "a let with an initialiser",
    fileName: "initialised-let.ts",
    source: "let counted = 0;\ncounted += 1;\nexport { counted };\n",
    expectedLines: [],
  },
  {
    name: "a let in a for-in loop head",
    fileName: "for-in-head.ts",
    source:
      "export function keys(record: Record<string, number>): number {\n  let total = 0;\n  for (let key in record) {\n    total += record[key] ?? 0;\n  }\n  return total;\n}\n",
    expectedLines: [],
  },
  {
    name: "a var in a second for-in loop head",
    fileName: "for-of-head.ts",
    source:
      "export function sum(numbers: number[]): number {\n  let total = 0;\n  for (var next in numbers) {\n    total += next;\n  }\n  return total;\n}\n",
    expectedLines: [],
  },
  {
    name: "a javascript file is not governed",
    fileName: "bare-let.js",
    source: "let pending;\npending = 1;\nexport { pending };\n",
    expectedLines: [],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

describe("implicit-any-let rule through the ESLint runner's lintSourceCases", () => {
  it.each([...implicitFlagCases, ...implicitAllowCases])(
    "flags exactly the expected lines of the case $name",
    async ({ fileName, ...sourceCase }) => {
      const path = createRepoPath(fileName);
      assert(path.outcome === "ok");
      const peers = defaultEslintToolchainPeers({
        installRoot: `${import.meta.dirname}/../../../../..`,
        installForm: "source",
      });
      const loadedToolchain = await loadEslintToolchain({ peers });
      assert(loadedToolchain.outcome === "ok");
      const pieceRoot = absolutePathSchema.parse(`${import.meta.dirname}/..`);
      const plugin = eslintPluginModuleSchema.parse({ default: implicitAnyPlugin }).default;
      const eslint = createEslintPort({
        toolchain: loadedToolchain.value,
        reusedRuleSources: createReusedRuleSourcesPort(peers),
      });

      const findings = await eslint.lintSourceCases({
        cwd: pieceRoot,
        plugin,
        pluginNamespace: "hone-untyped-value",
        rule: "implicit-any-let",
        options: [],
        cases: [{ ...sourceCase, fileName: path.value }],
      });

      expect(findings).toEqual({
        outcome: "ok",
        value: [{ caseName: sourceCase.name, flaggedLines: sourceCase.expectedLines }],
      });
    },
  );
});
