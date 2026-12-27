import { compareCodeUnits } from "../../code-unit-order.ts";
import type { CheckFinding, NamedGovernedRun } from "../../finding/governance.ts";
import { mapCheckToAddressText } from "../../language-layer/check-address-text.ts";
import type { CheckEngines } from "../../language-layer/rule-content.ts";
import { exclusionOf } from "../../repository/exclusion.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { EngineId } from "../../rule-set/identifier-types.ts";
import type { RuleSetIdentity } from "../../rule-set/rule-set-identity-types.ts";
import { ownedNameText } from "../../rule-set/rule-set-identity.ts";
import type { ScriptOptionCause } from "../../runner/runner-result-types.ts";
import type { UnprojectedFolderReport } from "../../runner/unprojected-folder.ts";
import { findingSitesOf } from "../answering/answering.ts";
import { type FindingCounts, mapPlacesToFindingCount } from "../answering/finding-counts.ts";
import type { WrittenCount } from "../hone-records/hone-record.ts";
import type { Site } from "../hone-records/record-reach.ts";
import type { UnrecordableBecause, UnrecordableSite } from "./unrecordable-site.ts";

export type DebtOrigin = "finding" | "native-exception";

export type SitePlace = { readonly address: string; readonly file: RepoPath };

export type OwnedSitePlace = SitePlace & { readonly ruleSet: RuleSetIdentity };

export type UnprojectedDebtSite = UnprojectedFolderReport & {
  readonly engine: EngineId;
};

export type DebtSite = OwnedSitePlace &
  WrittenCount & {
    readonly origin: DebtOrigin;
    readonly unprojected?: UnprojectedDebtSite;
  };

export type SiteCounts = {
  readonly counts: FindingCounts;
};

type FindingDebtSites = {
  readonly recordable: readonly DebtSite[];
  readonly unrecordable: readonly UnrecordableSite[];
};

export const siteAddressText = (request: { readonly site: SitePlace | OwnedSitePlace }): string =>
  "ruleSet" in request.site
    ? ownedNameText({ ruleSet: request.site.ruleSet, name: request.site.address })
    : request.site.address;

const addressOf = (request: { readonly site: Site }): string =>
  mapCheckToAddressText({ check: request.site.check });

const mapCauseToKeyParts = (cause: ScriptOptionCause): readonly string[] => {
  switch (cause.kind) {
    case "weakens-run":
      return [cause.kind];
    case "after-another-command":
      return [cause.kind, cause.command, cause.invocation];
    case "wrapped":
      return [cause.kind, cause.command, cause.wrapper];
    case "unreadable":
      return [cause.kind, cause.command];
    case "unreadable-form":
      return [cause.kind, cause.command, cause.form];
  }
};

const mapBecauseToKeyParts = (because: UnrecordableBecause): readonly string[] =>
  because.kind === "command-line-option"
    ? [because.kind, ...mapCauseToKeyParts(because.cause)]
    : [because.kind];

const siteKey = (request: { readonly site: SitePlace | UnrecordableSite }): string => {
  const { site } = request;
  return [
    site.file,
    siteAddressText({ site }),
    ...("because" in site ? mapBecauseToKeyParts(site.because) : []),
  ].join("\n");
};

export const inSiteOrder = <Placed extends SitePlace>(request: {
  readonly sites: readonly Placed[];
}): readonly Placed[] => {
  const distinct = [...new Map(request.sites.map((site) => [siteKey({ site }), site])).values()];
  return distinct.toSorted((left, right) =>
    compareCodeUnits({
      left: siteKey({ site: left }),
      right: siteKey({ site: right }),
    }),
  );
};

const mapSiteToFindingCount = (request: {
  readonly site: Site;
  readonly counts: FindingCounts;
}): number => {
  const { site } = request;
  return mapPlacesToFindingCount({
    counts: request.counts,
    places: [{ check: mapCheckToAddressText({ check: site.check }), file: site.file }],
  });
};

export const createDebtSite = (
  request: SiteCounts & {
    readonly site: Site;
    readonly origin: DebtOrigin;
    readonly run: NamedGovernedRun;
  },
): DebtSite => {
  const { site, run } = request;
  const outside = run.unprojectedFolders.find(
    ({ folder }) => exclusionOf({ path: site.file, excluded: [folder] }) === "excluded",
  );
  return {
    ruleSet: site.check.symptom.ruleSet,
    address: addressOf(request),
    file: site.file,
    origin: request.origin,
    findings: mapSiteToFindingCount(request),
    ...(outside === undefined ? {} : { unprojected: { ...outside, engine: run.engine } }),
  };
};

export const sitesOfFinding = (request: {
  readonly engines: CheckEngines;
  readonly finding: CheckFinding;
}): readonly Site[] => findingSitesOf(request);

const mapFindingToDebtSites = (
  request: SiteCounts & {
    readonly engines: CheckEngines;
    readonly finding: CheckFinding;
    readonly runs: readonly NamedGovernedRun[];
  },
): FindingDebtSites => {
  const { finding, runs } = request;
  const sites = sitesOfFinding(request);
  const place = { address: finding.check, file: finding.file };
  if (sites.length === 0) {
    return { recordable: [], unrecordable: [{ ...place, because: { kind: "no-check" } }] };
  }
  const run = runs.find(({ engine }) => engine === finding.engine);
  if (run === undefined) {
    return { recordable: [], unrecordable: [{ ...place, because: { kind: "no-run" } }] };
  }
  return {
    recordable: sites.map((site) => createDebtSite({ ...request, site, origin: "finding", run })),
    unrecordable: [],
  };
};

export const createDebtSites = (
  request: SiteCounts & {
    readonly engines: CheckEngines;
    readonly findings: readonly CheckFinding[];
    readonly runs: readonly NamedGovernedRun[];
  },
): FindingDebtSites => {
  const classified = request.findings.map((finding) =>
    mapFindingToDebtSites({ ...request, finding }),
  );
  return {
    recordable: inSiteOrder({ sites: classified.flatMap((entry) => entry.recordable) }),
    unrecordable: inSiteOrder({ sites: classified.flatMap(({ unrecordable }) => unrecordable) }),
  };
};
