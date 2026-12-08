import { expect, it } from "vitest";

import type { Result } from "../../result.ts";
import { type CarriedBaseMatch, judgeCarriedBase } from "./carried-base.ts";
import type { CarriedStanding, RecordRefusal } from "./hone-record.ts";

it.each<[CarriedBaseMatch, Result<CarriedStanding, readonly RecordRefusal[]>]>([
  ["same-record", { outcome: "ok", value: { judgement: "established" } }],
  ["not-measured", { outcome: "ok", value: { judgement: "unjudged", cause: "base-not-measured" } }],
  [
    "unmapped-entry",
    { outcome: "ok", value: { judgement: "unjudged", cause: "base-entry-unmapped" } },
  ],
  ["different-record", { outcome: "failed", error: [{ kind: "carried-changed-since-base" }] }],
])("judges carried standing for %s", (match, expected) => {
  const standing = judgeCarriedBase(match);

  expect(standing).toEqual(expected);
});
