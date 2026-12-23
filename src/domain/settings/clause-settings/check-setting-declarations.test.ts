import { describe, expect, it } from "vitest";

import {
  createCheckSettingDeclarations,
  createDefaultCheckSettings,
  mapCheckSettingDeclarationsToAuthored,
} from "./check-setting-declarations.ts";

describe("createCheckSettingDeclarations", () => {
  it("parses each default as the kind its declaration states", () => {
    const request = {
      declared: {
        machinePackages: { kind: "text-list", default: ["pg"] },
        trackerPatterns: { kind: "pattern-list", default: ["^\\(\\S+\\)$"] },
      },
      implementation: {},
    } as const;

    const created = createCheckSettingDeclarations(request);

    expect(created).toEqual({
      outcome: "ok",
      value: {
        machinePackages: {
          declared: { kind: "text-list", default: ["pg"] },
          default: { kind: "text-list", value: ["pg"] },
        },
        trackerPatterns: {
          declared: { kind: "pattern-list", default: ["^\\(\\S+\\)$"] },
          default: { kind: "pattern-list", value: [/^\(\S+\)$/] },
        },
      },
    });
  });

  it("takes the kind the implementation declares when the piece states none", () => {
    const request = {
      declared: { trackerPatterns: { default: ["^\\(TEAM-\\d+\\)$"] } },
      implementation: { trackerPatterns: { kind: "pattern-list", default: [] } },
    } as const;

    const created = createCheckSettingDeclarations(request);

    expect(created).toEqual({
      outcome: "ok",
      value: {
        trackerPatterns: {
          declared: { default: ["^\\(TEAM-\\d+\\)$"] },
          default: { kind: "pattern-list", value: [/^\(TEAM-\d+\)$/] },
        },
      },
    });
  });

  it("keeps a setting no one states a kind for as a value with its choices", () => {
    const request = {
      declared: { mode: { default: "strict", choices: ["strict", "loose"] } },
      implementation: {},
    } as const;

    const created = createCheckSettingDeclarations(request);

    expect(created).toEqual({
      outcome: "ok",
      value: {
        mode: {
          declared: { default: "strict", choices: ["strict", "loose"] },
          default: { kind: "value", value: "strict" },
        },
      },
    });
  });

  it("refuses a kind other than the implementation declares", () => {
    const request = {
      declared: { trackerPatterns: { kind: "text-list", default: [] } },
      implementation: { trackerPatterns: { kind: "pattern-list", default: [] } },
    } as const;

    const created = createCheckSettingDeclarations(request);

    expect(created).toEqual({
      outcome: "failed",
      error: {
        kind: "kind-disagrees",
        setting: "trackerPatterns",
        declared: "text-list",
        implementation: "pattern-list",
      },
    });
  });

  it("refuses choices on a list setting", () => {
    const request = {
      declared: { owners: { kind: "text-list", default: ["a"], choices: [["a"], ["b"]] } },
      implementation: {},
    } as const;

    const created = createCheckSettingDeclarations(request);

    expect(created).toEqual({
      outcome: "failed",
      error: { kind: "choices-on-a-list", setting: "owners", settingKind: "text-list" },
    });
  });

  it("refuses a default that is not of its kind", () => {
    const request = {
      declared: { trackerPatterns: { kind: "pattern-list", default: ["("] } },
      implementation: {},
    } as const;

    const created = createCheckSettingDeclarations(request);

    expect(created).toEqual({
      outcome: "failed",
      error: {
        kind: "default-refused",
        refusal: {
          kind: "not-a-pattern",
          setting: "trackerPatterns",
          entry: "(",
          engine: { kind: "parser-text", parser: "regular-expression", text: expect.any(String) },
        },
      },
    });
  });
});

describe("createDefaultCheckSettings", () => {
  it("gives each declared setting its parsed default", () => {
    const declarations = {
      owners: {
        declared: { kind: "text-list", default: ["platform"] },
        default: { kind: "text-list", value: ["platform"] },
      },
      mode: { declared: { default: "strict" }, default: { kind: "value", value: "strict" } },
    } as const;

    const defaults = createDefaultCheckSettings({ declarations });

    expect(defaults).toEqual({
      owners: { kind: "text-list", value: ["platform"] },
      mode: { kind: "value", value: "strict" },
    });
  });
});

describe("mapCheckSettingDeclarationsToAuthored", () => {
  it("gives back each declaration as its piece wrote it", () => {
    const declarations = {
      trackerPatterns: {
        declared: { kind: "pattern-list", default: ["https?://\\S+"] },
        default: { kind: "pattern-list", value: [/https?:\/\/\S+/] },
      },
    } as const;

    const authored = mapCheckSettingDeclarationsToAuthored({ declarations });

    expect(authored).toEqual({
      trackerPatterns: { kind: "pattern-list", default: ["https?://\\S+"] },
    });
  });
});
