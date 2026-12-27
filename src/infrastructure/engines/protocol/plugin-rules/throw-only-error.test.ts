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
import throwOnlyErrorPlugin from "./throw-only-error.ts";

const flagCases = [
  {
    name: "a logical expression with a literal operand",
    fileName: "logical-literal.ts",
    source:
      'export function fail(cause: Error | undefined): never {\n  throw cause || "unknown";\n}\n',
    expectedLines: [2],
  },
  {
    name: "a conditional with a literal branch",
    fileName: "conditional-literal.ts",
    source:
      'export function fail(urgent: boolean): never {\n  throw urgent ? new Error("urgent") : "routine";\n}\n',
    expectedLines: [2],
  },
  {
    name: "an assignment of a literal",
    fileName: "assigned-literal.ts",
    source:
      'let latest: unknown;\nexport function fail(): never {\n  throw (latest = "stale");\n}\n',
    expectedLines: [3],
  },
  {
    name: "the last operand of a sequence",
    fileName: "sequence-literal.ts",
    source: 'export function fail(): never {\n  throw (console.log("failing"), 42);\n}\n',
    expectedLines: [2],
  },
  {
    name: "a binary expression",
    fileName: "binary-expression.ts",
    source: "export function fail(code: number): never {\n  throw code + 1;\n}\n",
    expectedLines: [2],
  },
  {
    name: "a tagged template",
    fileName: "tagged-template.ts",
    source:
      "declare const tag: (parts: TemplateStringsArray) => string;\nexport function fail(): never {\n  throw tag`broken`;\n}\n",
    expectedLines: [3],
  },
  {
    name: "the undefined identifier",
    fileName: "thrown-undefined.ts",
    source: "export function fail(): never {\n  throw undefined;\n}\n",
    expectedLines: [2],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

const allowCases = [
  {
    name: "a constructed error",
    fileName: "constructed-error.ts",
    source: 'export function fail(): never {\n  throw new TypeError("bad");\n}\n',
    expectedLines: [],
  },
  {
    name: "a caught identifier rethrown",
    fileName: "rethrown.ts",
    source:
      "export function guard(run: () => void): void {\n  try {\n    run();\n  } catch (caught) {\n    throw caught;\n  }\n}\n",
    expectedLines: [],
  },
  {
    name: "a call that produces an error",
    fileName: "error-factory.ts",
    source:
      "declare const buildError: () => Error;\nexport function fail(): never {\n  throw buildError();\n}\n",
    expectedLines: [],
  },
  {
    name: "a logical expression of two possible errors",
    fileName: "logical-identifiers.ts",
    source:
      "export function fail(first: Error, second: Error): never {\n  throw first ?? second;\n}\n",
    expectedLines: [],
  },
  {
    name: "a conditional between two constructed errors",
    fileName: "conditional-errors.ts",
    source:
      'export function fail(urgent: boolean): never {\n  throw urgent ? new Error("urgent") : new RangeError("routine");\n}\n',
    expectedLines: [],
  },
  {
    name: "an assignment of a possible error",
    fileName: "assigned-error.ts",
    source:
      "let latest: Error | undefined;\nexport function fail(next: Error): never {\n  throw (latest = next);\n}\n",
    expectedLines: [],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

describe("throw-only-error rule through the ESLint runner's lintSourceCases", () => {
  it.each([...flagCases, ...allowCases])(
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
      const plugin = eslintPluginModuleSchema.parse({ default: throwOnlyErrorPlugin }).default;
      const eslint = createEslintPort({
        toolchain: loadedToolchain.value,
        reusedRuleSources: createReusedRuleSourcesPort(peers),
      });

      const findings = await eslint.lintSourceCases({
        cwd: pieceRoot,
        plugin,
        pluginNamespace: "hone-thrown-non-error",
        rule: "throw-only-error",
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
