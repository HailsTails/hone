import { describe, expect, it } from "vitest";

import type { CheckBinding } from "../../../../domain/runner/check-binding.ts";
import type { CheckHit } from "../../../../domain/runner/check-observations.ts";
import { FIRST_EDITION } from "../../../content-files/edition.ts";
import { repoPathSchema } from "../../../hone-records-folder/repo-path.ts";
import { createHitsInSourceOrder } from "./hit-order.ts";

describe("createHitsInSourceOrder", () => {
  it("orders hits by line, then column, then the order of their checks", () => {
    const first: CheckBinding = {
      address: "example#first",
      ruleSet: "hone",
      engine: "walker",
      anchor: { kind: "file" },
      pieceRoot: "/install/piece",
      settingValues: {},
      edition: FIRST_EDITION,
      settings: { module: "check.ts" },
    };
    const second: CheckBinding = { ...first, address: "example#second" };
    const file = repoPathSchema.parse("src/a.ts");
    const lateInLine: CheckHit = {
      check: "example#first",
      file,
      anchor: { line: 1, column: 9 },
      snippet: "late",
    };
    const secondCheck: CheckHit = {
      check: "example#second",
      file,
      anchor: { line: 1, column: 0 },
      snippet: "start",
    };
    const firstCheck: CheckHit = { ...secondCheck, check: "example#first" };
    const nextLine: CheckHit = { ...firstCheck, anchor: { line: 2, column: 0 } };

    const ordered = createHitsInSourceOrder({
      bindings: [first, second],
      hits: [nextLine, lateInLine, secondCheck, firstCheck],
    });

    expect(ordered).toEqual([firstCheck, secondCheck, lateInLine, nextLine]);
  });
});
