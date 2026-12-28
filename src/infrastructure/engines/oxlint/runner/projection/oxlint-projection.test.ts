import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/rule-set-facts.ts";
import { DEFAULT_TEST_FILES, type TestFiles } from "../../../../../domain/settings/test-files.ts";
import { FIRST_EDITION } from "../../../../content-files/edition.ts";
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

const FLOATING_PROMISES_BINDING = {
  ruleSet: TOOL_RULE_SET,
  engine: "oxlint",
  checkOptions: { kind: "piece" },
  address: "unhandled-promise#floating",
  pieceRoot: "/install/floating",
  anchor: { kind: "keyword", keyword: "async" },
  settings: { rule: "typescript/no-floating-promises" },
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
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: {
        directory: directory.value,
        config: config.value,
        file: projectionFile.value,
        files: [answered.value],
        unchecked: [],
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
      generated: [],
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
    const config = createRepoPath("packages/app/.oxlintrc.json");
    assert(config.outcome === "ok");
    const projectionFile = createRepoPath("packages/app/hone.oxlint.json");
    assert(projectionFile.outcome === "ok");
    const directory = createRepoPath("packages/app");
    assert(directory.outcome === "ok");

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: {
        directory: directory.value,
        config: config.value,
        file: projectionFile.value,
        files: [],
        unchecked: [],
      },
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
      generated: [],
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

  it("gives each folder the package holds its own options, outer folders first and before the answers", () => {
    const paths = {
      directory: "packages/app",
      config: "packages/app/.oxlintrc.json",
      file: "packages/app/hone.oxlint.json",
      debt: "packages/app/src/debt.ts",
      ui: "packages/app/src/ui",
      src: "packages/app/src",
      server: "packages/server",
    };
    assert(areRepoPaths(paths));

    const projection = createOxlintProjection({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { ...paths, files: [paths.debt], unchecked: [] },
      tsconfigs: new Map(),
      rules: [
        {
          rule: {
            kind: "native",
            id: "typescript/no-explicit-any",
            options: [],
            folderOptions: [
              { folder: paths.ui, options: ["ui"] },
              { folder: paths.server, options: ["server"] },
              { folder: paths.src, options: ["src"] },
            ],
          },
          binding: { ...EXPLICIT_ANY_BINDING, edition: FIRST_EDITION },
        },
      ],
      answers: [
        {
          ruleSet: TOOL_RULE_SET,
          symptom: "untyped-value",
          check: "explicit-any",
          file: paths.debt,
        },
      ],
      testFiles: DEFAULT_TEST_FILES,
      generated: [],
    });

    expect(projection.config.overrides).toEqual([
      { files: ["**/*.{ts,tsx,mts,cts}"], rules: { "typescript/no-explicit-any": ["error"] } },
      {
        files: ["src/**/*.{ts,tsx,mts,cts}"],
        rules: { "typescript/no-explicit-any": ["error", "src"] },
      },
      {
        files: ["src/ui/**/*.{ts,tsx,mts,cts}"],
        rules: { "typescript/no-explicit-any": ["error", "ui"] },
      },
      { files: ["./src/debt.ts"], rules: { "typescript/no-explicit-any": "off" } },
    ]);
  });

  it("gives a folder the options of each rule that has some for it", () => {
    const paths = { file: "hone.oxlint.json", config: ".oxlintrc.json", ui: "ui" };
    assert(areRepoPaths(paths));
    const binding = { ...EXPLICIT_ANY_BINDING, edition: FIRST_EDITION };
    const native = { kind: "native", options: [] } as const;
    const folderOptions = [{ folder: paths.ui, options: ["any"] }];
    const others = [{ folder: paths.ui, options: ["parameters"] }];

    const projection = createOxlintProjection({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { ...paths, directory: undefined, files: [], unchecked: [] },
      tsconfigs: new Map(),
      rules: [
        { rule: { ...native, id: "typescript/no-explicit-any", folderOptions }, binding },
        { rule: { ...native, id: "eslint/max-params", folderOptions: others }, binding },
      ],
      answers: [],
      testFiles: DEFAULT_TEST_FILES,
      generated: [],
    });

    expect(projection.config.overrides).toEqual([
      {
        files: ["**/*.{ts,tsx,mts,cts}"],
        rules: { "typescript/no-explicit-any": ["error"], "eslint/max-params": ["error"] },
      },
      {
        files: ["ui/**/*.{ts,tsx,mts,cts}"],
        rules: {
          "typescript/no-explicit-any": ["error", "any"],
          "eslint/max-params": ["error", "parameters"],
        },
      },
    ]);
  });

  it("orders scoped overrides by scope and their rules by id, whatever order the rules come in", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");
    const projectionFile = createRepoPath("hone.oxlint.json");
    assert(projectionFile.outcome === "ok");

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: {
        directory: undefined,
        config: config.value,
        file: projectionFile.value,
        files: [],
        unchecked: [],
      },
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
      generated: [],
    });

    expect(projection.file.text).toBe(orderedProjectionText);
  });

  it("writes the unit-tests override after the tests override, so its setting of a rule wins where both reach", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { config: ".oxlintrc.json", projectionFile: "hone.oxlint.json" };
    assert(areRepoPaths(paths));
    const { config, projectionFile } = paths;

    const [tests] = createScopePatterns({
      scope: "tests",
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: undefined,
    });
    const [unitTests] = createScopePatterns({
      scope: "unit-tests",
      testFiles: DEFAULT_TEST_FILES,
      sliceDirectory: undefined,
    });
    assert(tests !== undefined);
    assert(unitTests !== undefined);

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory: undefined, config, file: projectionFile, files: [], unchecked: [] },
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
      generated: [],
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
    const config = createRepoPath("src/__tests__/.oxlintrc.json");
    assert(config.outcome === "ok");
    const projectionFile = createRepoPath("src/__tests__/hone.oxlint.json");
    assert(projectionFile.outcome === "ok");
    const directory = createRepoPath("src/__tests__");
    assert(directory.outcome === "ok");

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: {
        directory: directory.value,
        config: config.value,
        file: projectionFile.value,
        files: [],
        unchecked: [],
      },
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
      generated: [],
    });

    expect(projection.config).toEqual({
      jsPlugins: [],
      overrides: [
        { files: ["**/*.{ts,tsx,mts,cts}"], rules: { "eslint/no-param-reassign": "off" } },
      ],
    });
  });

  it("turns types on in the adopter's own Oxlint when a listed rule reads them", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { config: ".oxlintrc.json", projectionFile: "hone.oxlint.json" };
    assert(areRepoPaths(paths));
    const { config, projectionFile } = paths;

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory: undefined, config, file: projectionFile, files: [], unchecked: [] },
      rules: [
        {
          rule: { kind: "typed", id: "typescript/no-floating-promises", options: [] },
          binding: { ...FLOATING_PROMISES_BINDING, edition: firstEdition.value },
        },
      ],
      answers: [],
      testFiles: DEFAULT_TEST_FILES,
      generated: [],
    });

    expect(projection.config).toEqual({
      options: { typeAware: true },
      jsPlugins: [],
      overrides: [
        {
          files: ["**/*.{ts,tsx,mts,cts}"],
          rules: { "typescript/no-floating-promises": ["error"] },
        },
      ],
    });
  });

  it("keeps strict rules off for uncovered files and preserves their recorded answers", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = {
      config: ".oxlintrc.json",
      projectionFile: "hone.oxlint.json",
      debt: "src/debt.ts",
    };
    assert(areRepoPaths(paths));
    const { config, projectionFile, debt } = paths;

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory: undefined, config, file: projectionFile, files: [debt], unchecked: [] },
      rules: [
        {
          rule: { kind: "typed", id: "typescript/no-unnecessary-condition", options: [] },
          binding: { ...FLOATING_PROMISES_BINDING, edition: firstEdition.value },
        },
        {
          rule: { kind: "native", id: "eslint/max-params", options: [] },
          binding: { ...PARAMETER_COUNT_BINDING, edition: firstEdition.value },
        },
      ],
      answers: [{ ruleSet: TOOL_RULE_SET, symptom: "unhandled-promise", file: debt }],
      testFiles: DEFAULT_TEST_FILES,
      generated: [],
    });

    expect(projection.config).toEqual({
      jsPlugins: [],
      options: { typeAware: true },
      overrides: [
        {
          files: ["**/*.{ts,tsx,mts,cts}"],
          rules: {
            "eslint/max-params": ["error"],
            "typescript/no-unnecessary-condition": ["error"],
          },
        },
        { files: ["./src/**"], rules: { "typescript/no-unnecessary-condition": "off" } },
        { files: ["./src/debt.ts"], rules: { "typescript/no-unnecessary-condition": "off" } },
      ],
    });
  });

  it("turns a rule whose reports Hone filters off in test files alone, where Oxlint can't filter them", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = { config: ".oxlintrc.json", projectionFile: "hone.oxlint.json" };
    assert(areRepoPaths(paths));
    const { config, projectionFile } = paths;

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory: undefined, config, file: projectionFile, files: [], unchecked: [] },
      rules: [
        {
          rule: {
            kind: "typed",
            id: "typescript/no-unsafe-assignment",
            leavesOut: "asymmetric-matchers",
            options: [],
          },
          binding: {
            ruleSet: TOOL_RULE_SET,
            engine: "oxlint",
            checkOptions: { kind: "piece" },
            address: "untyped-value#assigned-any",
            pieceRoot: "/install/assigned-any",
            anchor: { kind: "keyword", keyword: "any" },
            settings: { rule: "typescript/no-unsafe-assignment", leavesOut: "asymmetric-matchers" },
            settingValues: {},
            edition: firstEdition.value,
          },
        },
      ],
      answers: [],
      testFiles: DEFAULT_TEST_FILES,
      generated: [],
    });

    expect(projection.config).toEqual({
      options: { typeAware: true },
      jsPlugins: [],
      overrides: [
        {
          files: ["**/*.{ts,tsx,mts,cts}"],
          rules: { "typescript/no-unsafe-assignment": ["error"] },
        },
        {
          files: ["**/*.test.{ts,tsx,mts,cts}", "**/*.spec.{ts,tsx,mts,cts}"],
          rules: { "typescript/no-unsafe-assignment": "off" },
        },
      ],
    });
  });

  it("gives a folder that names its own tests its own override of a scoped rule", () => {
    const paths = { config: ".oxlintrc.json", file: "hone.oxlint.json", web: "web" };
    assert(areRepoPaths(paths));
    const { config, file } = paths;
    const testFiles: TestFiles = {
      ...DEFAULT_TEST_FILES,
      inFolders: [{ within: paths.web, suffixes: ["check"], folders: [], integrationSuffixes: [] }],
    };
    const [root, web] = createScopePatterns({
      scope: "tests",
      testFiles,
      sliceDirectory: undefined,
    });
    assert(root !== undefined);
    assert(web !== undefined);

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory: undefined, config, file, files: [], unchecked: [] },
      rules: [
        {
          rule: { kind: "native", id: "eslint/max-params", options: [] },
          binding: { ...PARAMETER_COUNT_BINDING, edition: FIRST_EDITION, scope: "tests" },
        },
      ],
      answers: [],
      testFiles,
      generated: [],
    });

    const rules = { "eslint/max-params": ["error"] };
    expect(projection.config.overrides).toEqual([
      { files: ["**/*.{ts,tsx,mts,cts}"], rules: { "eslint/max-params": "off" } },
      { files: root.files, excludeFiles: root.ignores, rules },
      { files: web.files, excludeFiles: web.ignores, rules },
    ]);
  });

  it("gives a folder that names its own tests its own override of a rule tests are left out of", () => {
    const paths = { config: ".oxlintrc.json", file: "hone.oxlint.json", web: "web" };
    assert(areRepoPaths(paths));
    const { config, file } = paths;
    const assigned = { kind: "typed", id: "typescript/no-unsafe-assignment", options: [] } as const;

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory: undefined, config, file, files: [], unchecked: [] },
      rules: [
        {
          rule: { ...assigned, leavesOut: "asymmetric-matchers" },
          binding: { ...FLOATING_PROMISES_BINDING, edition: FIRST_EDITION },
        },
      ],
      answers: [],
      testFiles: {
        suffixes: ["test"],
        folders: [],
        integrationSuffixes: [],
        inFolders: [
          { within: paths.web, suffixes: ["check"], folders: [], integrationSuffixes: [] },
        ],
      },
      generated: [],
    });

    expect(projection.config.overrides).toEqual([
      {
        files: ["**/*.{ts,tsx,mts,cts}"],
        rules: { "typescript/no-unsafe-assignment": ["error"] },
      },
      {
        files: ["**/*.test.{ts,tsx,mts,cts}"],
        excludeFiles: ["web/**"],
        rules: { "typescript/no-unsafe-assignment": "off" },
      },
      {
        files: ["web/**/*.check.{ts,tsx,mts,cts}"],
        rules: { "typescript/no-unsafe-assignment": "off" },
      },
    ]);
  });

  it("turns a typed rule off where Hone doesn't judge it, and leaves an untyped rule as it was", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const paths = {
      config: ".oxlintrc.json",
      file: "hone.oxlint.json",
      judged: "src/a.ts",
      generated: "src/client/api.ts",
      unchecked: "legacy/old.ts",
    };
    assert(areRepoPaths(paths));
    const { config, file, judged, generated, unchecked } = paths;
    const binding = { edition: firstEdition.value, conventions: ["generated"] } as const;

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: {
        directory: undefined,
        config,
        file,
        files: [judged, generated],
        unchecked: [unchecked],
      },
      rules: [
        {
          rule: { kind: "typed", id: "typescript/no-floating-promises", options: [] },
          binding: { ...FLOATING_PROMISES_BINDING, ...binding },
        },
        {
          rule: { kind: "native", id: "typescript/no-explicit-any", options: [] },
          binding: { ...EXPLICIT_ANY_BINDING, ...binding },
        },
      ],
      answers: [],
      testFiles: DEFAULT_TEST_FILES,
      generated: [{ files: ["src/client"], outsideParty: "the API's owner" }],
    });

    expect(projection.config.overrides).toEqual([
      {
        files: ["**/*.{ts,tsx,mts,cts}"],
        rules: {
          "typescript/no-explicit-any": ["error"],
          "typescript/no-floating-promises": ["error"],
        },
      },
      {
        files: ["./legacy/**", "./src/client/**"],
        rules: { "typescript/no-floating-promises": "off" },
      },
    ]);
  });

  it("turns each typed rule off where Hone doesn't judge it, by paths inside the package, after the test files", () => {
    const paths = {
      config: "packages/app/.oxlintrc.json",
      file: "packages/app/hone.oxlint.json",
      judged: "packages/app/src/a.ts",
      generated: "packages/app/client/api.ts",
      unchecked: "packages/app/legacy/old.ts",
      directory: "packages/app",
    };
    assert(areRepoPaths(paths));
    const { config, file, judged, generated, unchecked, directory } = paths;
    const binding = { ...FLOATING_PROMISES_BINDING, edition: FIRST_EDITION };
    const assigned = { kind: "typed", id: "typescript/no-unsafe-assignment", options: [] } as const;

    const projection = createOxlintProjection({
      tsconfigs: new Map(),
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { directory, config, file, files: [judged, generated], unchecked: [unchecked] },
      rules: [
        { rule: { ...assigned, leavesOut: "asymmetric-matchers" }, binding },
        {
          rule: { kind: "typed", id: "typescript/await-thenable", options: [] },
          binding: { ...binding, address: "unhandled-promise#awaited", conventions: ["generated"] },
        },
      ],
      answers: [],
      testFiles: { suffixes: ["test"], folders: [], integrationSuffixes: [] },
      generated: [{ files: ["packages/app/client"], outsideParty: "the API's owner" }],
    });

    expect(projection.config.overrides).toEqual([
      {
        files: ["**/*.{ts,tsx,mts,cts}"],
        rules: {
          "typescript/await-thenable": ["error"],
          "typescript/no-unsafe-assignment": ["error"],
        },
      },
      {
        files: ["**/*.test.{ts,tsx,mts,cts}"],
        rules: { "typescript/no-unsafe-assignment": "off" },
      },
      {
        files: ["./client/**", "./legacy/**"],
        rules: { "typescript/await-thenable": "off" },
      },
      { files: ["./legacy/**"], rules: { "typescript/no-unsafe-assignment": "off" } },
    ]);
  });
});
