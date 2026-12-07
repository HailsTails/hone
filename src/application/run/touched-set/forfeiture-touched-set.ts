import type { RenamedSinceBase } from "../../../domain/repository/renamed-path.ts";
import {
  type TouchedSet,
  createTouchedSetWithoutPureMoves,
} from "../../../domain/repository/touched-set.ts";
import type { BaseComparability, ChangesSinceBase } from "../../ports/base-reads.ts";
import type { TouchedScope } from "./touched-scope.ts";

type MeasuredScope = Exclude<TouchedScope, { readonly forfeiture: "elsewhere" }>;

type MeasuredChanges = Extract<ChangesSinceBase, { readonly measured: "yes" }>;

const mapChangesToTouched = (request: {
  readonly scope: MeasuredScope;
  readonly changed: MeasuredChanges;
}): TouchedSet => {
  const { changed } = request;
  return request.scope.forfeiture === "no-new-findings"
    ? {
        measured: "pinned-ancestor",
        paths: changed.paths,
        landingRevision: changed.landingRevision,
      }
    : { measured: "yes", paths: changed.paths };
};

type TouchedRequest = {
  readonly scope: MeasuredScope;
  readonly changes: () => ChangesSinceBase;
  readonly comparability: () => BaseComparability;
  readonly renamed: RenamedSinceBase;
};

export const createForfeitureTouchedSet = (request: TouchedRequest): TouchedSet => {
  const { scope, renamed } = request;
  const changed = request.changes();
  if (changed.measured === "no") {
    return changed;
  }
  const comparability: BaseComparability =
    scope.forfeiture === "no-new-findings" ? { comparable: "yes" } : request.comparability();
  if (comparability.comparable === "no") {
    return comparability.touched;
  }
  return renamed.measured === "no"
    ? { measured: "no", base: renamed.base }
    : createTouchedSetWithoutPureMoves({
        touched: mapChangesToTouched({ scope, changed }),
        renamed: renamed.renamed,
      });
};
