import { assert, describe, expect, it, vi } from "vitest";

import { areRepoPaths } from "../../../../domain/repository/repo-paths.ts";
import { absolutePathSchema } from "../../../content-files/absolute-path.ts";
import { eslintPluginModuleSchema } from "../../eslint/runner/pieces/eslint-plugin-schema.ts";
import { createEslintPort } from "../../eslint/runner/toolchain/eslint-instance.ts";
import {
  defaultEslintToolchainPeers,
  loadEslintToolchain,
} from "../../eslint/runner/toolchain/eslint-toolchain.ts";
import { createReusedRuleSourcesPort } from "../../eslint/runner/toolchain/reused-rule-sources.ts";
import filenameCasePlugin from "./filename-case.ts";

describe("filename-case rule through the ESLint runner's lintSourceCases", () => {
  it.each([
    {
      name: "snake case with an interior underscore",
      options: [],
      fileName: "src/snake_case.ts",
      expectedLines: [1],
    },
    { name: "camel case", options: [], fileName: "src/camelCase.ts", expectedLines: [1] },
    { name: "all capitals", options: [], fileName: "src/UPPER.ts", expectedLines: [1] },
    { name: "a space in the name", options: [], fileName: "src/my file.ts", expectedLines: [1] },
    {
      name: "a non-conventional second extension segment",
      options: [],
      fileName: "src/widget.Test_Spec.ts",
      expectedLines: [1],
    },
    {
      name: "a route group followed by garbage",
      options: [],
      fileName: "src/(group)extra.ts",
      expectedLines: [1],
    },
    {
      name: "kebab case with a test extension",
      options: [],
      fileName: "src/kebab-case.test.ts",
      expectedLines: [],
    },
    {
      name: "pascal case component",
      options: [],
      fileName: "src/Component.tsx",
      expectedLines: [],
    },
    {
      name: "edge underscores are stripped",
      options: [],
      fileName: "src/__init__.ts",
      expectedLines: [],
    },
    {
      name: "a leading dot marker is stripped",
      options: [],
      fileName: "src/.config-file.ts",
      expectedLines: [],
    },
    {
      name: "a leading plus marker is stripped",
      options: [],
      fileName: "src/+page.ts",
      expectedLines: [],
    },
    { name: "a dynamic route segment", options: [], fileName: "src/[id].ts", expectedLines: [] },
    {
      name: "a catch-all route segment with extensions",
      options: [],
      fileName: "src/[...slug].page.ts",
      expectedLines: [],
    },
    {
      name: "only the basename is judged, not its directories",
      options: [],
      fileName: "src/Bad_Directory/ok-name.ts",
      expectedLines: [],
    },
    {
      name: "camel case with a test extension where camel case is chosen",
      options: [{ casings: ["camelCase"] }],
      fileName: "src/useIt.test.ts",
      expectedLines: [],
    },
    {
      name: "kebab case where camel case is chosen",
      options: [{ casings: ["camelCase"] }],
      fileName: "src/use-it.ts",
      expectedLines: [1],
    },
    {
      name: "pascal case where camel case is chosen",
      options: [{ casings: ["camelCase"] }],
      fileName: "src/UseIt.ts",
      expectedLines: [1],
    },
    {
      name: "kebab case where snake case is chosen",
      options: [{ casings: ["snake_case"] }],
      fileName: "src/use-it.ts",
      expectedLines: [1],
    },
    {
      name: "snake case where it is chosen",
      options: [{ casings: ["snake_case"] }],
      fileName: "src/use_it.ts",
      expectedLines: [],
    },
    {
      name: "camel case where snake case is chosen",
      options: [{ casings: ["snake_case"] }],
      fileName: "src/useIt.ts",
      expectedLines: [1],
    },
    {
      name: "pascal case with a test extension where only pascal case is chosen",
      options: [{ casings: ["PascalCase"] }],
      fileName: "src/Button.test.tsx",
      expectedLines: [],
    },
    {
      name: "kebab case where only pascal case is chosen",
      options: [{ casings: ["PascalCase"] }],
      fileName: "src/use-it.ts",
      expectedLines: [1],
    },
    {
      name: "kebab case where only it is chosen",
      options: [{ casings: ["kebab-case"] }],
      fileName: "src/use-it.ts",
      expectedLines: [],
    },
    {
      name: "pascal case where only kebab case is chosen",
      options: [{ casings: ["kebab-case"] }],
      fileName: "src/Button.ts",
      expectedLines: [1],
    },
    {
      name: "a snake case second extension segment where snake case is chosen",
      options: [{ casings: ["snake_case"] }],
      fileName: "src/use_it.unit_test.ts",
      expectedLines: [],
    },
    {
      name: "a dynamic route segment where only pascal case is chosen",
      options: [{ casings: ["PascalCase"] }],
      fileName: "src/[userId].test.ts",
      expectedLines: [],
    },
    {
      name: "a name in the second of two chosen casings",
      options: [{ casings: ["camelCase", "snake_case"] }],
      fileName: "src/use_it.ts",
      expectedLines: [],
    },
  ])("flags exactly the expected lines of $name", async ({ options, fileName, expectedLines }) => {
    const paths = { file: fileName };
    assert(areRepoPaths(paths));
    const peers = defaultEslintToolchainPeers({
      installRoot: `${import.meta.dirname}/../../../../..`,
      installForm: "source",
    });
    const toolchain = await loadEslintToolchain({ peers });
    assert(toolchain.outcome === "ok");
    const eslint = createEslintPort({
      toolchain: toolchain.value,
      reusedRuleSources: createReusedRuleSourcesPort(peers),
    });

    const findings = await eslint.lintSourceCases({
      cwd: absolutePathSchema.parse(`${import.meta.dirname}/..`),
      plugin: eslintPluginModuleSchema.parse({ default: filenameCasePlugin }).default,
      pluginNamespace: "hone-name-off-its-casing",
      rule: "filename-case",
      options,
      cases: [{ name: "named", fileName: paths.file, source: "export {};\n", expectedLines }],
    });

    expect(findings).toEqual({
      outcome: "ok",
      value: [{ caseName: "named", flaggedLines: expectedLines }],
    });
  });
});

describe("filename-case rule's report", () => {
  it("names each casing chosen for the file", () => {
    const report = vi.fn();
    const { rules } = eslintPluginModuleSchema.parse({ default: filenameCasePlugin }).default;
    const rule = rules["filename-case"];
    assert.isDefined(rule);
    const listeners = rule.create({
      filename: "/repo/src/use-it.ts",
      options: [{ casings: ["camelCase", "snake_case"] }],
      report,
    });
    const observeFile = listeners["Program"];
    assert.isDefined(observeFile);

    observeFile([]);

    expect(report).toHaveBeenCalledExactlyOnceWith({
      loc: { line: 1, column: 0 },
      messageId: "filenameCase",
      data: { casings: expect.stringMatching(/camelCase.+snake_case/u) },
    });
  });
});
