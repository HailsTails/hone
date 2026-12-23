import { describe, expect, it } from "vitest";

import { mapSourceCaseFaultsToLines } from "./source-case-fault-fields.ts";

describe("mapSourceCaseFaultsToLines", () => {
  it("gives each fault a line of its own, in order, with the data it carries", () => {
    const lines = mapSourceCaseFaultsToLines({
      faults: [
        { kind: "field-refused", path: ["flag", 3, "source"], refusal: { kind: "missing" } },
        {
          kind: "case-layers-refused",
          sourceCase: "upward",
          fault: { kind: "later-layer-reached", layer: "core", reached: "app" },
        },
      ],
    });

    expect(lines).toMatch(
      /^✖ flag\.3\.source\b[^\n]*\n✖ [^\n]*\bupward\b[^\n]*\bcore\b[^\n]*\bapp\b[^\n]*$/u,
    );
  });

  it("says something for a refusal of the whole file, which has no field to name", () => {
    const lines = mapSourceCaseFaultsToLines({
      faults: [{ kind: "field-refused", path: [], refusal: { kind: "missing" } }],
    });

    expect(lines).toMatch(/^✖ \w/u);
  });
});
