import {
  type CheckAddressText,
  mapCheckToAddressText,
} from "../../language-layer/check-address-text.ts";
import type { CheckEngines, HeldCheck, RuleContent } from "../../language-layer/rule-content.ts";
import type {
  ReportedParty,
  ReportedValues,
  Specific,
  ReportedSpecifics,
} from "../../language-layer/specifics.ts";
import {
  type Check,
  type CheckAddress,
  mapCheckToAddress,
  mapSymptomToAuthorisation,
  type Recipe,
  type SymptomAddress,
} from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { sameOwnedName } from "../../rule-set/rule-set-identity.ts";
import type { AnsweredFile } from "../../runner/checks-run-report.ts";
import type {
  AuthorisedBinding,
  BoundValues,
  Deviation,
  HoneRecord,
  OutsideParty,
  RecordReach,
} from "./hone-record.ts";
import { banStandingOf, dependencyOf } from "./outside-dependency.ts";

export type Site<Held extends Check = Check> = {
  readonly check: Held;
  readonly file: RepoPath;
  readonly specifics: ReportedSpecifics;
};

export type ResolvedSite = Site & { readonly recipes: readonly Recipe[] };

export type RecipeChecks = Pick<CheckEngines<HeldCheck<"recipes">>, "checks">;

export const createResolvedSite = (request: {
  readonly site: Site<HeldCheck<"recipes">>;
}): ResolvedSite => ({ ...request.site, recipes: request.site.check.heldSymptom.recipes });

export type Holding = "holds" | "does-not-hold";

const everyHolds = (request: { readonly holdings: readonly Holding[] }): Holding =>
  request.holdings.every((holding) => holding === "holds") ? "holds" : "does-not-hold";

const sameName = (request: { readonly left: string; readonly right: string }): Holding =>
  request.left === request.right ? "holds" : "does-not-hold";

const sameSymptom = (request: {
  readonly left: SymptomAddress;
  readonly right: SymptomAddress;
}): Holding => (sameOwnedName(request) === "same" ? "holds" : "does-not-hold");

const reachesCheck = (request: {
  readonly reach: RecordReach;
  readonly check: CheckAddress;
}): Holding => {
  const { reach, check } = request;
  switch (reach.reaches) {
    case "whole-symptom":
      return "holds";
    case "one-check":
      return sameName({ left: check.name, right: reach.check.name });
    case "unknown-check":
      return "does-not-hold";
  }
};

const reachesSymptom = (request: {
  readonly symptom: SymptomAddress;
  readonly reach: RecordReach;
  readonly check: CheckAddress;
}): Holding =>
  everyHolds({
    holdings: [
      sameSymptom({ left: request.symptom, right: request.check.symptom }),
      reachesCheck({ reach: request.reach, check: request.check }),
    ],
  });

const recipeAmong = (request: {
  readonly record: Deviation;
  readonly recipes: readonly Recipe[];
}): Holding =>
  request.recipes.some(
    (recipe) => sameOwnedName({ left: recipe, right: request.record.recipe }) === "same",
  )
    ? "holds"
    : "does-not-hold";

const checksOfRecipe = (request: RecipeChecks & { readonly record: Deviation }): readonly Check[] =>
  request.checks.filter(
    (check) =>
      recipeAmong({ record: request.record, recipes: check.heldSymptom.recipes }) === "holds",
  );

const mapCheckToPartyListing = (request: {
  readonly check: Pick<Check, "findingSpecifics">;
}): Holding =>
  request.check.findingSpecifics.includes("outside-party") ? "holds" : "does-not-hold";

type Answerable = {
  readonly content: Pick<RuleContent, "symptom" | "catalogue">;
};

const mapSiteToBanHolding = (request: Answerable & { readonly site: Site }): Holding => {
  const specifier = request.site.specifics["outside-party"];
  if (specifier === undefined) {
    return mapCheckToPartyListing({ check: request.site.check }) === "holds"
      ? "does-not-hold"
      : "holds";
  }
  return banStandingOf({
    namedBans: request.content.catalogue.namedBans,
    dependency: typeof specifier === "string" ? dependencyOf({ specifier }) : specifier.dependency,
  }) === "banned"
    ? "does-not-hold"
    : "holds";
};

const mapSpecifierToHolding = (request: {
  readonly party: OutsideParty;
  readonly specifier: ReportedParty;
}): Holding => {
  const { party } = request;
  const specifier =
    typeof request.specifier === "string" ? request.specifier : request.specifier.dependency;
  switch (party.kind) {
    case "package":
      return sameName({ left: dependencyOf({ specifier }), right: party.dependency });
    case "scheme-module":
      return typeof request.specifier !== "string" && party.specifier === `node:${specifier}`
        ? "holds"
        : sameName({ left: specifier, right: party.specifier });
    case "scheme":
      return specifier.startsWith(party.scheme) ? "holds" : "does-not-hold";
  }
};

type SpecificMatches = {
  readonly [Bound in Specific]: (request: {
    readonly bound: BoundValues<OutsideParty>[Bound];
    readonly reported: ReportedValues[Bound];
  }) => Holding;
};

const SPECIFIC_MATCHES: SpecificMatches = {
  "outside-party": ({ bound, reported }) =>
    mapSpecifierToHolding({ party: bound, specifier: reported }),
  "target-type": ({ bound, reported }) => sameName({ left: bound, right: reported }),
  "flagged-name": ({ bound, reported }) => (bound.includes(reported) ? "holds" : "does-not-hold"),
  pattern: ({ bound, reported }) => (bound === reported ? "holds" : "does-not-hold"),
  "referenced-from": ({ bound, reported }) => (bound === reported ? "holds" : "does-not-hold"),
};

const mapSpecificToHolding = <Bound extends Specific>(request: {
  readonly specific: Bound;
  readonly binding: AuthorisedBinding;
  readonly site: Site;
}): Holding => {
  const bound = request.binding[request.specific];
  const reported = request.site.specifics[request.specific];
  if (bound === undefined || reported === undefined) {
    return bound === reported ? "holds" : "does-not-hold";
  }
  return SPECIFIC_MATCHES[request.specific]({ bound, reported });
};

const mapSiteToBoundSpecifics = (
  request: Pick<Answerable, "content"> & { readonly site: Pick<Site, "check"> },
): readonly Specific[] => {
  const symptom = request.content.symptom(request.site.check.symptom);
  if (symptom.outcome === "failed") return [];
  const authorisation = mapSymptomToAuthorisation({ symptom: symptom.value });
  return authorisation.authorised === "binds" ? authorisation.specifics : [];
};

const bindingHolds = (
  request: Pick<Answerable, "content"> & {
    readonly binding: AuthorisedBinding;
    readonly site: Site;
  },
): Holding =>
  everyHolds({
    holdings: mapSiteToBoundSpecifics(request).map((specific) =>
      mapSpecificToHolding({ ...request, specific }),
    ),
  });

export type ReachedPlace = { readonly check: CheckAddress; readonly file: RepoPath };

const checksReachedBy = (
  request: RecipeChecks & { readonly record: HoneRecord },
): readonly Check[] => {
  const { record, checks } = request;
  switch (record.kind) {
    case "debt":
    case "authorised-location":
      return checks.filter(
        (check) =>
          reachesSymptom({ symptom: record.symptom, reach: record.reach, check }) === "holds",
      );
    case "deviation":
      return checksOfRecipe({ record, checks });
    case "dependency-record":
      return [];
  }
};

const mapRecordToFile = (request: { readonly record: HoneRecord }): RepoPath | undefined => {
  const { record } = request;
  switch (record.kind) {
    case "debt":
    case "authorised-location":
    case "deviation":
      return record.file;
    case "dependency-record":
      return undefined;
  }
};

export const listReachedPlaces = (
  request: RecipeChecks & { readonly record: HoneRecord },
): readonly ReachedPlace[] => {
  const file = mapRecordToFile(request);
  return file === undefined
    ? []
    : checksReachedBy(request).map((check) => ({ check: mapCheckToAddress({ check }), file }));
};

const mapReachToAnsweredFiles = (request: {
  readonly symptom: SymptomAddress;
  readonly reach: RecordReach;
  readonly file: RepoPath;
}): readonly AnsweredFile[] => {
  const { symptom, reach, file } = request;
  switch (reach.reaches) {
    case "whole-symptom":
      return [{ ruleSet: symptom.ruleSet, symptom: symptom.name, file }];
    case "one-check":
      return [{ ruleSet: symptom.ruleSet, symptom: symptom.name, check: reach.check.name, file }];
    case "unknown-check":
      return [];
  }
};

export const mapRecordToAnsweredFiles = (request: {
  readonly record: HoneRecord;
}): readonly AnsweredFile[] => {
  const { record } = request;
  switch (record.kind) {
    case "debt":
      return mapReachToAnsweredFiles(record);
    case "authorised-location":
      return Object.values(record.holding.binding).length === 0
        ? mapReachToAnsweredFiles(record)
        : [];
    case "deviation":
    case "dependency-record":
      return [];
  }
};

const sitedAt = (request: {
  readonly record: HoneRecord;
  readonly site: ResolvedSite;
}): Holding => {
  const { record, site } = request;
  switch (record.kind) {
    case "debt":
    case "authorised-location":
      return everyHolds({
        holdings: [
          reachesSymptom({ symptom: record.symptom, reach: record.reach, check: site.check }),
          sameName({ left: record.file, right: site.file }),
        ],
      });
    case "deviation":
      return everyHolds({
        holdings: [
          sameName({ left: record.file, right: site.file }),
          recipeAmong({ record, recipes: site.recipes }),
        ],
      });
    case "dependency-record":
      return "does-not-hold";
  }
};

const partyHolds = (
  request: Answerable & { readonly record: HoneRecord; readonly site: Site },
): Holding => {
  const { record } = request;
  switch (record.kind) {
    case "debt":
    case "dependency-record":
      return "holds";
    case "authorised-location":
      return bindingHolds({
        binding: record.holding.binding,
        site: request.site,
        content: request.content,
      });
    case "deviation":
      return mapSiteToBanHolding(request);
  }
};

export const mapSiteToLackingSpecifics = (
  request: Answerable & { readonly record: HoneRecord; readonly site: ResolvedSite },
): readonly Specific[] => {
  const { record, site } = request;
  if (record.kind !== "authorised-location" || sitedAt(request) === "does-not-hold") return [];
  return mapSiteToBoundSpecifics(request).filter(
    (specific) =>
      site.specifics[specific] !== undefined && record.holding.binding[specific] === undefined,
  );
};

export type UnreportedSpecific = {
  readonly specific: Specific;
  readonly check: CheckAddressText;
};

export const mapSiteToUnreportedSpecifics = (
  request: Answerable & { readonly record: HoneRecord; readonly site: ResolvedSite },
): readonly UnreportedSpecific[] => {
  const { record, site } = request;
  if (record.kind !== "authorised-location" || sitedAt(request) === "does-not-hold") return [];
  return mapSiteToBoundSpecifics(request)
    .filter(
      (specific) =>
        site.check.findingSpecifics.includes(specific) &&
        site.specifics[specific] === undefined &&
        record.holding.binding[specific] !== undefined,
    )
    .map((specific) => ({ specific, check: mapCheckToAddressText({ check: site.check }) }));
};

export const holdsAt = (
  request: Answerable & { readonly record: HoneRecord; readonly site: ResolvedSite },
): Holding => everyHolds({ holdings: [sitedAt(request), partyHolds(request)] });
