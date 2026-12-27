import { describe, expect, it, vi } from "vitest";

import { createDeclaredSettings, createDeclaredValue } from "./given-settings.ts";

describe("createDeclaredValue", () => {
  it.each([{ given: "loose" }, { given: "loose", choices: ["strict", "loose"] }] as const)(
    "takes $given among the choices $choices",
    ({ given, ...options }) => {
      const declared = createDeclaredValue({
        setting: "mode",
        given,
        declaration: { default: "strict", ...options },
      });

      expect(declared).toEqual({ outcome: "ok", value: given });
    },
  );

  it.each([
    {
      given: 3,
      refusal: { kind: "setting-of-another-kind", setting: "mode", expected: "string" },
    },
    {
      given: "lax",
      refusal: { kind: "setting-not-a-choice", setting: "mode", choices: ["strict", "loose"] },
    },
  ] as const)("refuses $given with a $refusal.kind refusal", ({ given, refusal }) => {
    const declared = createDeclaredValue({
      setting: "mode",
      given,
      declaration: { default: "strict", choices: ["strict", "loose"] },
    });

    expect(declared).toEqual({ outcome: "failed", error: refusal });
  });
});

describe("createDeclaredSettings", () => {
  it("creates each given setting's value from its own declaration", () => {
    const createValue = vi
      .fn()
      .mockReturnValueOnce({ outcome: "ok", value: "first" })
      .mockReturnValueOnce({ outcome: "ok", value: "second" });

    const settled = createDeclaredSettings({
      given: { mode: "loose", limit: 4 },
      declarations: { limit: "of-limit", mode: "of-mode", unset: "of-unset" },
      createValue,
    });

    expect(settled).toEqual({ outcome: "ok", value: { mode: "first", limit: "second" } });
    expect(createValue.mock.calls).toEqual([
      [{ setting: "mode", given: "loose", declaration: "of-mode" }],
      [{ setting: "limit", given: 4, declaration: "of-limit" }],
    ]);
  });

  it("hands on a value's own refusal", () => {
    const createValue = vi.fn().mockReturnValue({ outcome: "failed", error: "refused" });

    const settled = createDeclaredSettings({
      given: { mode: "loose" },
      declarations: { mode: "of-mode" },
      createValue,
    });

    expect(settled).toEqual({ outcome: "failed", error: "refused" });
  });

  it.each([
    {
      name: "any settings where none is declared",
      given: {},
      declarations: {},
      refusal: { kind: "settings-not-taken" },
    },
    {
      name: "an undeclared setting",
      given: { naming: 1 },
      declarations: { mode: "of-mode", limit: "of-limit" },
      refusal: { kind: "setting-not-taken", setting: "naming", taken: ["mode", "limit"] },
    },
  ] as const)("refuses $name", ({ given, declarations, refusal }) => {
    const settled = createDeclaredSettings({ given, declarations, createValue: vi.fn() });

    expect(settled).toEqual({ outcome: "failed", error: refusal });
  });

  it("refuses an undeclared setting that every object has", () => {
    const settled = createDeclaredSettings({
      given: { toString: 1 },
      declarations: { mode: "of-mode" },
      createValue: vi.fn(),
    });

    expect(settled).toEqual({
      outcome: "failed",
      error: { kind: "setting-not-taken", setting: "toString", taken: ["mode"] },
    });
  });
});
