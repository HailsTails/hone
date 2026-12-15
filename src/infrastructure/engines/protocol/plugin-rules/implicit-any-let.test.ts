import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../domain/repository/repo-path.ts";
import type { SourceCase } from "../../../../domain/rule-set/rule-set-types.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { eslintPluginModuleSchema } from "../../eslint/runner/pieces/eslint-plugin-schema.ts";
import { createEslintPort } from "../../eslint/runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../eslint/runner/toolchain/reused-rule-sources.ts";
import implicitAnyPlugin from "./implicit-any-let.ts";

const PIECE_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/..`);

const loadedPlugin = eslintPluginModuleSchema.parse({ default: implicitAnyPlugin }).default;

const PEERS = defaultEslintToolchainPeers({
  installRoot: `${import.meta.dirname}/../../../../..`,
  installForm: "source",
});

const loadedToolchain = await loadEslintToolchain({ peers: PEERS });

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
      assert(loadedToolchain.outcome === "ok");
      const eslint = createEslintPort({
        toolchain: loadedToolchain.value,
        reusedRuleSources: createReusedRuleSourcesPort(PEERS),
      });

      const findings = await eslint.lintSourceCases({
        cwd: PIECE_ROOT,
        plugin: loadedPlugin,
        pluginNamespace: "hone-cd1",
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

it("applies the rule only to standard TypeScript suffixes when ESLint configures both files", async () => {
  assert(loadedToolchain.outcome === "ok");
  const eslint = loadedToolchain.value.createEslint({
    options: {
      cwd: PIECE_ROOT,
      overrideConfigFile: true,
      overrideConfig: {
        files: ["**/*.mts", "**/*.mtsx"],
        languageOptions: { parser: loadedToolchain.value.typescriptParser },
        plugins: { hone: loadedPlugin },
        rules: { "hone/implicit-any-let": "error" },
      },
    },
  });
  const source = "let pending;\nexport { pending };\n";

  const typescript = await eslint.lintText({ code: source, filePath: "bare.mts" });
  const other = await eslint.lintText({ code: source, filePath: "bare.mtsx" });

  expect(typescript).toMatchObject([{ messages: [{ ruleId: "hone/implicit-any-let", line: 1 }] }]);
  expect(other).toMatchObject([{ messages: [] }]);
});
