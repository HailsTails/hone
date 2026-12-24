import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createScopePatterns } from "../../../protocol/check-scope/scope-patterns.ts";
import { createOxlintProjection } from "./oxlint-projection.ts";

const EXPLICIT_ANY_BINDING = {
  ruleSet: TOOL_RULE_SET,
  engine: "oxlint",
  checkOptions: { kind: "piece" },
  address: "untyped-value#explicit-any",
  pieceRoot: "/install/explicit-any",
  anchor: { kind: "keyword", keyword: "any" },
  settings: { rule: "typescript/no-explicit-any" },
  settingValues: {},
} as const;

const PARAMETER_COUNT_BINDING = {
  ruleSet: TOOL_RULE_SET,
  engine: "oxlint",
  checkOptions: { kind: "piece" },
  address: "positional-parameters#parameter-count",
  pieceRoot: "/install/parameter-count",
  anchor: { kind: "keyword", keyword: "function" },
  settings: { rule: "eslint/max-params" },
  settingValues: {},
} as const;

const PARAMETER_REASSIGNMENT_BINDING = {
  ruleSet: TOOL_RULE_SET,
  engine: "oxlint",
  checkOptions: { kind: "piece" },
  address: "rebinding#parameter-reassignment",
  pieceRoot: "/install/parameter-reassignment",
  anchor: { kind: "keyword", keyword: "function" },
  settings: { rule: "eslint/no-param-reassign" },
  settingValues: {},
} as const;

describe("createOxlintProjection", () => {
  const orderedProjectionText = `{
  "jsPlugins": [],
  "overrides": [
    {
      "files": [
        "**/*.{ts,tsx,mts,cts}"
      ],
      "rules": {
        "eslint/max-params": "off",
        "eslint/no-param-reassign": "off",
        "typescript/no-explicit-any": "off"
      }
    },
    {
      "files": [
        "**/*.test.{ts,tsx}",
        "**/*.spec.{ts,tsx}"
      ],
      "excludeFiles": [
        "**/*.d.ts",
        "**/*.d.mts",
        "**/*.d.cts",
        "**/node_modules/**",
        "**/dist/**",
        "**/build/**",
        "**/coverage/**",
        "**/.git/**",
        "vendor/**"
      ],
      "rules": {
        "eslint/no-param-reassign": [
          "error"
        ],
        "typescript/no-explicit-any": [
          "error"
        ]
      }
    },
    {
      "files": [
        "**/*.test.{ts,tsx}",
        "**/*.spec.{ts,tsx}"
      ],
      "excludeFiles": [
        "**/*.d.ts",
        "**/*.d.mts",
        "**/*.d.cts",
        "**/node_modules/**",
        "**/dist/**",
        "**/build/**",
        "**/coverage/**",
        "**/.git/**",
        "vendor/**",
        "**/*.integration.{ts,tsx}",
        "**/*.integration.test.{ts,tsx}",
        "**/*.integration.spec.{ts,tsx}"
      ],
      "rules": {
        "eslint/max-params": [
          "error"
        ]
      }
    }
  ]
}
`;

  it("limits selected rules to TypeScript and projects answers relative to the package", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const answered = createRepoPath("packages/app/src/debt.ts");
    assert(answered.outcome === "ok");
    const config = createRepoPath("packages/app/.oxlintrc.json");
    assert(config.outcome === "ok");
    const projectionFile = createRepoPath("packages/app/hone.oxlint.json");
    assert(projectionFile.outcome === "ok");
    const rootFile = createRepoPath("root.ts");
    assert(rootFile.outcome === "ok");
    const directory = createRepoPath("packages/app");
    assert(directory.outcome === "ok");

    const projection = createOxlintProjection({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: {
        directory: directory.value,
        config: config.value,
        file: projectionFile.value,
        files: [answered.value],
      },
      rules: [
        {
          rule: { kind: "native", id: "typescript/no-explicit-any", options: [] },
          binding: {
            ruleSet: TOOL_RULE_SET,
            engine: "oxlint",
            checkOptions: { kind: "piece" },
            address: "untyped-value#explicit-any",
            pieceRoot: "/install/explicit-any",
            anchor: { kind: "keyword", keyword: "any" },
            settings: { rule: "typescript/no-explicit-any" },
            settingValues: {},
            edition: firstEdition.value,
          },
        },
      ],
      answers: [
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "untyped-value",
          check: "explicit-any",
          file: answered.value,
        },
        { ruleSet: TOOL_RULE_SET, symptom: "untyped-value", file: rootFile.value },
      ],
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(projection.config).toEqual({
      jsPlugins: [],
      overrides: [
        { files: ["**/*.{ts,tsx,mts,cts}"], rules: { "typescript/no-explicit-any": ["error"] } },
        { files: ["./src/debt.ts"], rules: { "typescript/no-explicit-any": "off" } },
      ],
    });
  });

  it("turns a scoped rule off for every file and on in an override for its scope, relative to the package", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: ["packages/app/.oxlintrc.json", "packages/app/hone.oxlint.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [config, projectionFile] = paths.value;
    const directory = createRepoPath("packages/app");
    assert(directory.outcome === "ok");

    const projection = createOxlintProjection({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory: directory.value, config, file: projectionFile, files: [] },
      rules: [
        {
          rule: { kind: "native", id: "typescript/no-explicit-any", options: [] },
          binding: { ...EXPLICIT_ANY_BINDING, edition: firstEdition.value },
        },
        {
          rule: { kind: "native", id: "eslint/max-params", options: [{ max: 2 }] },
          binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value, scope: "production" },
        },
      ],
      answers: [],
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(projection.config).toEqual({
      jsPlugins: [],
      overrides: [
        {
          files: ["**/*.{ts,tsx,mts,cts}"],
          rules: { "eslint/max-params": "off", "typescript/no-explicit-any": ["error"] },
        },
        {
          files: ["**/*.{ts,tsx,mts,cts}"],
          excludeFiles: [
            "**/*.d.ts",
            "**/*.d.mts",
            "**/*.d.cts",
            "**/node_modules/**",
            "**/dist/**",
            "**/build/**",
            "**/coverage/**",
            "**/.git/**",
            "**/*.test.{ts,tsx,mts,cts}",
            "**/*.spec.{ts,tsx,mts,cts}",
          ],
          rules: { "eslint/max-params": ["error", { max: 2 }] },
        },
      ],
    });
  });

  it("orders scoped overrides by scope and their rules by id, whatever order the rules come in", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: [".oxlintrc.json", "hone.oxlint.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [config, projectionFile] = paths.value;

    const projection = createOxlintProjection({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory: undefined, config, file: projectionFile, files: [] },
      rules: [
        {
          rule: { kind: "native", id: "typescript/no-explicit-any", options: [] },
          binding: { ...EXPLICIT_ANY_BINDING, edition: firstEdition.value, scope: "tests" },
        },
        {
          rule: { kind: "native", id: "eslint/max-params", options: [] },
          binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value, scope: "unit-tests" },
        },
        {
          rule: { kind: "native", id: "eslint/no-param-reassign", options: [] },
          binding: {
            ...PARAMETER_REASSIGNMENT_BINDING,
            edition: firstEdition.value,
            scope: "tests",
          },
        },
      ],
      answers: [],
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(projection.file.text).toBe(orderedProjectionText);
  });

  it("writes the unit-tests override after the tests override, so its setting of a rule wins where both reach", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: [".oxlintrc.json", "hone.oxlint.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [config, projectionFile] = paths.value;

    const tests = createScopePatterns({
      scope: "tests",
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: undefined,
    });
    const unitTests = createScopePatterns({
      scope: "unit-tests",
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: undefined,
    });
    assert(tests.reach === "patterns");
    assert(unitTests.reach === "patterns");

    const projection = createOxlintProjection({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory: undefined, config, file: projectionFile, files: [] },
      rules: [
        {
          rule: { kind: "native", id: "eslint/max-params", options: [{ max: 3 }] },
          binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value, scope: "unit-tests" },
        },
        {
          rule: { kind: "native", id: "eslint/max-params", options: [{ max: 5 }] },
          binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value, scope: "tests" },
        },
      ],
      answers: [],
      testFiles: DEFAULT_TEST_FILES,
    });

    expect(projection.config.overrides).toEqual([
      { files: ["**/*.{ts,tsx,mts,cts}"], rules: { "eslint/max-params": "off" } },
      {
        files: tests.files,
        excludeFiles: tests.ignores,
        rules: { "eslint/max-params": ["error", { max: 5 }] },
      },
      {
        files: unitTests.files,
        excludeFiles: unitTests.ignores,
        rules: { "eslint/max-params": ["error", { max: 3 }] },
      },
    ]);
  });

  it("writes no override for a scope that reaches nothing in a slice inside a test folder", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = everyOk({
      entries: ["src/__tests__/.oxlintrc.json", "src/__tests__/hone.oxlint.json"] as const,
      resolve: createRepoPath,
    });
    assert(paths.outcome === "ok");
    const [config, projectionFile] = paths.value;
    const directory = createRepoPath("src/__tests__");
    assert(directory.outcome === "ok");

    const projection = createOxlintProjection({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory: directory.value, config, file: projectionFile, files: [] },
      rules: [
        {
          rule: { kind: "native", id: "eslint/no-param-reassign", options: [] },
          binding: {
            ...PARAMETER_REASSIGNMENT_BINDING,
            edition: firstEdition.value,
            scope: "production",
          },
        },
      ],
      answers: [],
      testFiles: { suffixes: ["test"], folders: ["__tests__"], integrationSuffixes: [] },
    });

    expect(projection.config).toEqual({
      jsPlugins: [],
      overrides: [
        { files: ["**/*.{ts,tsx,mts,cts}"], rules: { "eslint/no-param-reassign": "off" } },
      ],
    });
  });
});
