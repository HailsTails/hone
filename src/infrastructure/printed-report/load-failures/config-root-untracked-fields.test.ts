import { assert, describe, expect, it } from "vitest";

import { createRepoPath } from "../../../domain/repository/repo-path.ts";
import { mapConfigRootUntrackedToFields } from "./config-root-untracked-fields.ts";

describe("mapConfigRootUntrackedToFields", () => {
  it("gives the untracked root, then the setting and the file that name it", () => {
    const root = createRepoPath("packages/Web");
    assert(root.outcome === "ok");

    const fields = mapConfigRootUntrackedToFields({ root: root.value });

    expect(fields).toStrictEqual([
      "packages/Web:",
      expect.stringMatching(/\beslintConfigRoots\b.*\bhone\.config\.json\b/u),
    ]);
  });
});
