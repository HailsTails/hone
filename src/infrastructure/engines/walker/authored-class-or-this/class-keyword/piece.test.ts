import { describe, expect, it } from "vitest";

import { walkerPieceSettingsSchema } from "../../runner/pieces/walker-check-schema.ts";
import piece from "./piece.json" with { type: "json" };

describe("class keyword walker declaration", () => {
  it("holds keyword anchoring and names the walker module", () => {
    const settings = walkerPieceSettingsSchema.safeParse(piece.settings);

    expect({ anchor: piece.anchor, settings }).toEqual({
      anchor: { kind: "keyword", keyword: "class" },
      settings: { success: true, data: { module: "class-syntax.ts" } },
    });
  });
});
