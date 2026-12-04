import type { RenamedSinceBase } from "../../../domain/repository/renamed-path.ts";
import { type TouchedSet, withoutPureMoves } from "../../../domain/repository/touched-set.ts";
import type { ChangesSinceBase } from "../../ports/base-reads.ts";
import type { TouchedScope } from "./touched-scope.ts";

const UNVERIFIED_LANDING = "the pinned landing commit could not be verified as an ancestor of HEAD";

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
  readonly renamed: RenamedSinceBase;
};

const measureTouched = (request: TouchedRequest): TouchedSet => {
  const { scope, renamed } = request;
  const changed = request.changes();
  if (changed.measured === "no") {
    return changed;
  }
  return renamed.measured === "no"
    ? { measured: "no", base: renamed.base }
    : withoutPureMoves({
        touched: mapChangesToTouched({ scope, changed }),
        renamed: renamed.renamed,
      });
};

export const touchedSetUnder = (request: TouchedRequest): TouchedSet => {
  const { scope } = request;
  if (scope.forfeiture !== "no-new-findings") {
    return measureTouched(request);
  }
  switch (scope.landing.kind) {
    case "unverified":
      return {
        measured: "no",
        base: {
          state: "git-failed",
          revision: scope.landing.revision,
          gitMessage: UNVERIFIED_LANDING,
        },
      };
    case "verified":
    case "unmeasured":
      return measureTouched(request);
  }
};
