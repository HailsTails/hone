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
import elseAfterAnExitPlugin from "./else-after-an-exit.ts";

const flagCases = [
  {
    name: "else after a throwing branch",
    fileName: "else-after-throw.ts",
    source:
      'export function check(ready: boolean): number {\n  if (!ready) {\n    throw new Error("not ready");\n  } else {\n    return 1;\n  }\n}\n',
    expectedLines: [4],
  },
  {
    name: "else after continue in a loop",
    fileName: "else-after-continue.ts",
    source:
      "export function sum(numbers: number[]): number {\n  let total = 0;\n  for (const next in numbers) {\n    if (next < 0) {\n      continue;\n    } else {\n      total += next;\n    }\n  }\n  return total;\n}\n",
    expectedLines: [6],
  },
  {
    name: "else after break in a loop",
    fileName: "else-after-break.ts",
    source:
      "export function sum(numbers: number[]): number {\n  let total = 0;\n  for (const next in numbers) {\n    if (next < 0) break;\n    else total += next;\n  }\n  return total;\n}\n",
    expectedLines: [5],
  },
  {
    name: "every else in an exiting chain",
    fileName: "exiting-chain.ts",
    source:
      'export function grade(score: number): string {\n  if (score > 90) {\n    return "a";\n  } else if (score > 50) {\n    return "b";\n  } else {\n    return "c";\n  }\n}\n',
    expectedLines: [4, 6],
  },
  {
    name: "else after an if whose branches both exit",
    fileName: "nested-exits.ts",
    source:
      "export function pick(left: boolean, right: boolean): number {\n  if (left) {\n    if (right) {\n      return 1;\n    } else {\n      return 2;\n    }\n  } else {\n    return 3;\n  }\n}\n",
    expectedLines: [5, 8],
  },
  {
    name: "else after a switch whose cases all return",
    fileName: "switch-exits.ts",
    source:
      "export function pick(code: number, extra: boolean): number {\n  if (extra) {\n    switch (code) {\n      case 1:\n        return 1;\n      case 2:\n        return 2;\n    }\n  } else {\n    return 3;\n  }\n}\n",
    expectedLines: [9],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

const allowCases = [
  {
    name: "an if without an else",
    fileName: "no-else.ts",
    source:
      'export function check(ready: boolean): number {\n  if (!ready) {\n    throw new Error("not ready");\n  }\n  return 1;\n}\n',
    expectedLines: [],
  },
  {
    name: "a branch that falls through",
    fileName: "falls-through.ts",
    source:
      "export function check(ready: boolean): number {\n  let level = 0;\n  if (ready) {\n    level = 1;\n  } else {\n    level = 2;\n  }\n  return level;\n}\n",
    expectedLines: [],
  },
  {
    name: "a nested if with no else leaves the outer branch open",
    fileName: "open-inner.ts",
    source:
      "export function pick(left: boolean, right: boolean): number {\n  if (left) {\n    if (right) {\n      return 1;\n    }\n  } else {\n    return 3;\n  }\n  return 0;\n}\n",
    expectedLines: [],
  },
  {
    name: "a switch with a non-exiting case",
    fileName: "switch-falls.ts",
    source:
      "export function pick(code: number, extra: boolean): number {\n  let level = 0;\n  if (extra) {\n    switch (code) {\n      case 1:\n        level = 1;\n        break;\n      case 2:\n        return 2;\n    }\n  } else {\n    level = 3;\n  }\n  return level;\n}\n",
    expectedLines: [],
  },
  {
    name: "an empty switch",
    fileName: "empty-switch.ts",
    source:
      "export function pick(code: number, extra: boolean): number {\n  if (extra) {\n    switch (code) {\n    }\n  } else {\n    return 3;\n  }\n  return 0;\n}\n",
    expectedLines: [],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

describe("useless-else rule through the ESLint runner's lintSourceCases", () => {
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
      const plugin = eslintPluginModuleSchema.parse({ default: elseAfterAnExitPlugin }).default;
      const eslint = createEslintPort({
        toolchain: loadedToolchain.value,
        reusedRuleSources: createReusedRuleSourcesPort(peers),
      });

      const findings = await eslint.lintSourceCases({
        cwd: pieceRoot,
        plugin,
        pluginNamespace: "hone-work-inside-a-condition",
        rule: "useless-else",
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
