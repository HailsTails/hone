import { describe, expect, it } from "vitest";

import {
  settingKindUndeclaredSchema,
  settingKindUnknownSchema,
  settingUndeclaredSchema,
} from "./setting-read-failure-schema.ts";

describe("settingUndeclaredSchema", () => {
  it("reads the failure back with its check, setting and kind", () => {
    const failure = {
      kind: "setting-undeclared",
      pieceRoot: "/team/no-let",
      check: "team-let#let",
      settingKind: "value",
      setting: "banned",
    };

    const parsed = settingUndeclaredSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });
});

describe("settingKindUndeclaredSchema", () => {
  it("reads the failure back with its check, setting and kind", () => {
    const failure = {
      kind: "setting-kind-undeclared",
      pieceRoot: "/team/no-let",
      check: "team-let#let",
      settingKind: "pattern-list",
      setting: "banned",
    };

    const parsed = settingKindUndeclaredSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });
});

describe("settingKindUnknownSchema", () => {
  it("reads the failure back with its check and setting", () => {
    const failure = {
      kind: "setting-kind-unknown",
      pieceRoot: "/team/no-let",
      check: "team-let#let",
      setting: "banned",
    };

    const parsed = settingKindUnknownSchema.safeParse(failure);

    expect(parsed).toEqual({ success: true, data: failure });
  });
});
