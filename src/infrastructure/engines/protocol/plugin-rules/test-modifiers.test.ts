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
import testModifiersPlugin from "./test-modifiers.ts";

const PIECE_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/..`);

const loadedPlugin = eslintPluginModuleSchema.parse({ default: testModifiersPlugin }).default;

const PEERS = defaultEslintToolchainPeers({
  installRoot: `${import.meta.dirname}/../../../../..`,
  installForm: "source",
});

const loadedToolchain = await loadEslintToolchain({ peers: PEERS });

const focusedFlagCases = [
  {
    name: "a chained modifier before only",
    fileName: "concurrent-only.ts",
    source: 'import { test } from "vitest";\ntest.concurrent.only("runs alone", () => {});\n',
    expectedLines: [2],
  },
  {
    name: "a bracketed only member",
    fileName: "bracketed-only.ts",
    source: 'import { it } from "vitest";\nit["only"]("runs alone", () => {});\n',
    expectedLines: [2],
  },
  {
    name: "an f-prefixed bare call",
    fileName: "bare-fit.ts",
    source:
      'declare const fit: (name: string, run: () => void) => void;\nfit("runs alone", () => {});\n',
    expectedLines: [2],
  },
  {
    name: "a suite root",
    fileName: "suite-only.ts",
    source: 'import { suite } from "vitest";\nsuite.only("runs alone", () => {});\n',
    expectedLines: [2],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

const focusedAllowCases = [
  {
    name: "only on an unrelated object",
    fileName: "unrelated-only.ts",
    source: "declare const queue: { only: () => void };\nqueue.only();\n",
    expectedLines: [],
  },
  {
    name: "a skip modifier is not a focus",
    fileName: "skip-modifier.ts",
    source: 'import { it } from "vitest";\nit.skip("is parked", () => {});\n',
    expectedLines: [],
  },
  {
    name: "each called before the test body",
    fileName: "each-call.ts",
    source: 'import { test } from "vitest";\ntest.each([1, 2])("runs %i", () => {});\n',
    expectedLines: [],
  },
  {
    name: "an identifier that only resembles a focus",
    fileName: "onlyfn.ts",
    source: "declare const onlyFn: () => void;\nonlyFn();\n",
    expectedLines: [],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

const skippedFlagCases = [
  {
    name: "a chained modifier before skip",
    fileName: "concurrent-skip.ts",
    source: 'import { test } from "vitest";\ntest.concurrent.skip("is parked", () => {});\n',
    expectedLines: [2],
  },
  {
    name: "a bracketed skip member",
    fileName: "bracketed-skip.ts",
    source: 'import { it } from "vitest";\nit["skip"]("is parked", () => {});\n',
    expectedLines: [2],
  },
  {
    name: "an x-prefixed bare call",
    fileName: "bare-xit.ts",
    source:
      'declare const xit: (name: string, run: () => void) => void;\nxit("is parked", () => {});\n',
    expectedLines: [2],
  },
  {
    name: "a fixme modifier",
    fileName: "fixme-modifier.ts",
    source: 'import { test } from "vitest";\ntest.fixme("is broken", () => {});\n',
    expectedLines: [2],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

const skippedAllowCases = [
  {
    name: "skip on an unrelated object",
    fileName: "unrelated-skip.ts",
    source: "declare const cursor: { skip: (count: number) => void };\ncursor.skip(3);\n",
    expectedLines: [],
  },
  {
    name: "an only modifier is not a skip",
    fileName: "only-modifier.ts",
    source: 'import { it } from "vitest";\nit.only("runs alone", () => {});\n',
    expectedLines: [],
  },
  {
    name: "an f-prefixed call is not a skip",
    fileName: "bare-fit-skipped.ts",
    source:
      'declare const fit: (name: string, run: () => void) => void;\nfit("runs alone", () => {});\n',
    expectedLines: [],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

describe("focused-tests rule through the ESLint runner's lintSourceCases", () => {
  it.each([...focusedFlagCases, ...focusedAllowCases])(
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
        pluginNamespace: "hone-test-switched-off",
        rule: "focused-tests",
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

describe("skipped-tests rule through the ESLint runner's lintSourceCases", () => {
  it.each([...skippedFlagCases, ...skippedAllowCases])(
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
        pluginNamespace: "hone-test-switched-off",
        rule: "skipped-tests",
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

describe("the skipped-tests conditional and todo option", () => {
  it.each([
    { edition: "1", options: [], expectedLines: [6, 7, 8] },
    { edition: "2", options: ["conditional-and-todo"], expectedLines: [1, 2, 3, 6, 7, 8] },
  ])("reports the expected skip forms in edition $edition", async ({ options, expectedLines }) => {
    const path = createRepoPath("conditional.test.ts");
    assert(path.outcome === "ok");
    const sourceCase: SourceCase = {
      name: "conditionally skipped and deferred tests",
      fileName: path.value,
      source:
        'it.todo("later");\nit.skipIf(isWindows)("elsewhere", () => {});\nsuite.runIf(hasDatabase)("live", () => {});\nit.each([1])("x", () => {});\nit.concurrent("parallel", () => {});\nit.skip("disabled", () => {});\nit.fixme("broken", () => {});\nxit("disabled", () => {});',
      expectedLines,
    };
    assert(loadedToolchain.outcome === "ok");
    const eslint = createEslintPort({
      toolchain: loadedToolchain.value,
      reusedRuleSources: createReusedRuleSourcesPort(PEERS),
    });

    const findings = await eslint.lintSourceCases({
      cwd: PIECE_ROOT,
      plugin: loadedPlugin,
      pluginNamespace: "hone-test-switched-off",
      rule: "skipped-tests",
      options,
      cases: [sourceCase],
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: [
        { caseName: "conditionally skipped and deferred tests", flaggedLines: expectedLines },
      ],
    });
  });
});
