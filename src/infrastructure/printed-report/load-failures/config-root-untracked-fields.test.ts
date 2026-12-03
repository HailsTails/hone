import { describe, expect, it } from "vitest";

import { repoPathOf } from "../../../domain/repository/repo-path-of.ts";
import { mapConfigRootUntrackedToFields } from "./config-root-untracked-fields.ts";

describe("mapConfigRootUntrackedToFields", () => {
  it("gives the untracked root and what an eslintConfigRoots entry must be", () => {
    const root = repoPathOf("packages/Web");

    const fields = mapConfigRootUntrackedToFields({ root });

    expect(fields).toStrictEqual([
      "packages/Web:",
      "an eslintConfigRoots entry is a folder git tracks files under outside every excluded path, spelled exactly as git spells it; fix or remove it in hone.config.json",
    ]);
  });
});
