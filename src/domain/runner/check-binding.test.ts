import { assert, describe, expect, it } from "vitest";

import { createEdition } from "../rule-set/create-edition.ts";
import { bindCheck } from "./check-binding.ts";

describe("bindCheck", () => {
  it("supplies Hone's own parameter-count options to the selected lint engine", () => {
    const edition = createEdition("1");
    assert(edition.outcome === "ok");

    const binding = bindCheck({
      address: "positional-parameters#parameter-count",
      ruleSet: "hone",
      engine: "oxlint",
      anchor: { kind: "file" },
      pieceRoot: "/install/parameter-count",
      settings: { rule: "eslint/max-params" },
      checkSettings: {},
      edition: edition.value,
    });

    expect(binding).toMatchObject({
      checkOptions: { kind: "parameter-count", maximumSlots: 2, voidReceiver: "count" },
    });
  });
});
