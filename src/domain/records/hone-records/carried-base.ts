import type { Result } from "../../result.ts";
import type { CarriedStanding, RecordRefusal } from "./hone-record.ts";

export type CarriedBaseMatch =
  | "not-measured"
  | "same-record"
  | "unmapped-entry"
  | "different-record";

export const judgeCarriedBase = (
  match: CarriedBaseMatch,
): Result<CarriedStanding, readonly RecordRefusal[]> => {
  switch (match) {
    case "not-measured":
      return { outcome: "ok", value: { judgement: "unjudged", cause: "base-not-measured" } };
    case "same-record":
      return { outcome: "ok", value: { judgement: "established" } };
    case "unmapped-entry":
      return { outcome: "ok", value: { judgement: "unjudged", cause: "base-entry-unmapped" } };
    case "different-record":
      return { outcome: "failed", error: [{ kind: "carried-changed-since-base" }] };
  }
};
