import { assert, describe, expect, it } from "vitest";

import { walkerPieceSettingsSchema } from "./walker-check-schema.ts";

describe("walkerPieceSettingsSchema", () => {
  it.each(["class-syntax.ts", "checks/no-tmp-files.ts", "class-syntax.js"])(
    "accepts the module %j, a path inside the piece folder ending .ts, or .js as a built install ships it",
    (module) => {
      const parsed = walkerPieceSettingsSchema.safeParse({ module });

      expect(parsed).toEqual({ success: true, data: { module } });
    },
  );

  it.each(["../x.ts", "../x.js", "x.mjs", "x"])(
    "refuses the module %j as no piece module",
    (module) => {
      const parsed = walkerPieceSettingsSchema.safeParse({ module });

      assert(!parsed.success);
      const [issue] = parsed.error.issues;

      expect(issue).toEqual({
        code: "invalid_format",
        format: "piece-module",
        path: ["module"],
        message: expect.any(String),
      });
    },
  );

  it("accepts and keeps the type directives a clause declares as escapes of itself", () => {
    const settings = {
      module: "cast-expressions.ts",
      escapingDirectives: ["@ts-expect-" + "error", "@ts-ignore", "@ts-nocheck"],
    };

    const parsed = walkerPieceSettingsSchema.safeParse(settings);

    expect(parsed).toEqual({ success: true, data: settings });
  });

  it("refuses a declared escape the compiler does not honour as one, at that entry", () => {
    const settings = { module: "cast-expressions.ts", escapingDirectives: ["@ts-check"] };

    const parsed = walkerPieceSettingsSchema.safeParse(settings);

    assert(!parsed.success);
    const [issue] = parsed.error.issues;

    expect(issue).toEqual({
      code: "invalid_value",
      values: ["@ts-expect-" + "error", "@ts-ignore", "@ts-nocheck"],
      path: ["escapingDirectives", 0],
      message: expect.any(String),
    });
  });

  it("keeps a piece's word that it reads types", () => {
    const settings = { module: "unread-outcome.ts", types: "read" };

    const parsed = walkerPieceSettingsSchema.safeParse(settings);

    expect(parsed).toEqual({ success: true, data: settings });
  });
});
