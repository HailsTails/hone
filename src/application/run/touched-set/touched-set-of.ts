import type { PlacedRecord } from "../../../domain/records/hone-records/hone-record.ts";
import type { RenamedSinceBase } from "../../../domain/repository/renamed-path.ts";
import type { TouchedSet } from "../../../domain/repository/touched-set.ts";
import type { BaseReads } from "../../ports/base-reads.ts";
import { createForfeitureTouchedSet } from "./forfeiture-touched-set.ts";
import type { TouchedScope } from "./touched-scope.ts";

const NOTHING_TOUCHED: TouchedSet = { measured: "yes", paths: new Set() };

const holdsDebt = (request: {
  readonly records: readonly PlacedRecord[];
}): "holds-debt" | "holds-none" =>
  request.records.some((placed) => placed.record.kind === "debt") ? "holds-debt" : "holds-none";

export const createTouchedSet = (request: {
  readonly scope: TouchedScope;
  readonly records: readonly PlacedRecord[];
  readonly changes: BaseReads["changes"];
  readonly comparability: BaseReads["comparability"];
  readonly renamed: RenamedSinceBase;
}): TouchedSet => {
  const { scope } = request;
  if (scope.forfeiture === "elsewhere") {
    return { measured: "elsewhere" };
  }
  if (
    scope.forfeiture === "this-run" &&
    scope.measuring === "when-debt-held" &&
    holdsDebt(request) === "holds-none"
  ) {
    return NOTHING_TOUCHED;
  }
  return createForfeitureTouchedSet({
    scope,
    changes: request.changes,
    comparability: request.comparability,
    renamed: request.renamed,
  });
};
