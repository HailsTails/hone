import { describe, expect, it } from "vitest";

import { createEffectiveBaseRequest } from "./base-request.ts";

describe("createEffectiveBaseRequest", () => {
  it("takes a given option over the target key", () => {
    const effective = createEffectiveBaseRequest({
      requested: {
        given: { kind: "commit", revision: "origin/release" },
        fallback: { kind: "none" },
      },
      configuredTarget: "origin/main",
    });

    expect(effective).toEqual({ kind: "commit", revision: "origin/release" });
  });

  it("takes the target key over the fallback", () => {
    const effective = createEffectiveBaseRequest({
      requested: {
        given: undefined,
        fallback: { kind: "target", target: "refs/remotes/origin/HEAD" },
      },
      configuredTarget: "origin/main",
    });

    expect(effective).toEqual({ kind: "target", target: "origin/main" });
  });

  it("falls back to the pre-push target with no option and no target key", () => {
    const effective = createEffectiveBaseRequest({
      requested: {
        given: undefined,
        fallback: { kind: "target", target: "refs/remotes/origin/HEAD" },
      },
      configuredTarget: undefined,
    });

    expect(effective).toEqual({ kind: "target", target: "refs/remotes/origin/HEAD" });
  });

  it("keeps a run given no base unmeasured whatever the target key says", () => {
    const effective = createEffectiveBaseRequest({
      requested: { given: { kind: "none" }, fallback: { kind: "none" } },
      configuredTarget: "origin/main",
    });

    expect(effective).toEqual({ kind: "none" });
  });
});
