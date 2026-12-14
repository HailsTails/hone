import { checkAddressOf } from "../../language-layer/check-address.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { TouchedSet } from "../../repository/touched-set.ts";
import { ownedNameText } from "../../rule-set/rule-set-identity.ts";
import { type CheckTotal, mapTotalToStanding } from "../answering/check-totals.ts";
import {
  type DebtForfeiture,
  mapTouchedSetToDebtForfeiture,
} from "../answering/debt-forfeiture.ts";
import type {
  Debt,
  PlacedRecord,
  RefusedRecord,
  WrittenCount,
} from "../hone-records/hone-record.ts";
import {
  type DebtOrigin,
  type DebtSite,
  inSiteOrder,
  type OwnedSitePlace,
  type SitePlace,
  siteAddressText,
  type UnprojectedDebtSite,
} from "./debt-sites.ts";
import type { UnrecordableBecause, UnrecordableSite } from "./unrecordable-site.ts";

export type DebtEffect =
  | (WrittenCount & { readonly effect: "recorded" })
  | { readonly effect: "already-recorded"; readonly heldIn: RepoPath }
  | { readonly effect: "left"; readonly under: RepoPath }
  | { readonly effect: "touched"; readonly of: DebtOrigin }
  | ({ readonly effect: "nested-configuration" } & UnprojectedDebtSite)
  | { readonly effect: "unrecordable"; readonly because: UnrecordableBecause };

export type DecidedDebtEffect = Exclude<DebtEffect, { readonly effect: "unrecordable" }>;

export type DebtOutcome =
  | (OwnedSitePlace & DecidedDebtEffect)
  | (SitePlace & Extract<DebtEffect, { readonly effect: "unrecordable" }>);

export type DebtEffectsRequest = {
  readonly sites: readonly DebtSite[];
  readonly unrecordable: readonly UnrecordableSite[];
  readonly records: readonly PlacedRecord[];
  readonly refused: readonly RefusedRecord[];
  readonly leave: readonly RepoPath[];
  readonly touched: TouchedSet;
  readonly changed: ReadonlySet<RepoPath>;
  readonly totals: readonly CheckTotal[];
};

type HeldDebt = { readonly place: PlacedRecord["place"]; readonly debt: Debt };

type HeldByFile = ReadonlyMap<RepoPath, ReadonlyMap<string, HeldDebt>>;

export const debtAddressOf = (request: { readonly debt: Debt }): string =>
  ownedNameText({
    ruleSet: request.debt.symptom.ruleSet,
    name:
      request.debt.reach.reaches === "one-check"
        ? checkAddressOf({ check: request.debt.reach.check })
        : request.debt.symptom.name,
  });

const mapRecordsToHeldDebts = (
  request: Pick<DebtEffectsRequest, "records" | "refused">,
): readonly HeldDebt[] =>
  [
    ...request.records,
    ...request.refused.flatMap(({ place, written }) =>
      written === undefined ? [] : [{ place, record: written }],
    ),
  ].flatMap((placed) =>
    placed.record.kind === "debt" ? [{ place: placed.place, debt: placed.record }] : [],
  );

const firstByAddress = (request: {
  readonly held: readonly HeldDebt[];
}): ReadonlyMap<string, HeldDebt> =>
  new Map(
    request.held
      .toReversed()
      .map((candidate) => [debtAddressOf({ debt: candidate.debt }), candidate]),
  );

const heldByFileOf = (request: { readonly held: readonly HeldDebt[] }): HeldByFile =>
  new Map(
    [...Map.groupBy(request.held, (candidate) => candidate.debt.file)].map(([file, held]) => [
      file,
      firstByAddress({ held }),
    ]),
  );

const leavingPath = (request: {
  readonly file: RepoPath;
  readonly leave: readonly RepoPath[];
}): RepoPath | undefined =>
  request.leave.find((path) => request.file === path || request.file.startsWith(`${path}/`));

const mapSiteToForfeiture = (request: {
  readonly site: DebtSite;
  readonly rest: Pick<DebtEffectsRequest, "touched" | "changed" | "totals">;
}): DebtForfeiture => {
  const { site, rest } = request;
  if (rest.touched.measured !== "pinned-ancestor") {
    return mapTouchedSetToDebtForfeiture({ touched: rest.touched, file: site.file });
  }
  if (!rest.changed.has(site.file)) return "keeps";
  const total = rest.totals.find(({ check }) => check === siteAddressText({ site }));
  return total !== undefined && mapTotalToStanding(total).standing === "within"
    ? "keeps"
    : "forfeits";
};

const createEffect = (request: {
  readonly site: DebtSite;
  readonly held: HeldByFile;
  readonly rest: Omit<DebtEffectsRequest, "sites" | "unrecordable" | "records" | "refused">;
}): DecidedDebtEffect => {
  const { site, held, rest } = request;
  const heldHere = held.get(site.file)?.get(siteAddressText({ site }));
  if (heldHere !== undefined) {
    return { effect: "already-recorded", heldIn: heldHere.place.file };
  }
  const under = leavingPath({ file: site.file, leave: rest.leave });
  if (under !== undefined) {
    return { effect: "left", under };
  }
  if (site.unprojected !== undefined) {
    return { effect: "nested-configuration", ...site.unprojected };
  }
  if (mapSiteToForfeiture({ site, rest }) === "forfeits") {
    return { effect: "touched", of: site.origin };
  }
  return {
    effect: "recorded",
    findings: site.findings,
  };
};

export const debtOutcomesOf = (request: DebtEffectsRequest): readonly DebtOutcome[] => {
  const held = heldByFileOf({ held: mapRecordsToHeldDebts(request) });
  const decided = request.sites.map((site): DebtOutcome => ({
    ruleSet: site.ruleSet,
    address: site.address,
    file: site.file,
    ...createEffect({ site, held, rest: request }),
  }));
  const undecided = request.unrecordable.map((site): DebtOutcome => ({
    address: site.address,
    file: site.file,
    effect: "unrecordable",
    because: site.because,
  }));
  return inSiteOrder({ sites: [...decided, ...undecided] });
};
