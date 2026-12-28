import { assert, describe, expect, it } from "vitest";

import { engineFailureSchema } from "./engine-failure-schema.ts";

describe("engineFailureSchema", () => {
  it.each([
    { kind: "engine-missing", engine: "eslint" },
    { kind: "check-missing", address: "loop-keyword#loops", engine: "walker" },
    {
      kind: "engine-invalid",
      engine: "walker",
      fault: {
        kind: "module-refused",
        fields: [
          { kind: "field-refused", path: ["namedChecksRunner"], refusal: { kind: "missing" } },
        ],
      },
    },
    {
      kind: "engine-failed",
      engine: "eslint",
      failures: [{ kind: "tool-failed", detail: { kind: "unconverted", text: "ESLint exited 2" } }],
    },
  ])("reads $kind back as it was written", (failure) => {
    const parsed = engineFailureSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });

  it("refuses an engine Hone does not run", () => {
    const failure = { kind: "engine-missing", engine: "jslint" };

    const parsed = engineFailureSchema.safeParse(failure);

    assert(!parsed.success);
    expect(parsed.error.issues).toEqual([
      {
        code: "invalid_value",
        values: ["walker", "eslint", "oxlint", "review"],
        path: ["engine"],
        message: expect.any(String),
      },
    ]);
  });
});
