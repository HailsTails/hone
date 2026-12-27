import { describe, expect, it } from "vitest";

import { clauseUndeclaredSchema } from "./clause-undeclared-schema.ts";

describe("clauseUndeclaredSchema", () => {
  it("reads a clause its discipline doesn't declare back with the discipline", () => {
    const refusal = { kind: "clause-undeclared", discipline: "CD-14" };

    const parsed = clauseUndeclaredSchema.safeParse(refusal);

    expect(parsed).toEqual({ success: true, data: refusal });
  });

  it("refuses one that names no discipline", () => {
    const refusal = { kind: "clause-undeclared" };

    const parsed = clauseUndeclaredSchema.safeParse(refusal);

    expect(parsed.success).toBe(false);
  });
});
