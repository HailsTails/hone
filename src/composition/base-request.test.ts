import { describe, expect, it } from "vitest";

import { mapBaseRevisionToBaseRequest } from "./base-request.ts";

describe("mapBaseRevisionToBaseRequest", () => {
  it("asks for no base when no base revision is given", () => {
    const request = mapBaseRevisionToBaseRequest({ baseRevision: undefined });

    expect(request).toEqual({ kind: "none" });
  });

  it("asks for the commit a base revision names, keeping its text as given", () => {
    const request = mapBaseRevisionToBaseRequest({ baseRevision: "origin/main" });

    expect(request).toEqual({ kind: "commit", revision: "origin/main" });
  });
});
