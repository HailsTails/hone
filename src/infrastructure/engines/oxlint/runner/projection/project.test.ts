import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { TOOL_IDENTITY } from "../../../../../domain/rule-set/tool-identity.ts";
import { bindCheck } from "../../../../../domain/runner/check-binding.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { createProjectionPlan } from "./project.ts";

const PARAMETER_COUNT_CHECK = {
  ruleSet: TOOL_IDENTITY.ownRuleSet,
  engine: "oxlint",
  address: "positional-parameters#parameter-count",
  anchor: { kind: "keyword", keyword: "function" },
  pieceRoot: "/installed/parameter-count",
  settings: { rule: "eslint/max-params" },
  checkSettings: {},
  scope: "tests",
} satisfies Omit<Parameters<typeof bindCheck>[0], "edition">;

describe("createProjectionPlan", () => {
  it("writes only for configured roots when the repo has a package config and a former projection", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const packageFile = createRepoPath("packages/app/index.ts");
    assert(packageFile.outcome === "ok");
    const packageConfig = createRepoPath("packages/app/.oxlintrc.json");
    assert(packageConfig.outcome === "ok");
    const formerProjection = createRepoPath("packages/former/hone.oxlint.json");
    assert(formerProjection.outcome === "ok");

    const planned = createProjectionPlan({
      repoRoot: repoRoot.value,
      installRoot: absolutePathSchema.parse("/install"),
      trackedPaths: [packageConfig.value, formerProjection.value, packageFile.value],
      uncheckedPaths: [],
      files: [packageFile.value],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: DEFAULT_TEST_FILES,
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      bindings: [],
    });

    expect(planned).toMatchObject({
      outcome: "ok",
      value: {
        entries: [{ kind: "write", file: "packages/app/hone.oxlint.json" }],
        scopes: [
          { file: "packages/app/hone.oxlint.json", config: "packages/app/.oxlintrc.json" },
          { file: "packages/former/hone.oxlint.json", config: undefined, files: [] },
        ],
      },
    });
  });

  it("fails as the tool, writing nothing, when two Oxlint configs govern one folder", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const first = createRepoPath("packages/app/.oxlintrc.json");
    assert(first.outcome === "ok");
    const second = createRepoPath("packages/app/oxlint.config.ts");
    assert(second.outcome === "ok");

    const planned = createProjectionPlan({
      repoRoot: repoRoot.value,
      installRoot: absolutePathSchema.parse("/install"),
      trackedPaths: [first.value, second.value],
      uncheckedPaths: [],
      files: [],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: DEFAULT_TEST_FILES,
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      bindings: [],
    });

    expect(planned).toEqual({
      outcome: "failed",
      error: { kind: "tool-failed", detail: "More than one Oxlint config governs packages/app" },
    });
  });

  it("writes a scoped check's override from the run's test folders", () => {
    const repoRoot = createAbsoluteRoot("/repo");
    assert(repoRoot.outcome === "ok");
    const config = createRepoPath(".oxlintrc.json");
    assert(config.outcome === "ok");
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");

    const planned = createProjectionPlan({
      repoRoot: repoRoot.value,
      installRoot: absolutePathSchema.parse("/install"),
      trackedPaths: [config.value],
      uncheckedPaths: [],
      files: [],
      answered: [],
      declaredConfigRoots: [],
      declaredConfigLookup: undefined,
      testFiles: { suffixes: ["test"], folders: ["__tests__"], integrationSuffixes: [] },
      layers: [],
      generated: [],
      fixtures: [],
      readChangedFiles: () => CHANGED_FILES_WITHOUT_BASE,
      bindings: [bindCheck({ ...PARAMETER_COUNT_CHECK, edition: firstEdition.value })],
    });

    expect(planned).toMatchObject({
      outcome: "ok",
      value: {
        entries: [
          {
            kind: "write",
            file: "hone.oxlint.json",
            text: expect.stringContaining(
              '"files": [\n        "**/__tests__/**/*.{ts,tsx}",\n        "**/*.test.{ts,tsx}"\n      ],',
            ),
          },
        ],
      },
    });
  });
});
