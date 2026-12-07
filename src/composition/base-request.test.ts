import { describe, expect, it } from "vitest";

import { createRequestedBase } from "./base-request.ts";

describe("createRequestedBase", () => {
  it("leaves the base to the target key, keeping the fallback, when neither option is given", () => {
    const requested = createRequestedBase({
      options: { baseRevision: undefined, target: undefined },
      fallback: { kind: "target", target: "refs/remotes/origin/HEAD" },
    });

    expect(requested).toEqual({
      kind: "configured",
      fallback: { kind: "target", target: "refs/remotes/origin/HEAD" },
    });
  });

  it("gives the commit a base revision names, keeping its text as given", () => {
    const requested = createRequestedBase({
      options: { baseRevision: "origin/main", target: undefined },
      fallback: { kind: "none" },
    });

    expect(requested).toEqual({
      kind: "given",
      base: { kind: "commit", revision: "origin/main" },
    });
  });

  it("gives the target a target option names", () => {
    const requested = createRequestedBase({
      options: { baseRevision: undefined, target: "origin/main" },
      fallback: { kind: "none" },
    });

    expect(requested).toEqual({ kind: "given", base: { kind: "target", target: "origin/main" } });
  });
});
