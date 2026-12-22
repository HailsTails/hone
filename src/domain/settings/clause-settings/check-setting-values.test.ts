import { describe, expect, it } from "vitest";

import { createCheckSettingValue, readCheckSettingValue } from "./check-setting-values.ts";

describe("createCheckSettingValue", () => {
  it("keeps a list of text as a text list", () => {
    const request = { name: "machinePackages", kind: "text-list", value: ["pg", "redis"] } as const;

    const created = createCheckSettingValue(request);

    expect(created).toEqual({
      outcome: "ok",
      value: { kind: "text-list", value: ["pg", "redis"] },
    });
  });

  it("compiles a list of patterns into regular expressions", () => {
    const request = {
      name: "trackerPatterns",
      kind: "pattern-list",
      value: ["^\\(OPS-\\d+\\)$", "^\\(\\S+\\)$"],
    } as const;

    const created = createCheckSettingValue(request);

    expect(created).toEqual({
      outcome: "ok",
      value: { kind: "pattern-list", value: [/^\(OPS-\d+\)$/, /^\(\S+\)$/] },
    });
  });

  it("keeps a value setting as written", () => {
    const request = { name: "mode", kind: "value", value: { strict: true } } as const;

    const created = createCheckSettingValue(request);

    expect(created).toEqual({ outcome: "ok", value: { kind: "value", value: { strict: true } } });
  });

  it.each([
    { name: "text that is not a list", kind: "text-list", given: "pg" },
    { name: "a list holding a number", kind: "text-list", given: ["pg", 3] },
    { name: "a list holding empty text", kind: "text-list", given: [""] },
    { name: "patterns that are not a list", kind: "pattern-list", given: "^a$" },
    { name: "a list holding an empty pattern", kind: "pattern-list", given: [""] },
  ] as const)("refuses $name as a list of non-empty text", ({ kind, given }) => {
    const request = { name: "packages", kind, value: given };

    const created = createCheckSettingValue(request);

    expect(created).toEqual({
      outcome: "failed",
      error: { kind: "not-a-text-list", setting: "packages" },
    });
  });

  it("refuses a pattern that does not compile, carrying the engine's reason as its parser's words", () => {
    const request = { name: "trackerPatterns", kind: "pattern-list", value: ["^a$", "("] } as const;

    const created = createCheckSettingValue(request);

    expect(created).toEqual({
      outcome: "failed",
      error: {
        kind: "not-a-pattern",
        setting: "trackerPatterns",
        entry: "(",
        engine: {
          kind: "parser-text",
          parser: "regular-expression",
          text: expect.stringContaining("("),
        },
      },
    });
  });
});

describe("readCheckSettingValue", () => {
  it("reads the value of a setting of the kind asked for", () => {
    const setting = { kind: "pattern-list", value: [/^a$/] } as const;

    const read = readCheckSettingValue({ setting, kind: "pattern-list" });

    expect(read).toEqual([/^a$/]);
  });

  it.each([
    { setting: { kind: "text-list", value: ["^a$"] }, kind: "pattern-list" },
    { setting: { kind: "pattern-list", value: [/^a$/] }, kind: "value" },
    { setting: { kind: "value", value: ["^a$"] }, kind: "text-list" },
  ] as const)(
    "reads nothing from a $setting.kind setting asked for as $kind",
    ({ setting, kind }) => {
      const request = { setting, kind };

      const read = readCheckSettingValue(request);

      expect(read).toBeUndefined();
    },
  );
});
