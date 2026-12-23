import { describe, expect, it } from "vitest";

import type { PieceDeclarationFault } from "../../../domain/rule-set/piece-declaration-fault.ts";
import { mapFailureToText } from "./failure-fields-table.ts";
import { PIECE_DECLARATION_FAULT_FIELDS } from "./piece-declaration-fault-fields.ts";

describe("PIECE_DECLARATION_FAULT_FIELDS", () => {
  it("gives the check whose declaration is refused, then each refused field on its own line", () => {
    const fault: PieceDeclarationFault = {
      kind: "piece-declaration-refused",
      check: "ambient-randomness#direct-call",
      fields: [
        {
          kind: "field-refused",
          path: ["editions", 1],
          refusal: { kind: "entry-out-of-order", previous: "2" },
        },
        { kind: "field-refused", path: [], refusal: { kind: "missing" } },
      ],
    };

    const text = mapFailureToText({
      table: PIECE_DECLARATION_FAULT_FIELDS,
      wording: { failure: fault },
    });

    expect(text).toMatch(
      /\bambient-randomness#direct-call\b[^\n]*✖ editions\.1 [^\n]*\b2\b[^\n]*\n✖ the declaration\b/u,
    );
  });

  it.each<PieceDeclarationFault>([
    { kind: "implementation-missing" },
    { kind: "implementation-held-elsewhere" },
    { kind: "team-module-shared" },
  ])("gives $kind a sentence", (fault) => {
    const text = mapFailureToText({
      table: PIECE_DECLARATION_FAULT_FIELDS,
      wording: { failure: fault },
    });

    expect(text).toMatch(/^\S.*\S$/u);
  });
});
