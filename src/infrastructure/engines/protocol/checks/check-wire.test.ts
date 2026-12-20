import { describe, expect, it } from "vitest";

import {
  CHECK_INLINE_REACHES,
  DIRECTIVE_EXTENTS,
} from "../../../../domain/runner/check-observations.ts";
import { UNREADABLE_SCRIPT_FORMS } from "../../../../domain/runner/runner-result-types.ts";
import { checkBindingSchema, checkHitSchema, checkNativeExceptionSchema } from "./check-wire.ts";

const TEAM_BINDING = {
  address: "rebinding#test-body",
  engine: "walker",
  anchor: { kind: "file" },
  pieceRoot: "/install/piece",
  settings: {},
  checkSettings: {},
  edition: "1",
};

describe("named runner messages", () => {
  it("holds an edition and effective settings on the named binding", () => {
    const binding = {
      address: "rebinding#test-body",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/piece",
      settings: { module: "test-body-logic.ts" },
      checkSettings: { limit: 3 },
      edition: "2",
    };

    const parsed = checkBindingSchema.safeParse(binding);

    expect(parsed).toEqual({ success: true, data: binding });
  });

  it("holds the edition from which the binding's findings report each specific", () => {
    const binding = {
      ...TEAM_BINDING,
      ruleSet: "hone",
      findingSpecificsFrom: { "target-type": "2" },
    };

    const parsed = checkBindingSchema.safeParse(binding);

    expect(parsed).toEqual({ success: true, data: binding });
  });

  it("refuses a specific edition for a specific Hone does not name", () => {
    const binding = {
      ...TEAM_BINDING,
      ruleSet: "hone",
      findingSpecificsFrom: { "row-shape": "2" },
    };

    const parsed = checkBindingSchema.safeParse(binding);

    expect(parsed.success).toBe(false);
  });

  it("reads a named binding owned by a team's rule set", () => {
    const binding = { ...TEAM_BINDING, ruleSet: { name: "acme" } };

    const parsed = checkBindingSchema.safeParse(binding);

    expect(parsed).toEqual({ success: true, data: binding });
  });

  it.each<unknown>([undefined, "acme"])("refuses a named binding owned by %j", (ruleSet) => {
    const binding = { ...TEAM_BINDING, ruleSet };

    const parsed = checkBindingSchema.safeParse(binding);

    expect(parsed.success).toBe(false);
  });

  it("holds the conventions a binding's check reads", () => {
    const binding = { ...TEAM_BINDING, ruleSet: "hone", conventions: ["layers"] };

    const parsed = checkBindingSchema.safeParse(binding);

    expect(parsed).toEqual({ success: true, data: binding });
  });

  it("refuses a binding that reads a convention Hone does not declare", () => {
    const binding = { ...TEAM_BINDING, ruleSet: "hone", conventions: ["contexts"] };

    const parsed = checkBindingSchema.safeParse(binding);

    expect(parsed.success).toBe(false);
  });

  it("holds the scope a binding's check declares", () => {
    const binding = { ...TEAM_BINDING, ruleSet: "hone", scope: "unit-tests" };

    const parsed = checkBindingSchema.safeParse(binding);

    expect(parsed).toEqual({ success: true, data: binding });
  });

  it("refuses a binding whose scope Hone does not declare", () => {
    const binding = { ...TEAM_BINDING, ruleSet: "hone", scope: "fixtures" };

    const parsed = checkBindingSchema.safeParse(binding);

    expect(parsed.success).toBe(false);
  });

  it("holds a finding by check and file", () => {
    const finding = {
      check: "rebinding#test-body",
      file: "src/a.test.ts",
      anchor: { line: 1, column: 0 },
      snippet: "let value = 1",
    };

    const parsed = checkHitSchema.safeParse(finding);

    expect(parsed).toEqual({ success: true, data: finding });
  });

  it("holds the specifics a finding reports", () => {
    const finding = {
      check: "claimed-type#unlisted-cast-site",
      file: "src/rows.ts",
      anchor: { line: 3, column: 2 },
      snippet: "rows as ReadonlyArray<RowShape>",
      specifics: { "target-type": "ReadonlyArray<RowShape>" },
    };

    const parsed = checkHitSchema.safeParse(finding);

    expect(parsed).toEqual({ success: true, data: finding });
  });

  it("refuses a legacy clause address on a named finding", () => {
    const finding = {
      check: "rebinding#test-body",
      file: "src/a.test.ts",
      anchor: { line: 1, column: 0 },
      snippet: "let value = 1",
      clause: { ruleSet: "hone", discipline: "CD-27", clause: "test-body-logic" },
    };

    const parsed = checkHitSchema.safeParse(finding);

    expect(parsed.success).toBe(false);
  });

  it("reads an inline exception that does not say how far it reaches as reaching the end of its file", () => {
    const exception = {
      kind: "inline-disable",
      check: "rebinding#test-body",
      file: "src/a.test.ts",
      line: 1,
      text: "disabled",
      reach: "one-check",
    };

    const parsed = checkNativeExceptionSchema.safeParse(exception);

    expect(parsed).toEqual({ success: true, data: { ...exception, extent: "to-end-of-file" } });
  });

  it("holds an inline exception by named check", () => {
    const exception = {
      kind: "inline-disable",
      check: "rebinding#test-body",
      file: "src/a.test.ts",
      line: 1,
      text: "disabled",
      reach: "one-check",
      extent: "to-end-of-file",
    };

    const parsed = checkNativeExceptionSchema.safeParse(exception);

    expect(parsed).toEqual({ success: true, data: exception });
  });

  it.each(DIRECTIVE_EXTENTS)("holds an inline exception whose extent is %s", (extent) => {
    const exception = {
      kind: "inline-disable",
      check: "rebinding#test-body",
      file: "src/a.test.ts",
      line: 1,
      text: "disabled",
      reach: "one-check",
      extent,
    };

    const parsed = checkNativeExceptionSchema.safeParse(exception);

    expect(parsed).toEqual({ success: true, data: exception });
  });

  it.each(CHECK_INLINE_REACHES)("holds an inline exception whose reach is %s", (reach) => {
    const exception = {
      kind: "inline-disable",
      check: "rebinding#test-body",
      file: "src/a.test.ts",
      line: 1,
      text: "disabled",
      reach,
      extent: "lines",
    };

    const parsed = checkNativeExceptionSchema.safeParse(exception);

    expect(parsed).toEqual({ success: true, data: exception });
  });

  it.each(UNREADABLE_SCRIPT_FORMS)(
    "holds a command-line option whose script is unreadable as %s",
    (form) => {
      const exception = {
        kind: "command-line-option",
        check: "rebinding#test-body",
        location: "package.json",
        script: "lint",
        option: "--fix",
        cause: { kind: "unreadable-form", command: "eslint", form },
      };

      const parsed = checkNativeExceptionSchema.safeParse(exception);

      expect(parsed).toEqual({ success: true, data: exception });
    },
  );
});
