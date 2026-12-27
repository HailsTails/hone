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
import functionComplexityPlugin from "./function-complexity.ts";

const PIECE_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/..`);

const loadedPlugin = eslintPluginModuleSchema.parse({ default: functionComplexityPlugin }).default;

const PEERS = defaultEslintToolchainPeers({
  installRoot: `${import.meta.dirname}/../../../../..`,
  installForm: "source",
});

const loadedToolchain = await loadEslintToolchain({ peers: PEERS });

const complexityFlagCases = [
  {
    name: "six nested loops score twenty-one",
    fileName: "nested-loops.ts",
    source:
      "function crawl(grid: number[][]): void {\n  for (const key in grid) {\n    for (const key in grid) {\n      for (const key in grid) {\n        for (const key in grid) {\n          for (const key in grid) {\n            for (const key in grid) {\n              console.log(b, d, f);\n            }\n          }\n        }\n      }\n    }\n  }\n}\n",
    expectedLines: [1],
  },
  {
    name: "a sixteen-branch else-if chain reports the arrow",
    fileName: "branchy-arrow.ts",
    source:
      "export const route = (a: boolean, b: boolean, c: boolean, d: boolean, e: boolean, f: boolean, g: boolean, h: boolean, i: boolean, j: boolean, k: boolean, l: boolean, m: boolean, n: boolean, o: boolean, p: boolean): number => {\n  if (a) {\n    return 1;\n  } else if (b) {\n    return 2;\n  } else if (c) {\n    return 2;\n  } else if (d) {\n    return 2;\n  } else if (e) {\n    return 2;\n  } else if (f) {\n    return 2;\n  } else if (g) {\n    return 2;\n  } else if (h) {\n    return 2;\n  } else if (i) {\n    return 2;\n  } else if (j) {\n    return 2;\n  } else if (k) {\n    return 2;\n  } else if (l) {\n    return 2;\n  } else if (m) {\n    return 2;\n  } else if (n) {\n    return 2;\n  } else if (o) {\n    return 2;\n  } else if (p) {\n    return 2;\n  }\n  return 0;\n}\n",
    expectedLines: [1],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

const complexityAllowCases = [
  {
    name: "a fifteen-branch else-if chain sits exactly on the limit",
    fileName: "limit-chain.ts",
    source:
      "export function route(a: boolean, b: boolean, c: boolean, d: boolean, e: boolean, f: boolean, g: boolean, h: boolean, i: boolean, j: boolean, k: boolean, l: boolean, m: boolean, n: boolean, o: boolean): number {\n  if (a) {\n    return 1;\n  } else if (b) {\n    return 2;\n  } else if (c) {\n    return 2;\n  } else if (d) {\n    return 2;\n  } else if (e) {\n    return 2;\n  } else if (f) {\n    return 2;\n  } else if (g) {\n    return 2;\n  } else if (h) {\n    return 2;\n  } else if (i) {\n    return 2;\n  } else if (j) {\n    return 2;\n  } else if (k) {\n    return 2;\n  } else if (l) {\n    return 2;\n  } else if (m) {\n    return 2;\n  } else if (n) {\n    return 2;\n  } else if (o) {\n    return 2;\n  }\n  return 0;\n}\n",
    expectedLines: [],
  },
  {
    name: "five nested loops score fifteen",
    fileName: "five-loops.ts",
    source:
      "function crawl(grid: number[][]): void {\n  for (const key in grid) {\n    for (const key in grid) {\n      for (const key in grid) {\n        for (const key in grid) {\n          for (const key in grid) {\n            console.log(b, d, e);\n          }\n        }\n      }\n    }\n  }\n}\n",
    expectedLines: [],
  },
  {
    name: "a switch counts once however many cases it has",
    fileName: "wide-switch.ts",
    source:
      'export function label(code: number): string {\n  switch (code) {\n    case 1: return "a";\n    case 2: return "b";\n    case 3: return "c";\n    case 4: return "d";\n    case 5: return "e";\n    case 6: return "f";\n    case 7: return "g";\n    case 8: return "h";\n    case 9: return "i";\n    case 10: return "j";\n    case 11: return "k";\n    case 12: return "l";\n    case 13: return "m";\n    case 14: return "n";\n    case 15: return "o";\n    case 16: return "p";\n  }\n}\n',
    expectedLines: [],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

const lengthFlagCases = [
  {
    name: "a function declaration with fifty-one body lines",
    fileName: "long-declaration.ts",
    source:
      "export function sprawl(): void {\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n}\n",
    expectedLines: [1],
  },
  {
    name: "an arrow function with fifty-one body lines",
    fileName: "long-arrow.ts",
    source:
      "export const sprawl = (): void => {\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n};\n",
    expectedLines: [1],
  },
  {
    name: "an it callback with fifty-one body lines inside a describe",
    fileName: "case-it.test.ts",
    source:
      'describe("suite", () => {\n  it("sprawls", () => {\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n  });\n});\n',
    expectedLines: [2],
  },
  {
    name: "a test callback with fifty-one body lines",
    fileName: "case-test.test.ts",
    source:
      'test("sprawls", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [1],
  },
  {
    name: "a helper declared in a describe body with fifty-one body lines",
    fileName: "case-helper.test.ts",
    source:
      'describe("suite", () => {\n  const arrange = (): void => {\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n  };\n});\n',
    expectedLines: [2],
  },
  {
    name: "a describe-named member of another object",
    fileName: "case-member.ts",
    source:
      'schema.describe("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [1],
  },
  {
    name: "a function passed to describe's table, not as its callback",
    fileName: "case-table.test.ts",
    source:
      'describe.each([() => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n}])("row", () => {});\n',
    expectedLines: [1],
  },
  {
    name: "a Benchmark suite's add callback",
    fileName: "bench-add.ts",
    source:
      'suite.add("x", function () {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [1],
  },
  {
    name: "a Benchmark suite's on callback",
    fileName: "bench-on.ts",
    source:
      'suite.on("cycle", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [1],
  },
  {
    name: "a Benchmark suite's run callback",
    fileName: "bench-run.ts",
    source:
      "suite.run(() => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n",
    expectedLines: [1],
  },
  {
    name: "a forEach callback on a value named suite",
    fileName: "suite-for-each.ts",
    source:
      "suite.forEach(() => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n",
    expectedLines: [1],
  },
  {
    name: "a member chain under describe that runs no suite",
    fileName: "describe-helpers.ts",
    source:
      "describe.helpers.build(() => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n",
    expectedLines: [1],
  },
  {
    name: "a playwright test.describe.configure argument",
    fileName: "configure.test.ts",
    source:
      "test.describe.configure(() => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n",
    expectedLines: [1],
  },
  {
    name: "an unknown member of playwright test.describe",
    fileName: "extend.test.ts",
    source:
      "test.describe.extendsomething(() => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n",
    expectedLines: [1],
  },
  {
    name: "a mocha context callback",
    fileName: "context.test.ts",
    source:
      'context("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [1],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

const lengthAllowCases = [
  {
    name: "a describe.concurrent callback with fifty-one body lines",
    fileName: "suite-concurrent.test.ts",
    source:
      'describe.concurrent("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a describe.runIf callback with fifty-one body lines",
    fileName: "suite-run-if.test.ts",
    source:
      'describe.runIf(ci)("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a describe.for callback with fifty-one body lines",
    fileName: "suite-for.test.ts",
    source:
      'describe.for([1, 2])("sprawl %i", (value) => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a describe.only.each callback with fifty-one body lines",
    fileName: "suite-only-each.test.ts",
    source:
      'describe.only.each([1, 2])("sprawl %i", (value) => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "an fsuite callback with fifty-one body lines",
    fileName: "suite-f.test.ts",
    source:
      'fsuite("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a playwright test.describe.serial callback with fifty-one body lines",
    fileName: "suite-serial.test.ts",
    source:
      'test.describe.serial("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a playwright test.describe.parallel.only callback with fifty-one body lines",
    fileName: "suite-parallel-only.test.ts",
    source:
      'test.describe.parallel.only("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a describe callback with fifty-one body lines",
    fileName: "suite-describe.test.ts",
    source:
      'describe("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a describe.each callback with fifty-one body lines",
    fileName: "suite-each.test.ts",
    source:
      'describe.each([1, 2])("sprawl %i", (value) => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a jest describe.each template callback with fifty-one body lines",
    fileName: "suite-template.test.ts",
    source:
      'describe.each`\n  value\n  one\n`("sprawl $value", ({ value }) => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a describe.skip callback with fifty-one body lines",
    fileName: "suite-skip.test.ts",
    source:
      'describe.skip("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a describe.skipIf callback with fifty-one body lines",
    fileName: "suite-skip-if.test.ts",
    source:
      'describe.skipIf(ci)("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a suite function expression with fifty-one body lines",
    fileName: "suite-suite.test.ts",
    source:
      'suite("sprawl", function () {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a node:test describe callback after its options with fifty-one body lines",
    fileName: "suite-options.test.ts",
    source:
      'describe("sprawl", { concurrency: 1 }, () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a playwright test.describe callback with fifty-one body lines",
    fileName: "suite-playwright.test.ts",
    source:
      'test.describe("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "an xdescribe callback with fifty-one body lines",
    fileName: "suite-x.test.ts",
    source:
      'xdescribe("sprawl", () => {\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a describe nested in a describe, each with fifty-one body lines",
    fileName: "suite-nested.test.ts",
    source:
      'describe("outer", () => {\n  describe("inner", () => {\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n      step();\n  });\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n    step();\n});\n',
    expectedLines: [],
  },
  {
    name: "a function with exactly fifty body lines",
    fileName: "limit-length.ts",
    source:
      "export function sprawl(): void {\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n}\n",
    expectedLines: [],
  },
  {
    name: "a getter is exempt from the length limit",
    fileName: "long-getter.ts",
    source:
      "export const holder = {\n  get sprawl(): void {\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  step();\n  },\n};\n",
    expectedLines: [],
  },
  {
    name: "blank lines and braces do not count towards the length",
    fileName: "spaced-body.ts",
    source: "export function spaced(): void {\n  if (ready()) {\n\n    step();\n\n  }\n}\n",
    expectedLines: [],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

describe("cognitive-complexity rule through the ESLint runner's lintSourceCases", () => {
  it.each([...complexityFlagCases, ...complexityAllowCases])(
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
        pluginNamespace: "hone-tangled-function",
        rule: "cognitive-complexity",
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

describe("function-length rule through the ESLint runner's lintSourceCases", () => {
  it.each([...lengthFlagCases, ...lengthAllowCases])(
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
        pluginNamespace: "hone-tangled-function",
        rule: "function-length",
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
