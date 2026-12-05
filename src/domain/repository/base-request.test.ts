import { describe, expect, it } from "vitest";

import { createEffectiveBaseRequest, mapRemoteToDefaultBranch } from "./base-request.ts";

describe("mapRemoteToDefaultBranch", () => {
  it("names the ref git keeps for a remote's default branch", () => {
    const ref = mapRemoteToDefaultBranch({ remote: "upstream" });

    expect(ref).toBe("refs/remotes/upstream/HEAD");
  });
});

describe("createEffectiveBaseRequest", () => {
  it("takes a given option over the target key", () => {
    const effective = createEffectiveBaseRequest({
      requested: { kind: "given", base: { kind: "commit", revision: "origin/release" } },
      configuredTarget: "origin/main",
    });

    expect(effective).toEqual({ kind: "commit", revision: "origin/release" });
  });

  it("takes the target key over the fallback", () => {
    const effective = createEffectiveBaseRequest({
      requested: { kind: "configured", fallback: { kind: "default-branch", remote: "origin" } },
      configuredTarget: "origin/main",
    });

    expect(effective).toEqual({ kind: "target", target: "origin/main" });
  });

  it("falls back to the remote's default branch with no option and no target key", () => {
    const effective = createEffectiveBaseRequest({
      requested: { kind: "configured", fallback: { kind: "default-branch", remote: "origin" } },
      configuredTarget: undefined,
    });

    expect(effective).toEqual({ kind: "default-branch", remote: "origin" });
  });

  it("keeps a run given no base unmeasured whatever the target key says", () => {
    const effective = createEffectiveBaseRequest({
      requested: { kind: "given", base: { kind: "none" } },
      configuredTarget: "origin/main",
    });

    expect(effective).toEqual({ kind: "none" });
  });
});
