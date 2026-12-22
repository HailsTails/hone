import { describe, expect, it } from "vitest";

import { createRefusedKeys } from "./field-refused.ts";

describe("createRefusedKeys", () => {
  it("refuses each key at its own path below the object that holds it, in order", () => {
    const refused = createRefusedKeys({ path: ["clauses", 0], keys: ["why", "by"] });

    expect(refused).toEqual([
      { kind: "field-refused", path: ["clauses", 0, "why"], refusal: { kind: "key-not-allowed" } },
      { kind: "field-refused", path: ["clauses", 0, "by"], refusal: { kind: "key-not-allowed" } },
    ]);
  });
});
