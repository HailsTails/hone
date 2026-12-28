import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../../../domain/repository/repo-paths.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createRuleSetName } from "../../../../../domain/rule-set/create-rule-set-name.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import {
  createChecksModuleText,
  createChecksProjectionText,
  mapChecksProjectionOutputsToTypedFiles,
  type ProjectedCheck,
} from "./checks-projection.ts";

const ROOT_SLICE = {
  typedFiles: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"],
  testFiles: DEFAULT_TEST_FILES,
  sliceDirectory: undefined,
};

const PACKAGE_IMPORT = "@hailstails/hone/eslint-plugin";

const NAMESPACE_PLUGIN_IMPORT = "@hailstails/hone/namespace-plugin";

const CHECKS_IMPORT = "../hone.eslint.checks.mjs";

const SKIPPED_TESTS: ProjectedCheck = {
  ruleSet: "hone",
  reported: [],
  symptom: "test-switched-off",
  check: "skipped-tests",
  ruleId: "hone/test-switched-off#skipped-tests",
  options: [],
};

const FOCUSED_TESTS: ProjectedCheck = {
  ruleSet: "hone",
  reported: [],
  symptom: "test-switched-off",
  check: "focused-tests",
  ruleId: "hone/test-switched-off#focused-tests",
  options: [],
};

const PARAMETER_COUNT: ProjectedCheck = {
  ruleSet: "hone",
  reported: [],
  symptom: "positional-parameters",
  check: "parameter-count",
  ruleId: "hone/positional-parameters#parameter-count",
  options: [{ max: 2, countVoidThis: true }],
};

const NON_NULL_ASSERTIONS: ProjectedCheck = {
  ruleSet: "hone",
  reported: [],
  symptom: "claimed-type",
  check: "non-null-assertions",
  ruleId: "hone/claimed-type#non-null-assertions",
  options: [],
};

describe("mapChecksProjectionOutputsToTypedFiles", () => {
  it("gives both declarations as the typed files of the mjs kind", () => {
    const configuration = createRepoPath("hone.eslint.mjs");
    assert(configuration.outcome === "ok");
    const declaration = createRepoPath("hone.eslint.d.mts");
    assert(declaration.outcome === "ok");
    const checks = createRepoPath("hone.eslint.checks.mjs");
    assert(checks.outcome === "ok");
    const checksDeclaration = createRepoPath("hone.eslint.checks.d.mts");
    assert(checksDeclaration.outcome === "ok");

    const typedFiles = mapChecksProjectionOutputsToTypedFiles({
      outputs: {
        kind: "mjs",
        configuration: configuration.value,
        declaration: declaration.value,
        checks: checks.value,
        checksDeclaration: checksDeclaration.value,
        checksImport: "hone.eslint.checks.mjs",
      },
    });

    expect(typedFiles).toEqual({
      configuration: "hone.eslint.d.mts",
      checks: "hone.eslint.checks.d.mts",
    });
  });

  it("gives the configuration and the checks file as the typed files of the ts kind", () => {
    const configuration = createRepoPath("hone.eslint.ts");
    assert(configuration.outcome === "ok");
    const checks = createRepoPath("hone.eslint.checks.ts");
    assert(checks.outcome === "ok");

    const typedFiles = mapChecksProjectionOutputsToTypedFiles({
      outputs: {
        kind: "ts",
        configuration: configuration.value,
        checks: checks.value,
        checksImport: "hone.eslint.checks.js",
      },
    });

    expect(typedFiles).toEqual({
      configuration: "hone.eslint.ts",
      checks: "hone.eslint.checks.ts",
    });
  });
});

describe("createChecksModuleText", () => {
  it("imports a team's plugin and turns on every check's rule", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");

    const text = createChecksModuleText({
      kind: "mjs",
      typedFiles: ["team.eslint.d.mts", "team.checks.d.mts"],
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      plugins: [
        {
          namespace: "team",
          specifiers: ["./tools/plugin.ts"],
          rules: [{ rule: "no-skips", source: 0 }],
        },
      ],
      checks: [
        SKIPPED_TESTS,
        { ...SKIPPED_TESTS, ruleSet: { name: team.value }, ruleId: "team/no-skips" },
      ],
    });

    expect(text).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nimport plugin0 from "./tools/plugin.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["team.eslint.d.mts", "team.checks.d.mts"], plugins: { hone, "team": plugin0 }, rules: { "hone/test-switched-off#skipped-tests": "error", "team/no-skips": "error" } }];\n',
    );
  });

  it("gives a team namespace drawn from two modules one plugin holding the rules of both", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");

    const text = createChecksModuleText({
      kind: "mjs",
      typedFiles: ["team.eslint.d.mts", "team.checks.d.mts"],
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      plugins: [
        {
          namespace: "team",
          specifiers: ["./tools/skips.ts", "./tools/loops.ts"],
          rules: [
            { rule: "no-for-of", source: 1 },
            { rule: "no-skips", source: 0 },
          ],
        },
      ],
      checks: [{ ...SKIPPED_TESTS, ruleSet: { name: team.value }, ruleId: "team/no-skips" }],
    });

    expect(text).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nimport plugin0_create from "@hailstails/hone/namespace-plugin";\nimport plugin0_0 from "./tools/skips.ts";\nimport plugin0_1 from "./tools/loops.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["team.eslint.d.mts", "team.checks.d.mts"], plugins: { hone, "team": plugin0_create({ namespace: \"team\", plugins: [plugin0_0, plugin0_1], selected: {\"no-for-of\":1,\"no-skips\":0} }) }, rules: { "team/no-skips": "error" } }];\n',
    );
  });

  it("composes Hone's namespace with a built-in check's rule from the plugin's rules at the edition its source changes", () => {
    const third = createEdition("3");
    assert(third.outcome === "ok");

    const text = createChecksModuleText({
      kind: "mjs",
      typedFiles: ["team.eslint.d.mts", "team.checks.d.mts"],
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [
        SKIPPED_TESTS,
        {
          ruleSet: "hone",
          reported: [],
          symptom: "name-off-its-casing",
          check: "naming-convention",
          ruleId: "hone/name-off-its-casing#naming-convention",
          options: [],
          reuses: "typescript-eslint-extended",
          sourceEdition: third.value,
        },
      ],
    });

    expect(text).toBe(
      'import hone, { editions as hone_editions } from "@hailstails/hone/eslint-plugin";\nimport hone_create from "@hailstails/hone/namespace-plugin";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["team.eslint.d.mts", "team.checks.d.mts"], plugins: { "hone": hone_create({ namespace: "hone", rules: { ...hone.rules, "name-off-its-casing#naming-convention": hone_editions["3"].rules["name-off-its-casing#naming-convention"] } }) }, rules: { "hone/name-off-its-casing#naming-convention": "error", "hone/test-switched-off#skipped-tests": "error" } }];\n',
    );
  });

  it("imports Hone's plugin as itself when no built-in check takes its rule from another edition", () => {
    const text = createChecksModuleText({
      kind: "mjs",
      typedFiles: ["team.eslint.d.mts", "team.checks.d.mts"],
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [
        SKIPPED_TESTS,
        {
          ruleSet: "hone",
          reported: [],
          symptom: "name-off-its-casing",
          check: "naming-convention",
          ruleId: "hone/name-off-its-casing#naming-convention",
          options: [],
          reuses: "typescript-eslint",
        },
      ],
    });

    expect(text).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["team.eslint.d.mts", "team.checks.d.mts"], plugins: { hone }, rules: { "hone/name-off-its-casing#naming-convention": "error", "hone/test-switched-off#skipped-tests": "error" } }];\n',
    );
  });

  it("enables every check's rule in code-unit order, with its options", () => {
    const text = createChecksModuleText({
      kind: "mjs",
      typedFiles: ["team.eslint.d.mts", "team.checks.d.mts"],
      pluginImport: "./api/eslint-plugin.ts",
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [
        SKIPPED_TESTS,
        PARAMETER_COUNT,
        FOCUSED_TESTS,
        { ...SKIPPED_TESTS, ruleId: "hone/Zeta#skipped-tests" },
      ],
    });

    expect(text).toBe(
      'import hone from "./api/eslint-plugin.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["team.eslint.d.mts", "team.checks.d.mts"], plugins: { hone }, rules: { "hone/Zeta#skipped-tests": "error", "hone/positional-parameters#parameter-count": ["error",{"max":2,"countVoidThis":true}], "hone/test-switched-off#focused-tests": "error", "hone/test-switched-off#skipped-tests": "error" } }];\n',
    );
  });

  it("writes the ts kind as a typed list that leaves both typed files out", () => {
    const text = createChecksModuleText({
      kind: "ts",
      typedFiles: ["team.eslint.ts", "team.checks.ts"],
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      plugins: [
        {
          namespace: "team",
          specifiers: ["./tools/plugin.ts"],
          rules: [{ rule: "no-skips", source: 0 }],
        },
      ],
      checks: [SKIPPED_TESTS],
    });

    expect(text).toBe(
      `import hone from "@hailstails/hone/eslint-plugin";
import plugin0 from "./tools/plugin.ts";
const checks: {
  name: string;
  files: string[];
  ignores?: string[];
  plugins?: Record<string, object>;
  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;
}[] = [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["team.eslint.ts", "team.checks.ts"], plugins: { hone, "team": plugin0 }, rules: { "hone/test-switched-off#skipped-tests": "error" } }];
export default checks;
`,
    );
  });

  it("writes a scoped check's rule off, leaving it to its scope's block", () => {
    const text = createChecksModuleText({
      kind: "mjs",
      typedFiles: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"],
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      plugins: [],
      checks: [{ ...SKIPPED_TESTS, scope: "tests" }, FOCUSED_TESTS],
    });

    expect(text).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts", "hone.eslint.checks.d.mts"], plugins: { hone }, rules: { "hone/test-switched-off#focused-tests": "error", "hone/test-switched-off#skipped-tests": "off" } }];\n',
    );
  });

  it("writes an empty rule set when no check runs on ESLint", () => {
    const text = createChecksModuleText({
      kind: "mjs",
      typedFiles: ["team.eslint.d.mts", "team.checks.d.mts"],
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [],
    });

    expect(text).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["team.eslint.d.mts", "team.checks.d.mts"], plugins: { hone }, rules: {} }];\n',
    );
  });
});

describe("createChecksProjectionText", () => {
  it("spreads the checks file alone when no record answers a file", () => {
    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: "./hone.eslint.checks.mjs",
      ...ROOT_SLICE,
      checks: [SKIPPED_TESTS],
      answered: [],
    });

    expect(text).toBe(
      'import checks from "./hone.eslint.checks.mjs";\nexport default [...checks];\n',
    );
  });

  it("writes the same text whatever options the checks` rules take", () => {
    const answered = createRepoPath("src/a.ts");
    assert(answered.outcome === "ok");
    const records = [
      { ruleSet: "hone" as const, symptom: "positional-parameters", file: answered.value },
    ];

    const texts = [
      createChecksProjectionText({
        kind: "mjs",
        checksImport: CHECKS_IMPORT,
        ...ROOT_SLICE,
        checks: [PARAMETER_COUNT],
        answered: records,
      }),
      createChecksProjectionText({
        kind: "mjs",
        checksImport: CHECKS_IMPORT,
        ...ROOT_SLICE,
        checks: [{ ...PARAMETER_COUNT, options: [{ max: 4 }] }],
        answered: records,
      }),
    ];

    expect(texts).toEqual([
      `import checks from "../hone.eslint.checks.mjs";\nexport default [...checks,\n{
  name: "hone/answered/positional-parameters",
  files: [
    "src/a.ts",
  ],
  rules: {
    "hone/positional-parameters#parameter-count": "off",
  },
}];\n`,
      `import checks from "../hone.eslint.checks.mjs";\nexport default [...checks,\n{
  name: "hone/answered/positional-parameters",
  files: [
    "src/a.ts",
  ],
  rules: {
    "hone/positional-parameters#parameter-count": "off",
  },
}];\n`,
    ]);
  });

  it("switches each scope`s checks on in one block per scope, before the answered files` blocks", () => {
    const answered = createRepoPath("src/a.test.ts");
    assert(answered.outcome === "ok");

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      ...ROOT_SLICE,
      checks: [
        { ...SKIPPED_TESTS, scope: "tests" },
        { ...FOCUSED_TESTS, scope: "tests" },
        { ...NON_NULL_ASSERTIONS, scope: "production" },
      ],
      answered: [{ ruleSet: "hone", symptom: "test-switched-off", file: answered.value }],
    });

    expect(text).toBe(
      `import checks from "../hone.eslint.checks.mjs";\nexport default [...checks,\n{
  name: "hone/checks/production",
  files: [
    "**/*.{ts,tsx,mts,cts}",
  ],
  ignores: [
    "**/*.d.ts",
    "**/*.d.mts",
    "**/*.d.cts",
    "**/node_modules/**",
    "**/dist/**",
    "**/build/**",
    "**/coverage/**",
    "**/.git/**",
    "vendor/**",
    "**/*.test.{ts,tsx,mts,cts}",
    "**/*.spec.{ts,tsx,mts,cts}",
    "hone.eslint.d.mts",
    "hone.eslint.checks.d.mts",
  ],
  rules: {
    "hone/claimed-type#non-null-assertions": "error",
  },
},\n{
  name: "hone/checks/tests",
  files: [
    "**/*.test.{ts,tsx}",
    "**/*.spec.{ts,tsx}",
  ],
  ignores: [
    "**/*.d.ts",
    "**/*.d.mts",
    "**/*.d.cts",
    "**/node_modules/**",
    "**/dist/**",
    "**/build/**",
    "**/coverage/**",
    "**/.git/**",
    "vendor/**",
    "hone.eslint.d.mts",
    "hone.eslint.checks.d.mts",
  ],
  rules: {
    "hone/test-switched-off#focused-tests": "error",
    "hone/test-switched-off#skipped-tests": "error",
  },
},\n{
  name: "hone/answered/test-switched-off",
  files: [
    "src/a.test.ts",
  ],
  rules: {
    "hone/test-switched-off#focused-tests": "off",
    "hone/test-switched-off#skipped-tests": "off",
  },
}];\n`,
    );
  });

  it("writes no block for a scope that reaches nothing in the slice", () => {
    const sliceDirectory = createRepoPath("e2e");
    assert(sliceDirectory.outcome === "ok");

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      ...ROOT_SLICE,
      testFiles: { suffixes: ["test"], folders: ["e2e"], integrationSuffixes: [] },
      sliceDirectory: sliceDirectory.value,
      checks: [{ ...NON_NULL_ASSERTIONS, scope: "production" }],
      answered: [],
    });

    expect(text).toBe(
      `import checks from "../hone.eslint.checks.mjs";\nexport default [...checks];\n`,
    );
  });

  it("gives a folder that names its own tests a block of its own beside the repository's", () => {
    const paths = { web: "web" };
    assert(areRepoPaths(paths));

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      typedFiles: [],
      sliceDirectory: undefined,
      testFiles: {
        suffixes: ["test"],
        folders: [],
        integrationSuffixes: [],
        inFolders: [
          { within: paths.web, suffixes: ["check"], folders: [], integrationSuffixes: [] },
        ],
      },
      checks: [{ ...SKIPPED_TESTS, scope: "tests" }],
      answered: [],
    });

    expect(text).toBe(
      `import checks from "../hone.eslint.checks.mjs";\nexport default [...checks,\n{
  name: "hone/checks/tests",
  files: [
    "**/*.test.{ts,tsx}",
  ],
  ignores: [
    "**/*.d.ts",
    "**/*.d.mts",
    "**/*.d.cts",
    "**/node_modules/**",
    "**/dist/**",
    "**/build/**",
    "**/coverage/**",
    "**/.git/**",
    "vendor/**",
    "web/**",
  ],
  rules: {
    "hone/test-switched-off#skipped-tests": "error",
  },
},\n{
  name: "hone/checks/tests/web",
  files: [
    "web/**/*.check.{ts,tsx}",
  ],
  ignores: [
    "**/*.d.ts",
    "**/*.d.mts",
    "**/*.d.cts",
    "**/node_modules/**",
    "**/dist/**",
    "**/build/**",
    "**/coverage/**",
    "**/.git/**",
    "vendor/**",
  ],
  rules: {
    "hone/test-switched-off#skipped-tests": "error",
  },
}];\n`,
    );
  });

  it("gives each folder its own options, outer folders first and before the answered files", () => {
    const paths = { ui: "web/ui", web: "web", answered: "web/debt.ts" };
    assert(areRepoPaths(paths));

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      ...ROOT_SLICE,
      checks: [
        { ...SKIPPED_TESTS, folderOptions: [{ folder: paths.ui, options: ["ui"] }] },
        {
          ...FOCUSED_TESTS,
          folderOptions: [
            { folder: paths.ui, options: ["focused-ui"] },
            { folder: paths.web, options: ["web"] },
          ],
        },
      ],
      answered: [
        {
          ruleSet: "hone",
          symptom: "test-switched-off",
          check: "skipped-tests",
          file: paths.answered,
        },
      ],
    });

    expect(text).toBe(
      `import checks from "../hone.eslint.checks.mjs";
export default [...checks,
{
  name: "hone/folder/web",
  files: [
    "web/**/*.{ts,tsx,mts,cts}",
  ],
  ignores: [
    "hone.eslint.d.mts",
    "hone.eslint.checks.d.mts",
  ],
  rules: {
    "hone/test-switched-off#focused-tests": ["error","web"],
  },
},
{
  name: "hone/folder/web/ui",
  files: [
    "web/ui/**/*.{ts,tsx,mts,cts}",
  ],
  ignores: [
    "hone.eslint.d.mts",
    "hone.eslint.checks.d.mts",
  ],
  rules: {
    "hone/test-switched-off#focused-tests": ["error","focused-ui"],
    "hone/test-switched-off#skipped-tests": ["error","ui"],
  },
},
{
  name: "hone/answered/test-switched-off#skipped-tests",
  files: [
    "web/debt.ts",
  ],
  rules: {
    "hone/test-switched-off#skipped-tests": "off",
  },
}];
`,
    );
  });

  it("writes no block for a folder outside the package", () => {
    const paths = { ui: "web/ui", slice: "server" };
    assert(areRepoPaths(paths));

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      ...ROOT_SLICE,
      sliceDirectory: paths.slice,
      checks: [{ ...SKIPPED_TESTS, folderOptions: [{ folder: paths.ui, options: ["ui"] }] }],
      answered: [],
    });

    expect(text).toBe(
      `import checks from "../hone.eslint.checks.mjs";\nexport default [...checks];\n`,
    );
  });

  it("switches off a team`s named check only on the team`s answered files", () => {
    const team = createRuleSetName("team");
    assert(team.outcome === "ok");
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      ...ROOT_SLICE,
      checks: [
        SKIPPED_TESTS,
        { ...SKIPPED_TESTS, ruleSet: { name: team.value }, ruleId: "team/no-skips" },
      ],
      answered: [
        {
          ruleSet: { name: team.value },
          symptom: "test-switched-off",
          check: "skipped-tests",
          file: srcA.value,
        },
        { ruleSet: "hone", symptom: "test-switched-off", check: "skipped-tests", file: srcB.value },
      ],
    });

    expect(text).toBe(
      `import checks from "../hone.eslint.checks.mjs";\nexport default [...checks,\n{
  name: "hone/answered/team/test-switched-off#skipped-tests",
  files: [
    "src/a.ts",
  ],
  rules: {
    "team/no-skips": "off",
  },
},\n{
  name: "hone/answered/test-switched-off#skipped-tests",
  files: [
    "src/b.ts",
  ],
  rules: {
    "hone/test-switched-off#skipped-tests": "off",
  },
}];\n`,
    );
  });

  it("switches off, on each answered file, every rule of the symptoms its records answer, one block per set of symptoms", () => {
    const bTest = createRepoPath("src/b.test.ts");
    assert(bTest.outcome === "ok");
    const srcC = createRepoPath("src/c.ts");
    assert(srcC.outcome === "ok");
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");
    const srcD = createRepoPath("src/d.ts");
    assert(srcD.outcome === "ok");

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      ...ROOT_SLICE,
      checks: [
        SKIPPED_TESTS,
        FOCUSED_TESTS,
        NON_NULL_ASSERTIONS,
        { ...SKIPPED_TESTS, ruleId: "hone/test-switched-off#Zeta" },
        { ...SKIPPED_TESTS, symptom: "Zeta", ruleId: "hone/Zeta#skipped-tests" },
      ],
      answered: [
        { ruleSet: "hone", symptom: "test-switched-off", file: bTest.value },
        { ruleSet: "hone", symptom: "claimed-type", file: srcC.value },
        { ruleSet: "hone", symptom: "test-switched-off", file: srcC.value },
        { ruleSet: "hone", symptom: "test-switched-off", file: aTest.value },
        { ruleSet: "hone", symptom: "Zeta", file: srcD.value },
      ],
    });

    expect(text).toBe(
      `import checks from "../hone.eslint.checks.mjs";
export default [...checks,
{
  name: "hone/answered/Zeta",
  files: [
    "src/d.ts",
  ],
  rules: {
    "hone/Zeta#skipped-tests": "off",
  },
},
{
  name: "hone/answered/claimed-type, test-switched-off",
  files: [
    "src/c.ts",
  ],
  rules: {
    "hone/claimed-type#non-null-assertions": "off",
    "hone/test-switched-off#Zeta": "off",
    "hone/test-switched-off#focused-tests": "off",
    "hone/test-switched-off#skipped-tests": "off",
  },
},
{
  name: "hone/answered/test-switched-off",
  files: [
    "src/a.test.ts",
    "src/b.test.ts",
  ],
  rules: {
    "hone/test-switched-off#Zeta": "off",
    "hone/test-switched-off#focused-tests": "off",
    "hone/test-switched-off#skipped-tests": "off",
  },
}];
`,
    );
  });

  it("switches off, on a file whose record names one check of its symptom, only that check`s rule", () => {
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");
    const bTest = createRepoPath("src/b.test.ts");
    assert(bTest.outcome === "ok");

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      ...ROOT_SLICE,
      checks: [SKIPPED_TESTS, FOCUSED_TESTS],
      answered: [
        {
          ruleSet: "hone",
          symptom: "test-switched-off",
          check: "skipped-tests",
          file: aTest.value,
        },
        { ruleSet: "hone", symptom: "test-switched-off", file: bTest.value },
      ],
    });

    expect(text).toBe(
      `import checks from "../hone.eslint.checks.mjs";
export default [...checks,
{
  name: "hone/answered/test-switched-off",
  files: [
    "src/b.test.ts",
  ],
  rules: {
    "hone/test-switched-off#focused-tests": "off",
    "hone/test-switched-off#skipped-tests": "off",
  },
},
{
  name: "hone/answered/test-switched-off#skipped-tests",
  files: [
    "src/a.test.ts",
  ],
  rules: {
    "hone/test-switched-off#skipped-tests": "off",
  },
}];
`,
    );
  });

  it("writes each answered file on its own line, so answering one more file adds one line", () => {
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");
    const srcC = createRepoPath("src/c.ts");
    assert(srcC.outcome === "ok");
    const answered = [
      { ruleSet: "hone" as const, symptom: "claimed-type", file: srcA.value },
      { ruleSet: "hone" as const, symptom: "claimed-type", file: srcC.value },
    ];

    const texts = [
      createChecksProjectionText({
        kind: "mjs",
        checksImport: CHECKS_IMPORT,
        ...ROOT_SLICE,
        checks: [NON_NULL_ASSERTIONS],
        answered,
      }),
      createChecksProjectionText({
        kind: "mjs",
        checksImport: CHECKS_IMPORT,
        ...ROOT_SLICE,
        checks: [NON_NULL_ASSERTIONS],
        answered: [...answered, { ruleSet: "hone", symptom: "claimed-type", file: srcB.value }],
      }),
    ];

    expect(texts).toEqual([
      `import checks from "../hone.eslint.checks.mjs";
export default [...checks,
{
  name: "hone/answered/claimed-type",
  files: [
    "src/a.ts",
    "src/c.ts",
  ],
  rules: {
    "hone/claimed-type#non-null-assertions": "off",
  },
}];
`,
      `import checks from "../hone.eslint.checks.mjs";
export default [...checks,
{
  name: "hone/answered/claimed-type",
  files: [
    "src/a.ts",
    "src/b.ts",
    "src/c.ts",
  ],
  rules: {
    "hone/claimed-type#non-null-assertions": "off",
  },
}];
`,
    ]);
  });

  it("writes no block for a record whose check does not run on ESLint", () => {
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      ...ROOT_SLICE,
      checks: [SKIPPED_TESTS],
      answered: [
        { ruleSet: "hone", symptom: "test-switched-off", check: "test-body", file: aTest.value },
      ],
    });

    expect(text).toBe(
      'import checks from "../hone.eslint.checks.mjs";\nexport default [...checks];\n',
    );
  });

  it("writes no block for a record whose symptom has no check on ESLint", () => {
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      ...ROOT_SLICE,
      checks: [SKIPPED_TESTS],
      answered: [{ ruleSet: "hone", symptom: "loop-keyword", file: srcA.value }],
    });

    expect(text).toBe(
      'import checks from "../hone.eslint.checks.mjs";\nexport default [...checks];\n',
    );
  });

  it("escapes glob characters in an answered file`s path", () => {
    const idPage = createRepoPath("app/[id]/page.ts");
    assert(idPage.outcome === "ok");

    const text = createChecksProjectionText({
      kind: "mjs",
      checksImport: CHECKS_IMPORT,
      ...ROOT_SLICE,
      checks: [NON_NULL_ASSERTIONS],
      answered: [{ ruleSet: "hone", symptom: "claimed-type", file: idPage.value }],
    });

    expect(text).toContain(
      `{
  name: "hone/answered/claimed-type",
  files: [
    "app/\\\\[id\\\\]/page.ts",
  ],
  rules: {
    "hone/claimed-type#non-null-assertions": "off",
  },
}];`,
    );
  });

  it("writes the ts kind as a typed list that spreads the checks file before an answered file", () => {
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");

    const text = createChecksProjectionText({
      kind: "ts",
      checksImport: "../hone.eslint.checks.js",
      ...ROOT_SLICE,
      checks: [SKIPPED_TESTS],
      answered: [
        { ruleSet: "hone", symptom: "test-switched-off", check: "skipped-tests", file: srcB.value },
      ],
    });

    expect(text).toBe(
      `import checks from "../hone.eslint.checks.js";
const projection: {
  name: string;
  files: string[];
  ignores?: string[];
  plugins?: Record<string, object>;
  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;
}[] = [...checks,
{
  name: "hone/answered/test-switched-off#skipped-tests",
  files: [
    "src/b.ts",
  ],
  rules: {
    "hone/test-switched-off#skipped-tests": "off",
  },
}];
export default projection;
`,
    );
  });
});
