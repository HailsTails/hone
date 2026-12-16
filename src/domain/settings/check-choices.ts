import {
  createRuleContent,
  mapCheckToBoundEngines,
  type RuleContent,
} from "../language-layer/rule-content.ts";
import type {
  CataloguedClause,
  Check,
  ClauseSight,
  Symptom,
  SymptomCatalogue,
} from "../language-layer/symptom-catalogue.ts";
import type { Result } from "../result.ts";
import type { ClauseAddress } from "../rule-set/clause-address-types.ts";
import { TOOL_RULE_SET } from "../rule-set/clause-address.ts";
import type { EngineId } from "../rule-set/identifier-types.ts";
import { isEngineId } from "../rule-set/identifiers.ts";
import { ownedNameText } from "../rule-set/rule-set-identity.ts";
import type { OverrideForfeiture } from "./assessment.ts";
import type { ConventionKey } from "./conventions.ts";
import { everyOk } from "./every-ok.ts";
import {
  type ListedAddress,
  listedAddressText,
  mapListedAddressToCheckAddress,
  sameListedAddress,
} from "./listed-address.ts";
import type { GivenCheckSettings, GivenForfeitureOverride, ListedCheck } from "./settings-file.ts";

export type RuleSetCatalogue = {
  readonly ruleSet: ClauseAddress["ruleSet"];
  readonly catalogue: SymptomCatalogue;
};

export type ClauseChoice =
  | {
      readonly state: "run";
      readonly mechanism: EngineId;
      readonly settings: GivenCheckSettings | undefined;
      readonly forfeiture?: OverrideForfeiture;
    }
  | { readonly state: "not-run" }
  | { readonly state: "not-adopted" };

export type ChosenCheck = {
  readonly address: ListedAddress;
  readonly check: Check;
  readonly choice: ClauseChoice;
};

export type NamedCheckChoices = {
  readonly checks: readonly ChosenCheck[];
  readonly available: readonly Check[];
  readonly content: RuleContent<keyof Symptom, Check>;
};

export type CheckSettingsListing = "unlisted" | "not-run" | "not-adopted";

type DuplicateKey = "checks" | "checkSettings" | "forfeitureOverrides";

export type CheckChoiceRefusal =
  | { readonly kind: "unknown-check"; readonly address: string }
  | { readonly kind: "review-only-listed"; readonly address: string }
  | {
      readonly kind: "engine-not-allowed";
      readonly address: string;
      readonly engine: string;
      readonly engines: readonly string[];
    }
  | {
      readonly kind: "duplicate-check";
      readonly key: DuplicateKey;
      readonly address: string;
      readonly prefixedAddress: string;
    }
  | {
      readonly kind: "checks-run-together";
      readonly address: string;
      readonly others: readonly string[];
    }
  | {
      readonly kind: "check-settings-refused";
      readonly address: string;
      readonly listing: CheckSettingsListing;
    }
  | {
      readonly kind: "forfeiture-override-refused";
      readonly address: string;
      readonly listing: CheckSettingsListing;
    }
  | { readonly kind: "check-settings-differ"; readonly address: string; readonly other: string }
  | {
      readonly kind: "convention-undeclared";
      readonly address: string;
      readonly key: ConventionKey;
    };

type ResolvedCheck = {
  readonly check: Check;
  readonly listed: ListedCheck;
  readonly choice: ClauseChoice;
};

type CatalogueRequest = { readonly catalogues: readonly RuleSetCatalogue[] };

type EnginesRequest = CatalogueRequest & {
  readonly content: Pick<RuleContent<keyof Symptom, Check>, "check" | "checksOfClause">;
};

export const sameRuleSet = (request: {
  readonly left: ClauseAddress["ruleSet"];
  readonly right: ClauseAddress["ruleSet"];
}): "same" | "different" =>
  (request.left === TOOL_RULE_SET ? TOOL_RULE_SET : request.left.name) ===
  (request.right === TOOL_RULE_SET ? TOOL_RULE_SET : request.right.name)
    ? "same"
    : "different";

export const catalogueOf = (
  request: CatalogueRequest & { readonly ruleSet: ClauseAddress["ruleSet"] },
): SymptomCatalogue | undefined =>
  request.catalogues.find(
    (held) => sameRuleSet({ left: held.ruleSet, right: request.ruleSet }) === "same",
  )?.catalogue;

const seenSymptomNames = (request: { readonly sight: ClauseSight }): readonly string[] => {
  switch (request.sight.kind) {
    case "one-symptom":
      return [request.sight.symptom.name];
    case "symptom-by-form":
      return request.sight.forms.map((form) => form.symptom.name);
    case "method":
      return request.sight.outcomeSeenBy.map((symptom) => symptom.name);
    case "outside-the-cases":
      return [];
  }
};

const mapClauseToListing = (request: {
  readonly content: Pick<RuleContent, "checksOfClause">;
  readonly entry: CataloguedClause;
  readonly check: string;
}): "review-only" | "other" =>
  request.content.checksOfClause(request.entry.clause).length === 0 &&
  seenSymptomNames({ sight: request.entry.sight }).some(
    (symptom) => `${symptom}#${request.entry.clause.clause}` === request.check,
  )
    ? "review-only"
    : "other";

const mapListedAddressToCheck = (
  request: EnginesRequest & { readonly address: ListedAddress },
): Result<Check, CheckChoiceRefusal> => {
  const found = request.content.check(mapListedAddressToCheckAddress(request));
  if (found.outcome === "ok") {
    return found;
  }
  const address = listedAddressText({ address: request.address });
  const catalogue = catalogueOf({
    catalogues: request.catalogues,
    ruleSet: request.address.ruleSet,
  });
  return catalogue !== undefined &&
    catalogue.clauses.some(
      (entry) =>
        mapClauseToListing({
          content: request.content,
          entry,
          check: request.address.check,
        }) === "review-only",
    )
    ? { outcome: "failed", error: { kind: "review-only-listed", address } }
    : { outcome: "failed", error: { kind: "unknown-check", address } };
};

const mapListedCheckToChoice = (request: {
  readonly listed: ListedCheck;
  readonly check: Check;
}): Result<ClauseChoice, CheckChoiceRefusal> => {
  const state = request.listed.state;
  if (state.state !== "run") {
    return { outcome: "ok", value: { state: state.state } };
  }
  const [engine] = isEngineId(state.engine)
    ? mapCheckToBoundEngines({ check: request.check, engine: state.engine })
    : [];
  return engine === undefined
    ? {
        outcome: "failed",
        error: {
          kind: "engine-not-allowed",
          address: listedAddressText({ address: request.listed.address }),
          engine: state.engine,
          engines: request.check.engines.map((candidate) => candidate.name),
        },
      }
    : { outcome: "ok", value: { state: "run", mechanism: engine.name, settings: undefined } };
};

const resolvedCheckOf = (
  request: EnginesRequest & { readonly listed: ListedCheck },
): Result<ResolvedCheck, CheckChoiceRefusal> => {
  const found = mapListedAddressToCheck({ ...request, address: request.listed.address });
  if (found.outcome === "failed") {
    return found;
  }
  const choice = mapListedCheckToChoice({ listed: request.listed, check: found.value });
  return choice.outcome === "failed"
    ? choice
    : {
        outcome: "ok",
        value: { check: found.value, listed: request.listed, choice: choice.value },
      };
};

const duplicateRefusalOf = (request: {
  readonly key: DuplicateKey;
  readonly addresses: readonly ListedAddress[];
}): CheckChoiceRefusal | undefined => {
  const repeated = request.addresses.find((address, index) =>
    request.addresses
      .slice(0, index)
      .some((earlier) => sameListedAddress({ left: earlier, right: address }) === "same"),
  );
  if (repeated === undefined) {
    return undefined;
  }
  const address = listedAddressText({ address: repeated });
  return {
    kind: "duplicate-check",
    key: request.key,
    address,
    prefixedAddress: repeated.ruleSet === TOOL_RULE_SET ? `${TOOL_RULE_SET}/${address}` : address,
  };
};

const availableOf = (
  request: CatalogueRequest & { readonly checks: readonly Check[] },
): readonly Check[] => {
  const symptoms = new Set(request.checks.map((check) => ownedNameText(check.symptom)));
  const listed = new Set(request.checks);
  return request.catalogues.flatMap((held) =>
    held.catalogue.checks.filter(
      (check) => symptoms.has(ownedNameText(check.symptom)) && !listed.has(check),
    ),
  );
};

const failedWith = (
  refusal: CheckChoiceRefusal,
): { readonly outcome: "failed"; readonly error: CheckChoiceRefusal } => ({
  outcome: "failed",
  error: refusal,
});

type ChoicesRequest = EnginesRequest & {
  readonly checks: readonly ListedCheck[];
  readonly checkSettings: readonly GivenCheckSettings[];
  readonly forfeitureOverrides: readonly GivenForfeitureOverride[];
};

const resolvedChecksOf = (
  request: ChoicesRequest,
): Result<readonly ResolvedCheck[], CheckChoiceRefusal> => {
  const duplicate =
    duplicateRefusalOf({
      key: "checks",
      addresses: request.checks.map((listed) => listed.address),
    }) ??
    duplicateRefusalOf({
      key: "checkSettings",
      addresses: request.checkSettings.map((given) => given.address),
    }) ??
    duplicateRefusalOf({
      key: "forfeitureOverrides",
      addresses: request.forfeitureOverrides.map((given) => given.address),
    });
  if (duplicate !== undefined) {
    return failedWith(duplicate);
  }
  return everyOk({
    entries: request.checks,
    resolve: (listed) => resolvedCheckOf({ ...request, listed }),
  });
};

const findListing = (request: {
  readonly address: ListedAddress;
  readonly resolved: readonly ResolvedCheck[];
}): CheckSettingsListing | "run" => {
  const chosen = request.resolved.find(
    ({ listed }) => sameListedAddress({ left: listed.address, right: request.address }) === "same",
  );
  return chosen === undefined ? "unlisted" : chosen.choice.state;
};

const findRunningGiven = <Given extends { readonly address: ListedAddress }>(
  request: EnginesRequest & {
    readonly given: Given;
    readonly resolved: readonly ResolvedCheck[];
    readonly refusal: "check-settings-refused" | "forfeiture-override-refused";
  },
): Result<Given, CheckChoiceRefusal> => {
  const found = mapListedAddressToCheck({ ...request, address: request.given.address });
  if (found.outcome === "failed") return found;
  const listing = findListing({ ...request, address: request.given.address });
  return listing === "run"
    ? { outcome: "ok", value: request.given }
    : failedWith({
        kind: request.refusal,
        address: listedAddressText({ address: request.given.address }),
        listing,
      });
};

const namedChoiceOf = (request: {
  readonly resolved: ResolvedCheck;
  readonly given: readonly GivenCheckSettings[];
  readonly overrides: readonly GivenForfeitureOverride[];
}): ChosenCheck => {
  const { listed, check, choice } = request.resolved;
  const settings = request.given.find(
    (given) => sameListedAddress({ left: given.address, right: listed.address }) === "same",
  );
  const override = request.overrides.find(
    (given) => sameListedAddress({ left: given.address, right: listed.address }) === "same",
  );
  return {
    address: listed.address,
    check,
    choice:
      choice.state === "run"
        ? {
            ...choice,
            settings,
            ...(override === undefined ? {} : { forfeiture: override.forfeiture }),
          }
        : choice,
  };
};

const mapListingsToChoices = (
  request: ChoicesRequest,
): Result<Omit<NamedCheckChoices, "content">, CheckChoiceRefusal> => {
  const resolved = resolvedChecksOf(request);
  if (resolved.outcome === "failed") return resolved;
  const given = everyOk({
    entries: request.checkSettings,
    resolve: (given) =>
      findRunningGiven({
        ...request,
        given,
        resolved: resolved.value,
        refusal: "check-settings-refused",
      }),
  });
  if (given.outcome === "failed") return given;
  const overrides = everyOk({
    entries: request.forfeitureOverrides,
    resolve: (given) =>
      findRunningGiven({
        ...request,
        given,
        resolved: resolved.value,
        refusal: "forfeiture-override-refused",
      }),
  });
  return overrides.outcome === "failed"
    ? overrides
    : {
        outcome: "ok",
        value: {
          checks: resolved.value.map((each) =>
            namedChoiceOf({ resolved: each, given: given.value, overrides: overrides.value }),
          ),
          available: availableOf({
            catalogues: request.catalogues,
            checks: resolved.value.map(({ check }) => check),
          }),
        },
      };
};

export const createNamedCheckChoices = (
  request: Omit<ChoicesRequest, "content">,
): Result<NamedCheckChoices, CheckChoiceRefusal> => {
  const content = createRuleContent({ catalogues: request.catalogues });
  const choices = mapListingsToChoices({ ...request, content });
  return choices.outcome === "failed"
    ? choices
    : { outcome: "ok", value: { ...choices.value, content } };
};
