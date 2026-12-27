import type { Result } from "../../result.ts";
import type { CarriedStanding, RecordRefusal } from "./hone-record.ts";

export type FoundAtBase = "same-entry" | "unmapped-same" | "different";

export type CarriedAtBase =
  | { readonly measured: "no" }
  | { readonly measured: "yes"; readonly found: FoundAtBase };

export const mapBaseToCarriedStanding = (
  atBase: CarriedAtBase,
): Result<CarriedStanding, readonly RecordRefusal[]> => {
  if (atBase.measured === "no") {
    return { outcome: "ok", value: { judgement: "unjudged", cause: "base-not-measured" } };
  }
  switch (atBase.found) {
    case "same-entry":
      return { outcome: "ok", value: { judgement: "established" } };
    case "unmapped-same":
      return { outcome: "ok", value: { judgement: "unjudged", cause: "base-entry-unmapped" } };
    case "different":
      return { outcome: "failed", error: [{ kind: "carried-changed-since-base" }] };
  }
};
