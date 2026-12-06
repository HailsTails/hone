import { gatheredOutcomes } from "../../gathered-outcomes.ts";
import {
  mapAddressToSymptom,
  type RuleContent,
  type SymptomUnheld,
} from "../../language-layer/rule-content.ts";
import {
  type ReportedSpecifics,
  SPECIFICS,
  type Specific,
} from "../../language-layer/specifics.ts";
import {
  type Check,
  mapSymptomToAddress,
  mapSymptomToAuthorisation,
  type Recipe,
  type SymptomAddress,
  type SymptomCatalogue,
} from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { Result } from "../../result.ts";
import { sameOwnedName } from "../../rule-set/rule-set-identity.ts";
import type {
  AuthorisedBinding,
  BoundValues,
  Deviation,
  HoneRecord,
  OutsideParty,
  RecordReach,
} from "../hone-records/hone-record.ts";
import { banStandingOf, dependencyOf } from "./outside-dependency.ts";

export type FoundCheck =
  | { readonly found: "check"; readonly check: Check }
  | { readonly found: "none" };

export type Site = {
  readonly symptom: SymptomAddress;
  readonly check: FoundCheck;
  readonly file: RepoPath;
  readonly specifics: ReportedSpecifics;
};

export type ResolvedSite = Site & { readonly recipes: readonly Recipe[] };

type RecipeContent = { readonly content: Pick<RuleContent<"recipes">, "symptoms"> };

export const createResolvedSite = (
  request: RecipeContent & { readonly site: Site },
): Result<ResolvedSite, SymptomUnheld> => {
  const symptom = mapAddressToSymptom({ content: request.content, symptom: request.site.symptom });
  return symptom.outcome === "failed"
    ? symptom
    : { outcome: "ok", value: { ...request.site, recipes: symptom.value.recipes } };
};

export type Holding = "holds" | "does-not-hold";

const everyHolds = (request: { readonly holdings: readonly Holding[] }): Holding =>
  request.holdings.every((holding) => holding === "holds") ? "holds" : "does-not-hold";

const sameName = (request: { readonly left: string; readonly right: string }): Holding =>
  request.left === request.right ? "holds" : "does-not-hold";

const sameSymptom = (request: {
  readonly left: SymptomAddress;
  readonly right: SymptomAddress;
}): Holding => (sameOwnedName(request) === "same" ? "holds" : "does-not-hold");

type ReachedChecks =
  | { readonly reached: "every-check" }
  | { readonly reached: "one-check"; readonly name: string }
  | { readonly reached: "no-check" };

const mapReachToReachedChecks = (request: { readonly reach: RecordReach }): ReachedChecks => {
  const { reach } = request;
  switch (reach.reaches) {
    case "whole-symptom":
      return { reached: "every-check" };
    case "one-check":
      return { reached: "one-check", name: reach.check.name };
    case "unknown-check":
      return { reached: "no-check" };
  }
};

const reachesCheck = (request: {
  readonly reach: RecordReach;
  readonly check: FoundCheck;
}): Holding => {
  const { check } = request;
  const reached = mapReachToReachedChecks(request);
  switch (reached.reached) {
    case "every-check":
      return "holds";
    case "one-check":
      return check.found === "check"
        ? sameName({ left: check.check.name, right: reached.name })
        : "does-not-hold";
    case "no-check":
      return "does-not-hold";
  }
};

const reachesSymptom = (request: {
  readonly symptom: SymptomAddress;
  readonly reach: RecordReach;
  readonly site: Pick<Site, "symptom" | "check">;
}): Holding =>
  everyHolds({
    holdings: [
      sameSymptom({ left: request.symptom, right: request.site.symptom }),
      reachesCheck({ reach: request.reach, check: request.site.check }),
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

const checksOfRecipe = (
  request: RecipeContent & { readonly record: Deviation; readonly checks: readonly Check[] },
): Result<readonly Check[], SymptomUnheld> =>
  gatheredOutcomes({
    outcomes: request.checks.map((check): Result<readonly Check[], SymptomUnheld> => {
      const symptom = mapAddressToSymptom({ content: request.content, symptom: check.symptom });
      if (symptom.outcome === "failed") return symptom;
      return {
        outcome: "ok",
        value:
          recipeAmong({ record: request.record, recipes: symptom.value.recipes }) === "holds"
            ? [check]
            : [],
      };
    }),
  });

const mapCheckToPartyListing = (request: { readonly check: FoundCheck }): Holding =>
  request.check.found === "check" && request.check.check.findingSpecifics.includes("outside-party")
    ? "holds"
    : "does-not-hold";

const deviationClearOfBans = (request: {
  readonly site: Site;
  readonly catalogue: SymptomCatalogue;
}): Holding => {
  const specifier = request.site.specifics["outside-party"];
  if (specifier === undefined) {
    return mapCheckToPartyListing({ check: request.site.check }) === "holds"
      ? "does-not-hold"
      : "holds";
  }
  return banStandingOf({
    namedBans: request.catalogue.namedBans,
    dependency: dependencyOf({ specifier }),
  }) === "banned"
    ? "does-not-hold"
    : "holds";
};

const partyNamesSpecifier = (request: {
  readonly party: OutsideParty;
  readonly specifier: string;
}): Holding => {
  const { party, specifier } = request;
  switch (party.kind) {
    case "package":
      return sameName({ left: dependencyOf({ specifier }), right: party.dependency });
    case "scheme-module":
      return sameName({ left: specifier, right: party.specifier });
    case "scheme":
      return specifier.startsWith(party.scheme) ? "holds" : "does-not-hold";
  }
};

type SpecificMatches = {
  readonly [Bound in Specific]: (request: {
    readonly bound: BoundValues<OutsideParty>[Bound];
    readonly reported: string;
  }) => Holding;
};

const SPECIFIC_MATCHES: SpecificMatches = {
  "outside-party": ({ bound, reported }) =>
    partyNamesSpecifier({ party: bound, specifier: reported }),
  "target-type": ({ bound, reported }) => sameName({ left: bound, right: reported }),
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

const mapSiteToBoundSpecifics = (request: {
  readonly site: Pick<Site, "symptom">;
  readonly catalogue: SymptomCatalogue;
}): readonly Specific[] => {
  const symptom = request.catalogue.symptoms.find(
    (candidate) =>
      sameOwnedName({
        left: mapSymptomToAddress({ symptom: candidate }),
        right: request.site.symptom,
      }) === "same",
  );
  const authorisation = symptom === undefined ? undefined : mapSymptomToAuthorisation({ symptom });
  return authorisation?.authorised === "binds" ? authorisation.specifics : [];
};

const bindingHolds = (request: {
  readonly binding: AuthorisedBinding;
  readonly site: Site;
  readonly catalogue: SymptomCatalogue;
}): Holding =>
  everyHolds({
    holdings: mapSiteToBoundSpecifics(request).map((specific) =>
      mapSpecificToHolding({ ...request, specific }),
    ),
  });

export type ReachedPlace = { readonly check: Check; readonly file: RepoPath };

const checksReachedBy = (
  request: RecipeContent & {
    readonly record: HoneRecord;
    readonly catalogue: SymptomCatalogue;
  },
): Result<readonly Check[], SymptomUnheld> => {
  const { record, catalogue } = request;
  switch (record.kind) {
    case "debt":
    case "authorised-location":
      return {
        outcome: "ok",
        value: catalogue.checks.filter(
          (check) =>
            reachesSymptom({
              symptom: record.symptom,
              reach: record.reach,
              site: { symptom: check.symptom, check: { found: "check", check } },
            }) === "holds",
        ),
      };
    case "deviation":
      return checksOfRecipe({ content: request.content, record, checks: catalogue.checks });
    case "dependency-record":
      return { outcome: "ok", value: [] };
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

export const placesReachedBy = (
  request: RecipeContent & {
    readonly record: HoneRecord;
    readonly catalogue: SymptomCatalogue;
  },
): Result<readonly ReachedPlace[], SymptomUnheld> => {
  const file = mapRecordToFile(request);
  if (file === undefined) return { outcome: "ok", value: [] };
  const checks = checksReachedBy(request);
  return checks.outcome === "failed"
    ? checks
    : { outcome: "ok", value: checks.value.map((check) => ({ check, file })) };
};

export type FileAnswer = {
  readonly symptom: SymptomAddress;
  readonly check?: string;
  readonly file: RepoPath;
};

const mapReachedChecksToFileAnswers = (request: {
  readonly symptom: SymptomAddress;
  readonly reach: RecordReach;
  readonly file: RepoPath;
}): readonly FileAnswer[] => {
  const { symptom, file } = request;
  const reached = mapReachToReachedChecks(request);
  switch (reached.reached) {
    case "every-check":
      return [{ symptom, file }];
    case "one-check":
      return [{ symptom, check: reached.name, file }];
    case "no-check":
      return [];
  }
};

export const mapRecordToFileAnswers = (request: {
  readonly record: HoneRecord;
}): readonly FileAnswer[] => {
  const { record } = request;
  switch (record.kind) {
    case "debt":
      return mapReachedChecksToFileAnswers(record);
    case "authorised-location":
      return Object.values(record.holding.binding).length === 0
        ? mapReachedChecksToFileAnswers(record)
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
          reachesSymptom({ symptom: record.symptom, reach: record.reach, site }),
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

const partyHolds = (request: {
  readonly record: HoneRecord;
  readonly site: Site;
  readonly catalogue: SymptomCatalogue;
}): Holding => {
  const { record } = request;
  switch (record.kind) {
    case "debt":
    case "dependency-record":
      return "holds";
    case "authorised-location":
      return bindingHolds({
        binding: record.holding.binding,
        site: request.site,
        catalogue: request.catalogue,
      });
    case "deviation":
      return deviationClearOfBans(request);
  }
};

export const mapSiteToLackingSpecifics = (request: {
  readonly record: HoneRecord;
  readonly site: ResolvedSite;
  readonly catalogue: SymptomCatalogue;
}): readonly Specific[] => {
  const { record, site } = request;
  if (record.kind !== "authorised-location" || sitedAt(request) === "does-not-hold") return [];
  return mapSiteToBoundSpecifics(request).filter(
    (specific) =>
      site.specifics[specific] !== undefined && record.holding.binding[specific] === undefined,
  );
};

export const holdsAt = (request: {
  readonly record: HoneRecord;
  readonly site: ResolvedSite;
  readonly catalogue: SymptomCatalogue;
}): Holding => everyHolds({ holdings: [sitedAt(request), partyHolds(request)] });
