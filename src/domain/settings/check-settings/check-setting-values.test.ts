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

  it("reads each located pattern as outside the repository, or at the path it names", () => {
    const request = {
      name: "trackerPatterns",
      kind: "located-pattern-list",
      value: ["^\\(OPS-\\d+\\)$", { pattern: "^\\(spec-(\\d+)\\)$", path: "specs/$1.md" }],
    } as const;

    const created = createCheckSettingValue(request);

    expect(created).toEqual({
      outcome: "ok",
      value: {
        kind: "located-pattern-list",
        value: [
          { place: "outside", pattern: /^\(OPS-\d+\)$/ },
          { place: "repository", pattern: /^\(spec-(\d+)\)$/, path: "specs/$1.md" },
        ],
      },
    });
  });

  it("refuses located patterns that are not a list, giving what was written", () => {
    const request = {
      name: "trackerPatterns",
      kind: "located-pattern-list",
      value: { pattern: "^a$", path: "specs/7.md" },
    } as const;

    const created = createCheckSettingValue(request);

    expect(created).toEqual({
      outcome: "failed",
      error: {
        kind: "not-a-located-pattern-list",
        setting: "trackerPatterns",
        given: { pattern: "^a$", path: "specs/7.md" },
      },
    });
  });

  it.each([
    { name: "a number", entry: 3 },
    { name: "empty text", entry: "" },
    { name: "null", entry: null },
    { name: "a list", entry: ["^a$", "specs/7.md"] },
    { name: "a pattern with no path", entry: { pattern: "^a$" } },
    { name: "a path with no pattern", entry: { path: "specs/7.md" } },
    { name: "an empty pattern", entry: { pattern: "", path: "specs/7.md" } },
    { name: "a pattern that is not text", entry: { pattern: 3, path: "specs/7.md" } },
    { name: "a path that is not text", entry: { pattern: "^a$", path: 7 } },
    { name: "a path outside the repository", entry: { pattern: "^a$", path: "../specs/7.md" } },
    { name: "an unknown field", entry: { pattern: "^a$", path: "specs/7.md", flags: "i" } },
  ])("refuses $name among located patterns, giving the entry", ({ entry }) => {
    const request = {
      name: "trackerPatterns",
      kind: "located-pattern-list",
      value: ["^b$", entry],
    } as const;

    const created = createCheckSettingValue(request);

    expect(created).toEqual({
      outcome: "failed",
      error: { kind: "not-a-located-pattern-list", setting: "trackerPatterns", given: entry },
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

  it.each([
    { kind: "pattern-list", given: ["^a$", "("] },
    { kind: "located-pattern-list", given: ["^a$", "("] },
    { kind: "located-pattern-list", given: [{ pattern: "(", path: "specs/7.md" }] },
  ] as const)(
    "refuses $given as a $kind, carrying the engine's reason as its parser's words",
    ({ kind, given }) => {
      const request = { name: "trackerPatterns", kind, value: given };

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
    },
  );
});

describe("readCheckSettingValue", () => {
  it("reads the value of a setting of the kind asked for", () => {
    const setting = { kind: "pattern-list", value: [/^a$/] } as const;

    const read = readCheckSettingValue({ setting, kind: "pattern-list" });

    expect(read).toEqual([/^a$/]);
  });

  it("reads the located patterns of a located pattern setting", () => {
    const trackers = [{ place: "outside", pattern: /^b$/ }] as const;

    const read = readCheckSettingValue({
      setting: { kind: "located-pattern-list", value: trackers },
      kind: "located-pattern-list",
    });

    expect(read).toBe(trackers);
  });

  it.each([
    { setting: { kind: "pattern-list", value: [/^a$/] }, kind: "located-pattern-list" },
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
