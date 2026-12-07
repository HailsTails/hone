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
import cd7Plugin from "./filename-case.ts";

const PIECE_ROOT = absolutePathSchema.parse(`${import.meta.dirname}/..`);

const loadedPlugin = eslintPluginModuleSchema.parse({ default: cd7Plugin }).default;

const PEERS = defaultEslintToolchainPeers({
  installRoot: `${import.meta.dirname}/../../../../..`,
  installForm: "source",
});

const loadedToolchain = await loadEslintToolchain({ peers: PEERS });

const flagCases = [
  {
    name: "snake case with an interior underscore",
    fileName: "src/snake_case.ts",
    source: "export {};\n",
    expectedLines: [1],
  },
  {
    name: "camel case",
    fileName: "src/camelCase.ts",
    source: "export {};\n",
    expectedLines: [1],
  },
  {
    name: "all capitals",
    fileName: "src/UPPER.ts",
    source: "export {};\n",
    expectedLines: [1],
  },
  {
    name: "a space in the name",
    fileName: "src/my file.ts",
    source: "export {};\n",
    expectedLines: [1],
  },
  {
    name: "a non-conventional second extension segment",
    fileName: "src/widget.Test_Spec.ts",
    source: "export {};\n",
    expectedLines: [1],
  },
  {
    name: "a route group followed by garbage",
    fileName: "src/(group)extra.ts",
    source: "export {};\n",
    expectedLines: [1],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

const allowCases = [
  {
    name: "kebab case with a test extension",
    fileName: "src/kebab-case.test.ts",
    source: "export {};\n",
    expectedLines: [],
  },
  {
    name: "pascal case component",
    fileName: "src/Component.tsx",
    source: "export {};\n",
    expectedLines: [],
  },
  {
    name: "edge underscores are stripped",
    fileName: "src/__init__.ts",
    source: "export {};\n",
    expectedLines: [],
  },
  {
    name: "a leading dot marker is stripped",
    fileName: "src/.config-file.ts",
    source: "export {};\n",
    expectedLines: [],
  },
  {
    name: "a leading plus marker is stripped",
    fileName: "src/+page.ts",
    source: "export {};\n",
    expectedLines: [],
  },
  {
    name: "a dynamic route segment",
    fileName: "src/[id].ts",
    source: "export {};\n",
    expectedLines: [],
  },
  {
    name: "a catch-all route segment with extensions",
    fileName: "src/[...slug].page.ts",
    source: "export {};\n",
    expectedLines: [],
  },
  {
    name: "only the basename is judged, not its directories",
    fileName: "src/Bad_Directory/ok-name.ts",
    source: "export {};\n",
    expectedLines: [],
  },
] as const satisfies readonly (Omit<SourceCase, "fileName"> & { readonly fileName: string })[];

describe("filename-case rule through the ESLint runner's lintSourceCases", () => {
  it.each([...flagCases, ...allowCases])(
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
        pluginNamespace: "hone-cd7",
        rule: "filename-case",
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
