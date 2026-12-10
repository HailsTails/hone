import { assert, describe, expect, it } from "vitest";

import { createAbsoluteRoot } from "../../../../../domain/repository/absolute-path.ts";
import { CHANGED_FILES_WITHOUT_BASE } from "../../../../../domain/repository/changed-files.ts";
import { createRepoPath } from "../../../../../domain/repository/repo-path.ts";
import { DEFAULT_TEST_FILES } from "../../../../../domain/settings/test-files.ts";
import { absolutePathSchema } from "../../../../content-files/absolute-path.ts";
import { createProjectionPlan } from "./project.ts";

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
});
