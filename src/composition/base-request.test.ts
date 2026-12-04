import { describe, expect, it } from "vitest";

import { createRequestedBase } from "./base-request.ts";

describe("createRequestedBase", () => {
  it("gives no base when neither option is given, keeping the fallback", () => {
    const requested = createRequestedBase({
      options: { baseRevision: undefined, target: undefined },
      fallback: { kind: "target", target: "refs/remotes/origin/HEAD" },
    });

    expect(requested).toEqual({
      given: undefined,
      fallback: { kind: "target", target: "refs/remotes/origin/HEAD" },
    });
  });

  it("gives the commit a base revision names, keeping its text as given", () => {
    const requested = createRequestedBase({
      options: { baseRevision: "origin/main", target: undefined },
      fallback: { kind: "none" },
    });

    expect(requested).toEqual({
      given: { kind: "commit", revision: "origin/main" },
      fallback: { kind: "none" },
    });
  });

  it("gives the target a target option names", () => {
    const requested = createRequestedBase({
      options: { baseRevision: undefined, target: "origin/main" },
      fallback: { kind: "none" },
    });

    expect(requested).toEqual({
      given: { kind: "target", target: "origin/main" },
      fallback: { kind: "none" },
    });
  });
});
