import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { ruleSetNameOf } from "../../../../../domain/rule-set/rule-set-name-of.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import {
  checksProjectionText,
  mapChecksProjectionOutputsToTypedFile,
  type ProjectedCheck,
} from "./checks-projection.ts";

const PACKAGE_IMPORT = "@hailstails/hone/eslint-plugin";

const NAMESPACE_PLUGIN_IMPORT = "@hailstails/hone/namespace-plugin";

const TEAM = { name: ruleSetNameOf("team") };

const SKIPPED_TESTS: ProjectedCheck = {
  ruleSet: "hone",
  symptom: "test-switched-off",
  check: "skipped-tests",
  ruleId: "hone/test-switched-off#skipped-tests",
  options: [],
};

const FOCUSED_TESTS: ProjectedCheck = {
  ruleSet: "hone",
  symptom: "test-switched-off",
  check: "focused-tests",
  ruleId: "hone/test-switched-off#focused-tests",
  options: [],
};

const PARAMETER_COUNT: ProjectedCheck = {
  ruleSet: "hone",
  symptom: "positional-parameters",
  check: "parameter-count",
  ruleId: "hone/positional-parameters#parameter-count",
  options: [{ max: 2, countVoidThis: true }],
};

const NON_NULL_ASSERTIONS: ProjectedCheck = {
  ruleSet: "hone",
  symptom: "claimed-type",
  check: "non-null-assertions",
  ruleId: "hone/claimed-type#non-null-assertions",
  options: [],
};

describe("mapChecksProjectionOutputsToTypedFile", () => {
  it("gives the declaration as the typed file of the mjs kind", () => {
    const paths = everyOk({
      entries: ["hone.eslint.mjs", "hone.eslint.d.mts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [honeEslint, honeEslintD] = paths.value;
    const typedFile = mapChecksProjectionOutputsToTypedFile({
      outputs: {
        kind: "mjs",
        configuration: honeEslint,
        declaration: honeEslintD,
      },
    });

    expect(typedFile).toBe("hone.eslint.d.mts");
  });

  it("gives the configuration as the typed file of the ts kind", () => {
    const honeEslint = createRepoPath("hone.eslint.ts");
    assert(honeEslint.outcome === "ok");
    const typedFile = mapChecksProjectionOutputsToTypedFile({
      outputs: { kind: "ts", configuration: honeEslint.value },
    });

    expect(typedFile).toBe("hone.eslint.ts");
  });
});

describe("checksProjectionText", () => {
  it("imports a team's plugin and switches off its named check only on the team's answered files", () => {
    const paths = everyOk({
      entries: ["src/a.ts", "src/b.ts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [srcA, srcB] = paths.value;
    const projection = checksProjectionText({
      kind: "mjs",
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      plugins: [
        {
          namespace: "team",
          specifiers: ["./tools/plugin.ts"],
          rules: [{ rule: "no-skips", source: 0 }],
        },
      ],
      checks: [SKIPPED_TESTS, { ...SKIPPED_TESTS, ruleSet: TEAM, ruleId: "team/no-skips" }],
      answered: [
        {
          ruleSet: TEAM,
          symptom: "test-switched-off",
          check: "skipped-tests",
          file: srcA,
        },
        {
          ruleSet: "hone",
          symptom: "test-switched-off",
          check: "skipped-tests",
          file: srcB,
        },
      ],
    });
    expect(projection).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nimport plugin0 from "./tools/plugin.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts"], plugins: { hone, "team": plugin0 }, rules: { "hone/test-switched-off#skipped-tests": "error", "team/no-skips": "error" } },\n{ name: "hone/answered/team/test-switched-off#skipped-tests", files: ["src/a.ts"], rules: { "team/no-skips": "off" } },\n{ name: "hone/answered/test-switched-off#skipped-tests", files: ["src/b.ts"], rules: { "hone/test-switched-off#skipped-tests": "off" } }];\n',
    );
  });

  it("gives a team namespace drawn from two modules one plugin holding the rules of both", () => {
    const projection = checksProjectionText({
      kind: "mjs",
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
      checks: [{ ...SKIPPED_TESTS, ruleSet: TEAM, ruleId: "team/no-skips" }],
      answered: [],
    });

    expect(projection).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nimport plugin0_create from "@hailstails/hone/namespace-plugin";\nimport plugin0_0 from "./tools/skips.ts";\nimport plugin0_1 from "./tools/loops.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts"], plugins: { hone, "team": plugin0_create({ namespace: \"team\", rules: { \"no-for-of\": plugin0_1.rules[\"no-for-of\"], \"no-skips\": plugin0_0.rules[\"no-skips\"] } }) }, rules: { "team/no-skips": "error" } }];\n',
    );
  });

  it("writes the plan's projection byte for byte", () => {
    const text = checksProjectionText({
      kind: "mjs",
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [SKIPPED_TESTS],
      answered: [],
    });

    expect(text).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts"], plugins: { hone }, rules: { "hone/test-switched-off#skipped-tests": "error" } }];\n',
    );
  });

  it("enables every check's rule in code-unit order, with its options", () => {
    const text = checksProjectionText({
      kind: "mjs",
      pluginImport: "./api/eslint-plugin.ts",
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [SKIPPED_TESTS, PARAMETER_COUNT, FOCUSED_TESTS],
      answered: [],
    });

    expect(text).toBe(
      'import hone from "./api/eslint-plugin.ts";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts"], plugins: { hone }, rules: { "hone/positional-parameters#parameter-count": ["error",{"max":2,"countVoidThis":true}], "hone/test-switched-off#focused-tests": "error", "hone/test-switched-off#skipped-tests": "error" } }];\n',
    );
  });

  it("switches off, on each answered file, every rule of the symptoms its records answer, one block per set of symptoms", () => {
    const paths = everyOk({
      entries: ["src/b.test.ts", "src/c.ts", "src/a.test.ts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [bTest, srcC, aTest] = paths.value;
    const text = checksProjectionText({
      kind: "mjs",
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [SKIPPED_TESTS, FOCUSED_TESTS, NON_NULL_ASSERTIONS],
      answered: [
        { ruleSet: "hone", symptom: "test-switched-off", file: bTest },
        { ruleSet: "hone", symptom: "claimed-type", file: srcC },
        { ruleSet: "hone", symptom: "test-switched-off", file: srcC },
        { ruleSet: "hone", symptom: "test-switched-off", file: aTest },
      ],
    });

    expect(text).toBe(
      `import hone from "@hailstails/hone/eslint-plugin";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts"], plugins: { hone }, rules: { "hone/claimed-type#non-null-assertions": "error", "hone/test-switched-off#focused-tests": "error", "hone/test-switched-off#skipped-tests": "error" } },
{ name: "hone/answered/claimed-type, test-switched-off", files: ["src/c.ts"], rules: { "hone/claimed-type#non-null-assertions": "off", "hone/test-switched-off#focused-tests": "off", "hone/test-switched-off#skipped-tests": "off" } },
{ name: "hone/answered/test-switched-off", files: ["src/a.test.ts", "src/b.test.ts"], rules: { "hone/test-switched-off#focused-tests": "off", "hone/test-switched-off#skipped-tests": "off" } }];
`,
    );
  });

  it("switches off, on a file whose record names one check of its symptom, only that check's rule", () => {
    const paths = everyOk({
      entries: ["src/a.test.ts", "src/b.test.ts"] as const,
      resolve: (text) => createRepoPath(text),
    });
    assert(paths.outcome === "ok");
    const [aTest, bTest] = paths.value;
    const text = checksProjectionText({
      kind: "mjs",
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [SKIPPED_TESTS, FOCUSED_TESTS],
      answered: [
        {
          ruleSet: "hone",
          symptom: "test-switched-off",
          check: "skipped-tests",
          file: aTest,
        },
        { ruleSet: "hone", symptom: "test-switched-off", file: bTest },
      ],
    });

    expect(text).toBe(
      `import hone from "@hailstails/hone/eslint-plugin";
export default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts"], plugins: { hone }, rules: { "hone/test-switched-off#focused-tests": "error", "hone/test-switched-off#skipped-tests": "error" } },
{ name: "hone/answered/test-switched-off", files: ["src/b.test.ts"], rules: { "hone/test-switched-off#focused-tests": "off", "hone/test-switched-off#skipped-tests": "off" } },
{ name: "hone/answered/test-switched-off#skipped-tests", files: ["src/a.test.ts"], rules: { "hone/test-switched-off#skipped-tests": "off" } }];
`,
    );
  });

  it("writes no block for a record whose check does not run on ESLint", () => {
    const aTest = createRepoPath("src/a.test.ts");
    assert(aTest.outcome === "ok");
    const text = checksProjectionText({
      kind: "mjs",
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [SKIPPED_TESTS],
      answered: [
        {
          ruleSet: "hone",
          symptom: "test-switched-off",
          check: "test-body",
          file: aTest.value,
        },
      ],
    });

    expect(text).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts"], plugins: { hone }, rules: { "hone/test-switched-off#skipped-tests": "error" } }];\n',
    );
  });

  it("escapes glob characters in an answered file's path", () => {
    const idPage = createRepoPath("app/[id]/page.ts");
    assert(idPage.outcome === "ok");
    const text = checksProjectionText({
      kind: "mjs",
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [NON_NULL_ASSERTIONS],
      answered: [{ ruleSet: "hone", symptom: "claimed-type", file: idPage.value }],
    });

    expect(text).toContain(
      '{ name: "hone/answered/claimed-type", files: ["app/\\\\[id\\\\]/page.ts"], rules: { "hone/claimed-type#non-null-assertions": "off" } }];',
    );
  });

  it("writes no block for a record whose symptom has no check on ESLint", () => {
    const srcA = createRepoPath("src/a.ts");
    assert(srcA.outcome === "ok");
    const text = checksProjectionText({
      kind: "mjs",
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [SKIPPED_TESTS],
      answered: [{ ruleSet: "hone", symptom: "loop-keyword", file: srcA.value }],
    });

    expect(text).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts"], plugins: { hone }, rules: { "hone/test-switched-off#skipped-tests": "error" } }];\n',
    );
  });

  it("writes the ts kind as a typed list that leaves its own file out, with a team's plugin and an answered file", () => {
    const srcB = createRepoPath("src/b.ts");
    assert(srcB.outcome === "ok");
    const projection = checksProjectionText({
      kind: "ts",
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
      answered: [
        {
          ruleSet: "hone",
          symptom: "test-switched-off",
          check: "skipped-tests",
          file: srcB.value,
        },
      ],
    });

    expect(projection).toBe(
      `import hone from "@hailstails/hone/eslint-plugin";
import plugin0 from "./tools/plugin.ts";
const projection: {
  name: string;
  files: string[];
  ignores?: string[];
  plugins?: Record<string, object>;
  rules: Record<string, "error" | "off" | ["error", ...unknown[]]>;
}[] = [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.ts"], plugins: { hone, "team": plugin0 }, rules: { "hone/test-switched-off#skipped-tests": "error" } },
{ name: "hone/answered/test-switched-off#skipped-tests", files: ["src/b.ts"], rules: { "hone/test-switched-off#skipped-tests": "off" } }];
export default projection;
`,
    );
  });

  it("writes an empty rule set when no check runs on ESLint", () => {
    const text = checksProjectionText({
      kind: "mjs",
      pluginImport: PACKAGE_IMPORT,
      namespacePluginImport: NAMESPACE_PLUGIN_IMPORT,
      checks: [],
      answered: [],
    });

    expect(text).toBe(
      'import hone from "@hailstails/hone/eslint-plugin";\nexport default [{ name: "hone/checks", files: ["**/*.{ts,tsx,mts,cts}"], ignores: ["hone.eslint.d.mts"], plugins: { hone }, rules: {} }];\n',
    );
  });
});
