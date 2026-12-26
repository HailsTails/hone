import { describe, expect, it } from "vitest";

import {
  CHECK_INLINE_REACHES,
  DIRECTIVE_EXTENTS,
} from "../../../../domain/runner/check-observations.ts";
import { UNREADABLE_SCRIPT_FORMS } from "../../../../domain/runner/runner-result-types.ts";
import { checkHitSchema, checkNativeExceptionSchema } from "./check-wire.ts";

describe("named runner messages", () => {
  it.each(["remedy", "specifics", "alsoWrittenIn"])(
    "omits an explicitly undefined %s from a finding",
    (field) => {
      const finding = {
        check: "rebinding#test-body",
        file: "src/a.test.ts",
        anchor: { line: 1, column: 0 },
        snippet: "let value = 1",
      };

      const parsed = checkHitSchema.safeParse({ ...finding, [field]: undefined });

      expect(parsed).toStrictEqual({ success: true, data: finding });
    },
  );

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

  it("holds the other files a finding names as also writing it", () => {
    const finding = {
      check: "duplicate-decision#regular-expression-restated",
      file: "src/import/rows.ts",
      anchor: { line: 1, column: 15 },
      snippet: "/^\\d+$/u",
      specifics: { pattern: "/^\\d+$/u" },
      alsoWrittenIn: { files: ["src/export/rows.ts", "src/sync/rows.ts"], more: 4 },
    };

    const parsed = checkHitSchema.safeParse(finding);

    expect(parsed).toEqual({ success: true, data: finding });
  });

  it("refuses an empty list of other files", () => {
    const finding = {
      check: "duplicate-decision#regular-expression-restated",
      file: "src/import/rows.ts",
      anchor: { line: 1, column: 15 },
      snippet: "/^\\d+$/u",
      specifics: { pattern: "/^\\d+$/u" },
      alsoWrittenIn: { files: [], more: 0 },
    };

    const parsed = checkHitSchema.safeParse(finding);

    expect(parsed.success).toBe(false);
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
