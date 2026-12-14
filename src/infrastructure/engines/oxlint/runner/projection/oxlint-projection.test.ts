import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { everyOk } from "../../../../../domain/settings/every-ok.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { createPathPort } from "../../../../node/path-port.ts";
import { createOxlintProjection } from "./oxlint-projection.ts";

const EXPLICIT_ANY_BINDING = {
  ruleSet: TOOL_RULE_SET,
  engine: "oxlint",
  checkOptions: { kind: "none" },
  address: "untyped-value#explicit-any",
  pieceRoot: "/install/explicit-any",
  anchor: { kind: "keyword", keyword: "any" },
  settings: { rule: "typescript/no-explicit-any" },
  checkSettings: {},
} as const;

const PARAMETER_COUNT_BINDING = {
  ruleSet: TOOL_RULE_SET,
  engine: "oxlint",
  checkOptions: { kind: "none" },
  address: "positional-parameters#parameter-count",
  pieceRoot: "/install/parameter-count",
  anchor: { kind: "keyword", keyword: "function" },
  settings: { rule: "eslint/max-params" },
  checkSettings: {},
} as const;

const PRODUCTION_EXCLUDES = [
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
];

describe("createOxlintProjection", () => {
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

    const projection = createOxlintProjection({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: {
        folder: "packages/app",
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
            checkOptions: { kind: "none" },
            address: "untyped-value#explicit-any",
            pieceRoot: "/install/explicit-any",
            anchor: { kind: "keyword", keyword: "any" },
            settings: { rule: "typescript/no-explicit-any" },
            checkSettings: {},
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

    const projection = createOxlintProjection({
      path: createPathPort({ flavour: "posix", workingDirectory: () => "/repo" }),
      root: "/repo",
      installRoot: "/install",
      scope: { folder: "packages/app", config, file: projectionFile, files: [] },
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
          excludeFiles: PRODUCTION_EXCLUDES,
          rules: { "eslint/max-params": ["error", { max: 2 }] },
        },
      ],
    });
  });
});
