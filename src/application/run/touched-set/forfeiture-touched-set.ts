import type { RenamedSinceBase } from "../../../domain/repository/renamed-path.ts";
import { type TouchedSet, withoutPureMoves } from "../../../domain/repository/touched-set.ts";
import type { GitPort } from "../../ports/git-port.ts";
import { type BaseComparability, readBaseComparability } from "./base-comparability.ts";
import { type ChangeMeasurement, computeTouchedSet } from "./touched-set.ts";

type TouchedRequest = ChangeMeasurement & {
  readonly renamed: RenamedSinceBase;
  readonly git: Pick<GitPort, "changedSince" | "textInBase">;
};

const touchedBeyondPureMoves = (request: TouchedRequest): TouchedSet => {
  const touched = computeTouchedSet(request);
  if (touched.measured === "no") {
    return touched;
  }
  const comparability: BaseComparability =
    touched.measured === "pinned-ancestor" ? { comparable: "yes" } : readBaseComparability(request);
  if (comparability.comparable === "no") {
    return comparability.touched;
  }
  return request.renamed.measured === "no"
    ? { measured: "no", base: request.renamed.base }
    : withoutPureMoves({ touched, renamed: request.renamed.renamed });
};

export const touchedSetUnder = (
  request: Omit<TouchedRequest, "baseScope"> & {
    readonly baseScope: TouchedRequest["baseScope"] | "elsewhere";
  },
): TouchedSet => {
  const { baseScope } = request;
  return baseScope === "elsewhere"
    ? { measured: "elsewhere" }
    : touchedBeyondPureMoves({ ...request, baseScope });
};
