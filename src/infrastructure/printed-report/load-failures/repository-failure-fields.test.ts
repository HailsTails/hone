import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { areRepoPaths } from "../../../domain/repository/repo-paths.ts";
import type { RepositoryFailure } from "../../../domain/repository/repository-failure.ts";
import { mapRepositoryFailureToFields } from "./repository-failure-fields.ts";

describe("mapRepositoryFailureToFields", () => {
  it("words git-failed with the command and what git said", () => {
    const failure: RepositoryFailure = {
      kind: "git-failed",
      detail: {
        kind: "git-failed",
        command: "git ls-files",
        fault: { kind: "parser-text", parser: "git", text: "not a git repository" },
      },
    };

    const worded = mapRepositoryFailureToFields({ failure });

    expect(worded).toEqual(["git-failed", "git ls-files: not a git repository"]);
  });

  it("words config-root-untracked with the root and its repair in the settings file the run read", () => {
    const root = createRepoPath("packages/gone");
    assert(root.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");
    const failure: RepositoryFailure = {
      kind: "config-root-untracked",
      root: root.value,
      settingsFile: settingsFile.value,
    };

    const worded = mapRepositoryFailureToFields({ failure });

    expect(worded).toEqual([
      "config-root-untracked",
      "packages/gone:",
      "an eslintConfigRoots entry is a folder git tracks files under outside every excluded path, spelled exactly as git spells it; fix or remove it in config/hone.config.json",
    ]);
  });

  it("words convention-folder-untracked with the folder, its key and the settings file the run read", () => {
    const paths = { folder: "packages/gone", settingsFile: "config/hone.config.json" };
    assert(areRepoPaths(paths));
    const failure: RepositoryFailure = {
      kind: "convention-folder-untracked",
      key: "casing",
      ...paths,
    };

    const worded = mapRepositoryFailureToFields({ failure });

    expect(worded).toEqual([
      "convention-folder-untracked",
      "packages/gone:",
      expect.stringMatching(/\bcasing\b.*\bconfig\/hone\.config\.json$/u),
    ]);
  });
});
