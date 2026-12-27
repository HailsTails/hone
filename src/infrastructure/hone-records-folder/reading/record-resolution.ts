import type { z } from "zod";

import type { RuleContent } from "../../../domain/language-layer/rule-content.ts";
import { SPECIFICS, type Specific } from "../../../domain/language-layer/specifics.ts";
import {
  type Authorisation,
  type CheckContent,
  mapSymptomToAuthorisation,
  type NamedBan,
  mapOwesToPointAddress,
  type Pointed,
  type Recipe,
  type SymptomAddress,
  type SymptomCatalogue,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { createWhyChain } from "../../../domain/records/create-why-chain.ts";
import {
  type AuthorisedBinding,
  type AuthorisedLocation,
  type AuthorisedReach,
  type Debt,
  type DependencyRecord,
  type Deviation,
  type HeldAs,
  type HoneRecord,
  type OutsideParty,
  type Owing,
  type BoundValues,
  type StatedOutsideParty,
  type RecordFault,
  type RecordRefusal,
  type SymptomReach,
  type RecordReach,
  AUTHORISED_LOCATION_LACKS,
} from "../../../domain/records/hone-records/hone-record.ts";
import type { NamedFolderKind } from "../../../domain/records/hone-records/named-folder-kind.ts";
import { banStandingOf } from "../../../domain/records/hone-records/outside-dependency.ts";
import type { RecordedReach } from "../../../domain/records/hone-records/recorded-reach.ts";
import {
  createNamedRecordsFile,
  type SingleFileKind,
} from "../../../domain/records/hone-records/records-layout.ts";
import type { WhyChain } from "../../../domain/records/why-chain.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type { RuleSetIdentity } from "../../../domain/rule-set/rule-set-identity-types.ts";
import { type OwnedName, ownedNameText } from "../../../domain/rule-set/rule-set-identity.ts";
import type { ReadonlyJsonValue } from "../../../domain/settings/json-values/json-value.ts";
import {
  carriedAuthorisedLocationWireSchema,
  carriedFormSchema,
  debtWireSchema,
  dependencyRecordWireSchema,
  deviationWireSchema,
  statedAuthorisedLocationWireSchema,
  whyChainHolderSchema,
} from "../records-wire.ts";
import {
  type CarriedBase,
  createCarriedDebtStanding,
  createCarriedStanding,
} from "./carried-standing.ts";
import { readRecordFields } from "./record-fields.ts";

type Resolution<Value> = Result<Value, readonly RecordRefusal[]>;

type FiledSymptom = {
  readonly symptom: SymptomAddress;
  readonly authorisation: Authorisation;
};

type RecordedSymptom = FiledSymptom & { readonly reach: RecordReach };

type AuthorisedSymptom = FiledSymptom & { readonly reach: AuthorisedReach };

type DebtSymptom = { readonly symptom: SymptomAddress; readonly reach: SymptomReach };

export type RecordLookups = Pick<SymptomCatalogue, "namedBans"> & {
  readonly content: Pick<RuleContent, "symptom" | "check" | "recipe" | "caseNamed">;
  readonly recordsFolder: RepoPath;
};

export type Resolving = RecordLookups & {
  readonly base: CarriedBase;
  readonly file: RepoPath;
  readonly entry: ReadonlyJsonValue;
};

export type FiledUnder =
  | { readonly kind: NamedFolderKind; readonly ruleSet: RuleSetIdentity }
  | { readonly kind: SingleFileKind };

type StatedForm = Omit<z.output<typeof statedAuthorisedLocationWireSchema>, "whyChain"> & {
  readonly whyChain: WhyChain;
};

const SCHEME_SEPARATOR = ":";

const resolved = <Value>(found: Value): Resolution<Value> => ({ outcome: "ok", value: found });

const refusedWith = (refusal: RecordRefusal): Resolution<never> => ({
  outcome: "failed",
  error: [refusal],
});

const refusalsOf = (resolution: Resolution<unknown>): readonly RecordRefusal[] =>
  resolution.outcome === "failed" ? resolution.error : [];

const readForm = <Schema extends z.ZodType>(request: {
  readonly schema: Schema;
  readonly entry: ReadonlyJsonValue;
}): Resolution<z.output<Schema>> => {
  const fields = readRecordFields(request);
  return fields.outcome === "ok"
    ? fields
    : refusedWith({ kind: "form-refused", faults: fields.error });
};

const findWhyChainFaults = (request: {
  readonly entry: ReadonlyJsonValue;
}): readonly RecordFault[] => {
  const stated = readRecordFields({ schema: whyChainHolderSchema, entry: request.entry });
  if (stated.outcome === "failed") {
    return [];
  }
  const chain = createWhyChain({ draft: stated.value.whyChain });
  return chain.outcome === "failed" ? chain.error : [];
};

const readStatedForm = (request: { readonly entry: ReadonlyJsonValue }): Resolution<StatedForm> => {
  const fields = readRecordFields({
    schema: statedAuthorisedLocationWireSchema,
    entry: request.entry,
  });
  if (fields.outcome === "failed") {
    return refusedWith({
      kind: "form-refused",
      faults: [...fields.error, ...findWhyChainFaults(request)],
    });
  }
  const whyChain = createWhyChain({ draft: fields.value.whyChain });
  return whyChain.outcome === "failed"
    ? refusedWith({ kind: "form-refused", faults: whyChain.error })
    : resolved({ ...fields.value, whyChain: whyChain.value });
};

const carriedForm = (request: { readonly entry: ReadonlyJsonValue }): HeldAs =>
  carriedFormSchema.safeParse(request.entry).success ? "carried" : "stated";

const createFiled = (
  request: Pick<RecordLookups, "content"> & {
    readonly ruleSet: RuleSetIdentity;
    readonly name: string;
  },
): Resolution<FiledSymptom> => {
  const symptom = { ruleSet: request.ruleSet, name: request.name };
  const held = request.content.symptom(symptom);
  return held.outcome === "failed"
    ? refusedWith({ kind: "unknown-symptom", symptom: request.name })
    : resolved({ symptom, authorisation: mapSymptomToAuthorisation({ symptom: held.value }) });
};

const readRecipe = (
  request: Pick<RecordLookups, "content"> & {
    readonly ruleSet: RuleSetIdentity;
    readonly name: string;
  },
): Resolution<Recipe> => {
  const recipe = request.content.recipe({ ruleSet: request.ruleSet, name: request.name });
  return recipe.outcome === "failed"
    ? refusedWith({ kind: "unknown-recipe", recipe: ownedNameText(request) })
    : resolved(recipe.value);
};

const mapCaseToOwing = (request: {
  readonly owing: OwnedName;
  readonly points: readonly Pointed[];
  readonly owes: string;
}): Owing => {
  const { owing, owes } = request;
  const point = mapOwesToPointAddress(request);
  return point === undefined
    ? { matches: "not-the-catalogue", note: { kind: "owes-not-owed", case: owing, owes } }
    : { matches: "the-catalogue", case: owing, owes: point };
};

export const createOwing = (
  request: Pick<RecordLookups, "content"> & {
    readonly case: string;
    readonly owes: string;
  },
): Owing => {
  const found = request.content.caseNamed(request.case);
  return found.outcome === "failed"
    ? {
        matches: "not-the-catalogue",
        note: { kind: "unknown-case", case: request.case, owes: request.owes },
      }
    : mapCaseToOwing({
        owing: { ruleSet: found.value.ruleSet, name: found.value.name },
        points: found.value.owes,
        owes: request.owes,
      });
};

const createPlacedFile = (request: {
  readonly recordsFolder: RepoPath;
  readonly file: RepoPath;
  readonly ruleSet: RuleSetIdentity;
  readonly kind: NamedFolderKind;
  readonly name: string;
}): Resolution<RepoPath> => {
  const belongsIn = createNamedRecordsFile(request);
  if (belongsIn.outcome === "failed") {
    return refusedWith(belongsIn.error);
  }
  return request.file === belongsIn.value
    ? resolved(request.file)
    : refusedWith({ kind: "misplaced", belongsIn: belongsIn.value });
};

const notBanned = (request: {
  readonly namedBans: readonly NamedBan[];
  readonly dependency: string;
}): Resolution<string> =>
  banStandingOf({ namedBans: request.namedBans, dependency: request.dependency }) === "banned"
    ? refusedWith({ kind: "named-ban", dependency: request.dependency })
    : resolved(request.dependency);

const mapTextToOutsideParty = (request: { readonly text: string }): OutsideParty => {
  if (request.text.endsWith(SCHEME_SEPARATOR)) {
    return { kind: "scheme", scheme: request.text };
  }
  return request.text.includes(SCHEME_SEPARATOR)
    ? { kind: "scheme-module", specifier: request.text }
    : { kind: "package", dependency: request.text };
};

const mapCheckNameToReach = (
  request: Pick<RecordLookups, "content"> & {
    readonly symptom: SymptomAddress;
    readonly check: string;
  },
): RecordReach => {
  const check = { name: request.check, symptom: request.symptom };
  return request.content.check(check).outcome === "failed"
    ? { reaches: "unknown-check", check: request.check }
    : { reaches: "one-check", check };
};

const mapRecordedToReach = (
  request: Pick<RecordLookups, "content"> & {
    readonly symptom: SymptomAddress;
    readonly recorded: RecordedReach;
  },
): RecordReach => {
  const { recorded } = request;
  switch (recorded.reaches) {
    case "whole-symptom":
      return { reaches: "whole-symptom" };
    case "one-check":
      return mapCheckNameToReach({
        content: request.content,
        symptom: request.symptom,
        check: recorded.check,
      });
  }
};

const mapReachToDebtReach = (request: {
  readonly symptom: SymptomAddress;
  readonly reach: RecordReach;
}): Resolution<SymptomReach> => {
  const { reach } = request;
  switch (reach.reaches) {
    case "whole-symptom":
    case "one-check":
      return resolved(reach);
    case "unknown-check":
      return refusedWith({
        kind: "unknown-check",
        symptom: request.symptom.name,
        check: reach.check,
      });
  }
};

const createFiledSymptom = (
  request: Resolving & {
    readonly kind: NamedFolderKind;
    readonly ruleSet: RuleSetIdentity;
    readonly recorded: RecordedReach;
  },
): Resolution<RecordedSymptom> => {
  const filed = createFiled({
    content: request.content,
    ruleSet: request.ruleSet,
    name: request.recorded.symptom,
  });
  const placed = createPlacedFile({
    recordsFolder: request.recordsFolder,
    file: request.file,
    ruleSet: request.ruleSet,
    kind: request.kind,
    name: request.recorded.symptom,
  });
  if (filed.outcome === "failed" || placed.outcome === "failed") {
    return { outcome: "failed", error: [...refusalsOf(filed), ...refusalsOf(placed)] };
  }
  return resolved({
    ...filed.value,
    reach: mapRecordedToReach({
      content: request.content,
      symptom: filed.value.symptom,
      recorded: request.recorded,
    }),
  });
};

const createDebtSymptom = (
  request: Resolving & { readonly ruleSet: RuleSetIdentity; readonly recorded: RecordedReach },
): Resolution<DebtSymptom> => {
  const filed = createFiledSymptom({ ...request, kind: "debt" });
  if (filed.outcome === "failed") {
    return filed;
  }
  const reach = mapReachToDebtReach(filed.value);
  return reach.outcome === "failed"
    ? reach
    : resolved({ symptom: filed.value.symptom, reach: reach.value });
};

const debtHoldingOf = (
  request: Resolving & { readonly carried: ReadonlyJsonValue | undefined },
): Resolution<Debt["holding"]> => {
  if (request.carried === undefined) {
    return resolved({ held: "stated" });
  }
  const standing = createCarriedDebtStanding({ ...request, carried: request.carried });
  return standing.outcome === "failed"
    ? standing
    : resolved({ held: "carried", entry: request.carried, lacks: [], standing: standing.value });
};

const resolveDebt = (
  request: Resolving & { readonly ruleSet: RuleSetIdentity },
): Resolution<Debt> => {
  const form = readForm({ schema: debtWireSchema, entry: request.entry });
  if (form.outcome === "failed") {
    return form;
  }
  const { answers: recorded, file, note, carried, findings } = form.value;
  const symptom = createDebtSymptom({ ...request, recorded });
  const holding = debtHoldingOf({ ...request, carried });
  if (symptom.outcome === "failed" || holding.outcome === "failed") {
    return { outcome: "failed", error: [...refusalsOf(symptom), ...refusalsOf(holding)] };
  }
  return resolved({
    kind: "debt",
    ...symptom.value,
    file,
    ...(note === undefined ? {} : { note }),
    ...(findings === undefined ? {} : { findings }),
    holding: holding.value,
  });
};

const resolveAuthorisedReach = (request: {
  readonly symptom: SymptomAddress;
  readonly reach: RecordReach;
}): Resolution<AuthorisedReach> => {
  const { reach } = request;
  switch (reach.reaches) {
    case "whole-symptom":
      return refusedWith({ kind: "no-check-named", symptom: request.symptom.name });
    case "one-check":
    case "unknown-check":
      return resolved(reach);
  }
};

const resolveAuthorisedSymptom = (
  request: Resolving & { readonly ruleSet: RuleSetIdentity; readonly recorded: RecordedReach },
): Resolution<AuthorisedSymptom> => {
  const filed = createFiledSymptom({ ...request, kind: "authorised-locations" });
  if (filed.outcome === "failed") {
    return filed;
  }
  const reach = resolveAuthorisedReach(filed.value);
  return reach.outcome === "failed" ? reach : resolved({ ...filed.value, reach: reach.value });
};

const resolveAuthorisation = (
  request: FiledSymptom & { readonly held: HeldAs },
): Resolution<readonly Specific[]> => {
  const { authorisation } = request;
  if (authorisation.authorised === "binds") {
    return resolved(authorisation.specifics);
  }
  return request.held === "carried"
    ? resolved([])
    : refusedWith({ kind: "no-authorised-correct-use", symptom: request.symptom.name });
};

const resolveStatedParty = (request: { readonly text: string }): Resolution<StatedOutsideParty> => {
  const party = mapTextToOutsideParty(request);
  return party.kind === "scheme"
    ? refusedWith({ kind: "scheme-party-stated", outsideParty: request.text })
    : resolved(party);
};

const resolveCarriedParty = (request: { readonly text: string }): Resolution<OutsideParty> =>
  resolved(mapTextToOutsideParty(request));

type StatedValues = Omit<BoundValues<StatedOutsideParty>, "outside-party"> & {
  readonly "outside-party": string;
};

type StatedSpecifics = { readonly [Stated in Specific]?: StatedValues[Stated] | undefined };

const readReachedCheck = (
  request: Pick<RecordLookups, "content"> & { readonly reach: AuthorisedReach },
): CheckContent | undefined => {
  const { reach } = request;
  if (reach.reaches === "unknown-check") return undefined;
  const check = request.content.check(reach.check);
  return check.outcome === "ok" ? check.value : undefined;
};

const mapStatedToRefusals = (
  request: Pick<RecordLookups, "content"> & {
    readonly symptom: SymptomAddress;
    readonly reach: AuthorisedReach;
    readonly binds: readonly Specific[];
    readonly stated: StatedSpecifics;
  },
): readonly RecordRefusal[] => {
  const check = readReachedCheck(request);
  return SPECIFICS.filter((specific) => request.stated[specific] !== undefined).flatMap(
    (specific): readonly RecordRefusal[] => {
      if (!request.binds.includes(specific)) {
        return [{ kind: "specific-not-bound", symptom: request.symptom.name, specific }];
      }
      return check === undefined || check.findingSpecifics.includes(specific)
        ? []
        : [{ kind: "specific-not-reported", check: check.name, specific }];
    },
  );
};

const resolveBinding = <Party extends OutsideParty>(
  request: Pick<RecordLookups, "content"> &
    AuthorisedSymptom & {
      readonly stated: StatedSpecifics;
      readonly held: HeldAs;
      readonly resolveParty: (party: { readonly text: string }) => Resolution<Party>;
    },
): Resolution<AuthorisedBinding<Party>> => {
  const binds = resolveAuthorisation(request);
  if (binds.outcome === "failed") {
    return binds;
  }
  const refusals = mapStatedToRefusals({ ...request, binds: binds.value });
  if (refusals.length > 0) {
    return { outcome: "failed", error: refusals };
  }
  const outsideParty = request.stated["outside-party"];
  const targetType = request.stated["target-type"];
  const flaggedNames = request.stated["flagged-name"];
  const pattern = request.stated.pattern;
  const referencedFrom = request.stated["referenced-from"];
  const party =
    outsideParty === undefined ? undefined : request.resolveParty({ text: outsideParty });
  if (party?.outcome === "failed") {
    return party;
  }
  return resolved({
    ...(party === undefined ? {} : { "outside-party": party.value }),
    ...(targetType === undefined ? {} : { "target-type": targetType }),
    ...(flaggedNames === undefined ? {} : { "flagged-name": flaggedNames }),
    ...(pattern === undefined ? {} : { pattern }),
    ...(referencedFrom === undefined ? {} : { "referenced-from": referencedFrom }),
  });
};

const resolveStatedAuthorisedLocation = (
  request: Resolving & { readonly ruleSet: RuleSetIdentity },
): Resolution<AuthorisedLocation> => {
  const form = readStatedForm({ entry: request.entry });
  if (form.outcome === "failed") {
    return form;
  }
  const filed = resolveAuthorisedSymptom({ ...request, recorded: form.value.answers });
  if (filed.outcome === "failed") {
    return filed;
  }
  const binding = resolveBinding({
    content: request.content,
    ...filed.value,
    stated: {
      "outside-party": form.value.outsideParty,
      "target-type": form.value.targetType,
      "flagged-name": form.value.flaggedNames,
      pattern: form.value.pattern,
      "referenced-from": form.value.referencedFrom,
    },
    held: "stated",
    resolveParty: resolveStatedParty,
  });
  if (binding.outcome === "failed") {
    return binding;
  }
  return resolved({
    kind: "authorised-location",
    symptom: filed.value.symptom,
    reach: filed.value.reach,
    file: form.value.file,
    holding: {
      held: "stated",
      binding: binding.value,
      owing: createOwing({
        content: request.content,
        case: form.value.case,
        owes: form.value.owes,
      }),
      whyChain: form.value.whyChain,
    },
  });
};

const resolveCarriedAuthorisedLocation = (
  request: Resolving & { readonly ruleSet: RuleSetIdentity },
): Resolution<AuthorisedLocation> => {
  const form = readForm({ schema: carriedAuthorisedLocationWireSchema, entry: request.entry });
  if (form.outcome === "failed") {
    return form;
  }
  const filed = resolveAuthorisedSymptom({ ...request, recorded: form.value.answers });
  const binding =
    filed.outcome === "failed"
      ? filed
      : resolveBinding({
          content: request.content,
          ...filed.value,
          stated: { "outside-party": form.value.outsideParty },
          held: "carried",
          resolveParty: resolveCarriedParty,
        });
  const standing = createCarriedStanding({ ...request, carried: form.value.carried });
  if (filed.outcome === "failed" || binding.outcome === "failed" || standing.outcome === "failed") {
    return {
      outcome: "failed",
      error: [...refusalsOf(binding), ...refusalsOf(standing)],
    };
  }
  return resolved({
    kind: "authorised-location",
    symptom: filed.value.symptom,
    reach: filed.value.reach,
    file: form.value.file,
    holding: {
      held: "carried",
      binding: binding.value,
      entry: form.value.carried,
      lacks: AUTHORISED_LOCATION_LACKS,
      standing: standing.value,
    },
  });
};

const authorisedLocationOf = (
  request: Resolving & { readonly ruleSet: RuleSetIdentity },
): Resolution<AuthorisedLocation> =>
  carriedForm(request) === "carried"
    ? resolveCarriedAuthorisedLocation(request)
    : resolveStatedAuthorisedLocation(request);

const resolveRecipeReason = (request: {
  readonly recipe: OwnedName;
  readonly recipeReason: string;
  readonly catalogueReason: string;
}): Resolution<OwnedName> =>
  request.catalogueReason === request.recipeReason
    ? resolved(request.recipe)
    : refusedWith({ kind: "recipe-reason-not-the-catalogues", ...request });

const createDeviation = (
  request: Resolving & { readonly ruleSet: RuleSetIdentity },
): Resolution<Deviation> => {
  const form = readForm({ schema: deviationWireSchema, entry: request.entry });
  if (form.outcome === "failed") {
    return form;
  }
  const { recipe: name, file, recipeReason, reasonFails, evidence, ruleHolds } = form.value;
  const found = readRecipe({ content: request.content, ruleSet: request.ruleSet, name });
  const recipe =
    found.outcome === "failed"
      ? found
      : resolveRecipeReason({
          recipe: { ruleSet: found.value.ruleSet, name: found.value.name },
          recipeReason,
          catalogueReason: found.value.reason.text,
        });
  const placed = createPlacedFile({
    recordsFolder: request.recordsFolder,
    file: request.file,
    ruleSet: request.ruleSet,
    kind: "deviations",
    name,
  });
  if (recipe.outcome === "failed" || placed.outcome === "failed") {
    return { outcome: "failed", error: [...refusalsOf(recipe), ...refusalsOf(placed)] };
  }
  return resolved({
    kind: "deviation",
    recipe: recipe.value,
    file,
    reasonFails,
    evidence,
    ruleHolds,
  });
};

const readDependencyRecord = (request: Resolving): Resolution<DependencyRecord> => {
  const form = readForm({ schema: dependencyRecordWireSchema, entry: request.entry });
  if (form.outcome === "failed") {
    return form;
  }
  const { nativeWay, whyNotEnough, peerRisk } = form.value;
  const dependency = notBanned({ namedBans: request.namedBans, dependency: form.value.dependency });
  return dependency.outcome === "failed"
    ? dependency
    : resolved({
        kind: "dependency-record",
        dependency: dependency.value,
        nativeWay,
        whyNotEnough,
        ...(peerRisk === undefined ? {} : { peerRisk }),
      });
};

export const createRecord = (
  request: Resolving & { readonly filedUnder: FiledUnder },
): Resolution<HoneRecord> => {
  const { filedUnder } = request;
  switch (filedUnder.kind) {
    case "debt":
      return resolveDebt({ ...request, ruleSet: filedUnder.ruleSet });
    case "authorised-locations":
      return authorisedLocationOf({ ...request, ruleSet: filedUnder.ruleSet });
    case "deviations":
      return createDeviation({ ...request, ruleSet: filedUnder.ruleSet });
    case "dependency-records":
      return readDependencyRecord(request);
  }
};
