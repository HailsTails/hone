import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { TOOL_RULE_SET } from "../../../../../domain/rule-set/rule-set-facts.ts";
import { createWalkerBinding, mapWalkerBindingToEscape } from "./walker-binding.ts";

const TYPE_NOCHECK = "@ts-nocheck";

describe("createWalkerBinding", () => {
  it("keeps the binding with the settings its piece declares, read once", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding = {
      address: "claimed-type#unlisted-cast-site",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/claimed-type/unlisted-cast-site",
      settings: { module: "piece.ts", escapingDirectives: [TYPE_NOCHECK] },
      settingValues: {},
      edition: firstEdition.value,
    } as const;

    const walkerBinding = createWalkerBinding({ binding });

    expect(walkerBinding).toStrictEqual({
      outcome: "ok",
      value: { binding, settings: { module: "piece.ts", escapingDirectives: [TYPE_NOCHECK] } },
    });
  });

  it("refuses settings its piece declares wrongly, naming each refused field", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding = {
      address: "claimed-type#unlisted-cast-site",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/claimed-type/unlisted-cast-site",
      settings: { module: "../outside.ts" },
      settingValues: {},
      edition: firstEdition.value,
    } as const;

    const walkerBinding = createWalkerBinding({ binding });

    expect(walkerBinding).toStrictEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["module"],
          refusal: { kind: "text-misformed", form: "piece-module" },
        },
      ],
    });
  });

  it("refuses escaping directives on a piece that reads types", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding = {
      address: "claimed-type#unlisted-cast-site",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/claimed-type/unlisted-cast-site",
      settings: { module: "piece.ts", types: "read", escapingDirectives: [TYPE_NOCHECK] },
      settingValues: {},
      edition: firstEdition.value,
    } as const;

    const walkerBinding = createWalkerBinding({ binding });

    expect(walkerBinding).toStrictEqual({
      outcome: "failed",
      error: [
        {
          kind: "field-refused",
          path: ["escapingDirectives"],
          refusal: { kind: "left-out-when-types-read" },
        },
      ],
    });
  });

  it("keeps a piece that reads types and lists no escaping directives", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding = {
      address: "claimed-type#unlisted-cast-site",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/claimed-type/unlisted-cast-site",
      settings: { module: "piece.ts", types: "read", escapingDirectives: [] },
      settingValues: {},
      edition: firstEdition.value,
    } as const;

    const walkerBinding = createWalkerBinding({ binding });

    expect(walkerBinding).toStrictEqual({
      outcome: "ok",
      value: { binding, settings: { module: "piece.ts", types: "read", escapingDirectives: [] } },
    });
  });
});

describe("mapWalkerBindingToEscape", () => {
  it.each([
    {
      declared: "the directives it declares",
      settings: { module: "piece.ts", escapingDirectives: [TYPE_NOCHECK] },
      directives: [TYPE_NOCHECK],
    },
    { declared: "no directive", settings: { module: "piece.ts" }, directives: [] },
  ] as const)("escapes its check by $declared", ({ settings, directives }) => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const binding = {
      address: "claimed-type#unlisted-cast-site",
      ruleSet: TOOL_RULE_SET,
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/walker/claimed-type/unlisted-cast-site",
      settings,
      settingValues: {},
      edition: firstEdition.value,
    } as const;

    const escape = mapWalkerBindingToEscape({ walkerBinding: { binding, settings } });

    expect(escape).toStrictEqual({ check: "claimed-type#unlisted-cast-site", directives });
  });
});
