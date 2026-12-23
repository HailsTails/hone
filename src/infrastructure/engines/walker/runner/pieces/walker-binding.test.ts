import { assert, describe, expect, it } from "vitest";

import { TOOL_RULE_SET } from "../../../../../domain/rule-set/clause-address.ts";
import { createEdition } from "../../../../../domain/rule-set/create-edition.ts";
import { createWalkerBinding, mapWalkerBindingToEscape } from "./walker-binding.ts";
import { walkerPieceSettingsSchema } from "./walker-check-schema.ts";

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

  it("refuses settings its piece declares wrongly, with the schema's detail", () => {
    const firstEdition = createEdition("1");
    assert(firstEdition.outcome === "ok");
    const settings = { module: "../outside.ts" };
    const refused = walkerPieceSettingsSchema.safeParse(settings);
    assert(!refused.success);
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

    const walkerBinding = createWalkerBinding({ binding });

    expect(walkerBinding).toStrictEqual({ outcome: "failed", error: refused.error.message });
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
