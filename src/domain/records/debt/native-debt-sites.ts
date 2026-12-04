import type { AttributedCheckException, NamedGovernedRun } from "../../finding/governance.ts";
import type { CheckEngines } from "../../language-layer/rule-content.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { nativeSitesOf } from "../answering/answering.ts";
import type { FindingCounts } from "../answering/finding-counts.ts";
import { type DebtSite, debtSiteOf, inSiteOrder } from "./debt-sites.ts";
import type { UnrecordableBecause, UnrecordableSite } from "./unrecordable-site.ts";

export type NativeDebtSites = {
  readonly recordable: readonly DebtSite[];
  readonly unrecordable: readonly UnrecordableSite[];
};

type ExceptionRequest = { readonly exception: AttributedCheckException };

const placeOf = (request: ExceptionRequest): RepoPath => {
  const { exception } = request;
  return exception.kind === "command-line-option" ? exception.location : exception.file;
};

const becauseOf = (request: ExceptionRequest): UnrecordableBecause => {
  const { exception } = request;
  return exception.kind === "command-line-option"
    ? { kind: exception.kind, cause: exception.cause }
    : { kind: exception.kind };
};

const unrecordableOf = (request: ExceptionRequest): UnrecordableSite => ({
  address: request.exception.check,
  file: placeOf(request),
  because: becauseOf(request),
});

const sitesOf = (
  request: ExceptionRequest & {
    readonly runs: readonly NamedGovernedRun[];
    readonly engines: CheckEngines;
    readonly counts: FindingCounts;
  },
): NativeDebtSites => {
  const { exception, engines } = request;
  const run = request.runs.find((candidate) => candidate.mechanism === exception.mechanism);
  if (exception.kind === "config-override" || run === undefined) {
    return { recordable: [], unrecordable: [unrecordableOf({ exception })] };
  }
  const sites = nativeSitesOf({ exception, run, engines });
  return sites.length === 0
    ? { recordable: [], unrecordable: [unrecordableOf({ exception })] }
    : {
        recordable: sites.map((site) =>
          debtSiteOf({ site, origin: "native-exception", counts: request.counts, run }),
        ),
        unrecordable: [],
      };
};

export const nativeDebtSitesOf = (request: {
  readonly engines: CheckEngines;
  readonly unrecorded: readonly AttributedCheckException[];
  readonly runs: readonly NamedGovernedRun[];
  readonly counts: FindingCounts;
}): NativeDebtSites => {
  const classified = request.unrecorded.map((exception) => sitesOf({ ...request, exception }));
  return {
    recordable: inSiteOrder({ sites: classified.flatMap((entry) => entry.recordable) }),
    unrecordable: inSiteOrder({ sites: classified.flatMap((entry) => entry.unrecordable) }),
  };
};
