import { describe, expect, it } from "vitest";

import type { PieceDeclarationFault } from "../../../../domain/rule-set/piece-declaration-fault.ts";
import { pieceDeclarationFaultSchema } from "./piece-declaration-fault-schema.ts";

describe("pieceDeclarationFaultSchema", () => {
  it.each<PieceDeclarationFault>([
    {
      kind: "piece-declaration-refused",
      check: "ambient-randomness#direct-call",
      fields: [
        {
          kind: "field-refused",
          path: ["settings", "reuses"],
          refusal: { kind: "setting-held-by-implementation" },
        },
      ],
    },
    { kind: "implementation-missing" },
    { kind: "implementation-held-elsewhere" },
    { kind: "team-module-shared" },
  ])("reads a piece declaration fault of $kind back with its data", (fault) => {
    const parsed = pieceDeclarationFaultSchema.safeParse(fault);

    expect(parsed).toEqual({ success: true, data: fault });
  });
});
