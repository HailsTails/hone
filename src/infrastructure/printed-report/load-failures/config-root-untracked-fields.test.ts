import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapConfigRootUntrackedToFields } from "./config-root-untracked-fields.ts";

describe("mapConfigRootUntrackedToFields", () => {
  it("gives the untracked root and what an eslintConfigRoots entry must be", () => {
    const web = createRepoPath("packages/Web");
    assert(web.outcome === "ok");

    const root = web.value;

    const fields = mapConfigRootUntrackedToFields({ root });

    expect(fields).toStrictEqual([
      "packages/Web:",
      "an eslintConfigRoots entry is a folder git tracks files under outside every excluded path, spelled exactly as git spells it; fix or remove it in hone.config.json",
    ]);
  });
});
