import { describe, expect, it } from "vitest";

import { createWrittenRepoPath } from "./written-repo-path.ts";

describe("createWrittenRepoPath", () => {
  it("builds the repo path a written file name names", () => {
    const path = createWrittenRepoPath("hone-records");

    expect(path).toEqual({ outcome: "ok", value: "hone-records" });
  });
});
