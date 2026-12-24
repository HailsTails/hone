import { describe, expect, it } from "vitest";

import { mapBuiltEditionsToShipped } from "./shipped-editions.ts";

describe("mapBuiltEditionsToShipped", () => {
  it("gives the edition 3 naming rule under the editions Hone declares", () => {
    const shipped = mapBuiltEditionsToShipped({
      editions: { "3": { rules: { "name-off-its-casing#naming-convention": "naming" } } },
    });

    expect(shipped).toStrictEqual({
      outcome: "ok",
      value: { "3": { rules: { "name-off-its-casing#naming-convention": "naming" } } },
    });
  });

  it("refuses a built edition the declaration does not hold, naming every built rule", () => {
    const shipped = mapBuiltEditionsToShipped({
      editions: {
        "3": { rules: { "name-off-its-casing#naming-convention": "naming" } },
        "4": { rules: { "long-function#function-length": "length" } },
      },
    });

    expect(shipped).toStrictEqual({
      outcome: "failed",
      error:
        "the pieces map editions Hone's editions export does not declare: name-off-its-casing#naming-convention at edition 3, long-function#function-length at edition 4",
    });
  });

  it("refuses built editions that lack the declared naming rule", () => {
    const shipped = mapBuiltEditionsToShipped({
      editions: { "3": { rules: { "long-function#function-length": "length" } } },
    });

    expect(shipped).toStrictEqual({
      outcome: "failed",
      error:
        "the pieces map editions Hone's editions export does not declare: long-function#function-length at edition 3",
    });
  });
});
