import { describe, expect, it } from "vitest";

import { mapRemoteToDefaultBranch } from "./base-request.ts";

describe("mapRemoteToDefaultBranch", () => {
  it("names the ref git keeps for a remote's default branch", () => {
    const ref = mapRemoteToDefaultBranch({ remote: "upstream" });

    expect(ref).toBe("refs/remotes/upstream/HEAD");
  });
});
