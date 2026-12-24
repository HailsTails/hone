import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapConfigRootUntrackedToFields } from "./config-root-untracked-fields.ts";

describe("mapConfigRootUntrackedToFields", () => {
  it("gives the untracked root, then the setting and the settings file the run read", () => {
    const root = createRepoPath("packages/Web");
    assert(root.outcome === "ok");
    const settingsFile = createRepoPath("config/hone.config.json");
    assert(settingsFile.outcome === "ok");

    const fields = mapConfigRootUntrackedToFields({
      root: root.value,
      settingsFile: settingsFile.value,
    });

    expect(fields).toStrictEqual([
      "packages/Web:",
      expect.stringMatching(/\beslintConfigRoots\b.*\bconfig\/hone\.config\.json$/u),
    ]);
  });
});
