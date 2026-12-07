import type { HeldCheck } from "../../language-layer/rule-content.ts";
import type { ReportedSpecifics, Specific } from "../../language-layer/specifics.ts";
import {
  type Check,
  mapSymptomToAddress,
  mapSymptomToAuthorisation,
  type Recipe,
  type SymptomAddress,
  type SymptomCatalogue,
} from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import { TOOL_RULE_SET } from "../../rule-set/clause-address.ts";
import { type OwnedName, sameOwnedName } from "../../rule-set/rule-set-identity.ts";
import type { AnsweredFile } from "../../runner/checks-run-report.ts";
import type {
  AuthorisedBinding,
  BoundValues,
  Deviation,
  HoneRecord,
  OutsideParty,
  RecordReach,
} from "../hone-records/hone-record.ts";
import { banStandingOf, dependencyOf } from "./outside-dependency.ts";

export type Site<Held extends Check = Check> = {
  readonly symptom: SymptomAddress;
  readonly check: Held;
  readonly file: RepoPath;
  readonly specifics: ReportedSpecifics;
};

export type ResolvedSite = Site & { readonly recipes: readonly Recipe[] };

type RecipeChecks = { readonly checks: readonly HeldCheck<"recipes">[] };

export const createResolvedSite = (request: {
  readonly site: Site<HeldCheck<"recipes">>;
}): ResolvedSite => ({ ...request.site, recipes: request.site.check.heldSymptom.recipes });

export type Holding = "holds" | "does-not-hold";

const DEPENDENCY_RECORD_RECIPE: OwnedName = { ruleSet: TOOL_RULE_SET, name: "dependency-record" };

export const mapRecipesToDependencyAnswering = (request: {
  readonly recipes: readonly OwnedName[];
}): Holding =>
  request.recipes.some(
    (recipe) => sameOwnedName({ left: recipe, right: DEPENDENCY_RECORD_RECIPE }) === "same",
  )
    ? "holds"
    : "does-not-hold";

export const mapSiteToDependency = (request: {
  readonly site: ResolvedSite;
}): string | undefined => {
  const reported = request.site.specifics["outside-party"];
  return reported === undefined ||
    mapRecipesToDependencyAnswering({ recipes: request.site.recipes }) === "does-not-hold"
    ? undefined
    : dependencyOf({ specifier: reported });
};

const everyHolds = (request: { readonly holdings: readonly Holding[] }): Holding =>
  request.holdings.every((holding) => holding === "holds") ? "holds" : "does-not-hold";

const sameName = (request: { readonly left: string; readonly right: string }): Holding =>
  request.left === request.right ? "holds" : "does-not-hold";

const sameSymptom = (request: {
  readonly left: SymptomAddress;
  readonly right: SymptomAddress;
}): Holding => (sameOwnedName(request) === "same" ? "holds" : "does-not-hold");

const reachesCheck = (request: { readonly reach: RecordReach; readonly check: Check }): Holding => {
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

const checksOfRecipe = (request: RecipeChecks & { readonly record: Deviation }): readonly Check[] =>
  request.checks.filter(
    (check) =>
      recipeAmong({ record: request.record, recipes: check.heldSymptom.recipes }) === "holds",
  );

const mapCheckToPartyListing = (request: { readonly check: Check }): Holding =>
  request.check.findingSpecifics.includes("outside-party") ? "holds" : "does-not-hold";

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
  request: RecipeChecks & { readonly record: HoneRecord },
): readonly Check[] => {
  const { record, checks } = request;
  switch (record.kind) {
    case "debt":
    case "authorised-location":
      return checks.filter(
        (check) =>
          reachesSymptom({
            symptom: record.symptom,
            reach: record.reach,
            site: { symptom: check.symptom, check },
          }) === "holds",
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

export const placesReachedBy = (
  request: RecipeChecks & { readonly record: HoneRecord },
): readonly ReachedPlace[] => {
  const file = mapRecordToFile(request);
  return file === undefined ? [] : checksReachedBy(request).map((check) => ({ check, file }));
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

const mapSiteToHolding = (request: {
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
    case "dependency-record": {
      const dependency = mapSiteToDependency({ site });
      return dependency === undefined
        ? "does-not-hold"
        : sameName({ left: dependency, right: record.dependency });
    }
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
  if (record.kind !== "authorised-location" || mapSiteToHolding(request) === "does-not-hold")
    return [];
  return mapSiteToBoundSpecifics(request).filter(
    (specific) =>
      site.specifics[specific] !== undefined && record.holding.binding[specific] === undefined,
  );
};

export const holdsAt = (request: {
  readonly record: HoneRecord;
  readonly site: ResolvedSite;
  readonly catalogue: SymptomCatalogue;
}): Holding => everyHolds({ holdings: [mapSiteToHolding(request), partyHolds(request)] });
