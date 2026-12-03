import { describe, expect, it } from "vitest";

import { engineFailureSchema } from "./engine-failure-schema.ts";

describe("engineFailureSchema", () => {
  it.each([
    { kind: "engine-missing", engine: "eslint" },
    { kind: "engine-invalid", engine: "walker", detail: "no runner export" },
    {
      kind: "engine-failed",
      engine: "eslint",
      failure: { kind: "tool-failed", detail: "ESLint exited 2" },
    },
  ])("reads $kind back as it was written", (failure) => {
    const parsed = engineFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses an engine Hone does not run", () => {
    const failure = { kind: "engine-missing", engine: "jslint" };

    const parsed = engineFailureSchema.safeParse(failure);

    expect(parsed).toMatchObject({ success: false });
  });
});
