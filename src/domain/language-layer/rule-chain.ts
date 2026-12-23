import type { EntryLoadFailure } from "../report/entry-load-failure.ts";
import type { Result } from "../result.ts";
import { ownedNameText } from "../rule-set/rule-set-identity.ts";
import { qualifiedCheckAddressOf } from "./check-address.ts";
import {
  type Case,
  type Check,
  mapPointToOwnedName,
  type Pointed,
  type Principle,
  type Rule,
  type Symptom,
  type SymptomCatalogue,
} from "./symptom-catalogue.ts";

export type CheckChain = {
  readonly kind: "check";
  readonly check: Check;
  readonly symptom: Symptom;
};

export type SymptomChain = {
  readonly kind: "symptom";
  readonly symptom: Symptom;
  readonly checks: readonly Check[];
};

export type RuleChain = {
  readonly kind: "rule";
  readonly rule: Rule;
  readonly cases: readonly Case[];
  readonly symptoms: readonly Symptom[];
};

export type CaseChain = {
  readonly kind: "case";
  readonly case: Case;
  readonly symptoms: readonly Symptom[];
};

export type PrincipleChain = {
  readonly kind: "principle";
  readonly principle: Principle;
  readonly rules: readonly Rule[];
  readonly cases: readonly Case[];
  readonly symptoms: readonly Symptom[];
};

export type Chain = CheckChain | SymptomChain | RuleChain | CaseChain | PrincipleChain;

export type ChainUnheld = {
  readonly kind: "chain-unheld";
  readonly name: string;
  readonly closest: readonly string[];
};

export type ChainNotRead = { readonly kind: "chain-not-read"; readonly detail: string };

export type ChainUnread = { readonly kind: "chain-not-read"; readonly failure: EntryLoadFailure };

export type ChainReadingFailure = ChainUnheld | ChainNotRead;

type NamedChain = { readonly name: string; readonly chain: Chain };

const CLOSEST_COUNT = 5;

const CLOSEST_DISTANCE = 3;

const listCheckSymptoms = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly check: Check;
}): readonly Symptom[] =>
  request.catalogue.symptoms.filter(
    (symptom) => ownedNameText(symptom) === ownedNameText(request.check.symptom),
  );

const mapPointToKey = (request: { readonly point: Pointed }): string =>
  `${request.point.kind}/${ownedNameText(mapPointToOwnedName(request))}`;

const mapPointsToKeys = (request: { readonly points: readonly Pointed[] }): readonly string[] =>
  request.points.map((point) => mapPointToKey({ point }));

const listPointingSymptoms = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly kind: Pointed["kind"];
  readonly name: string;
}): readonly Symptom[] =>
  request.catalogue.symptoms.filter((symptom) =>
    symptom.mayIndicate.some(({ points }) =>
      mapPointsToKeys({ points }).includes(`${request.kind}/${request.name}`),
    ),
  );

const listOwingCases = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly kind: Pointed["kind"];
  readonly name: string;
}): readonly Case[] =>
  request.catalogue.cases.filter((owing) =>
    mapPointsToKeys({ points: owing.owes }).includes(`${request.kind}/${request.name}`),
  );

const mapCheckToNamedChains = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly check: Check;
}): readonly NamedChain[] =>
  listCheckSymptoms(request).map((symptom) => ({
    name: qualifiedCheckAddressOf({ check: request.check }),
    chain: { kind: "check", check: request.check, symptom },
  }));

const mapSymptomToNamedChain = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly symptom: Symptom;
}): NamedChain => ({
  name: ownedNameText(request.symptom),
  chain: {
    kind: "symptom",
    symptom: request.symptom,
    checks: request.catalogue.checks.filter(
      (check) => ownedNameText(check.symptom) === ownedNameText(request.symptom),
    ),
  },
});

const mapRuleToNamedChain = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly rule: Rule;
}): NamedChain => {
  const name = ownedNameText(request.rule);
  return {
    name,
    chain: {
      kind: "rule",
      rule: request.rule,
      cases: listOwingCases({ ...request, kind: "rule", name }),
      symptoms: listPointingSymptoms({ ...request, kind: "rule", name }),
    },
  };
};

const mapCaseToNamedChain = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly owing: Case;
}): NamedChain => {
  const name = ownedNameText(request.owing);
  return {
    name,
    chain: {
      kind: "case",
      case: request.owing,
      symptoms: request.catalogue.symptoms.filter((symptom) =>
        symptom.mayIndicate.some((indication) => ownedNameText(indication.case) === name),
      ),
    },
  };
};

const mapPrincipleToNamedChain = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly principle: Principle;
}): NamedChain => {
  const name = ownedNameText(request.principle);
  return {
    name,
    chain: {
      kind: "principle",
      principle: request.principle,
      rules: request.catalogue.rules.filter((rule) => ownedNameText(rule.principle) === name),
      cases: listOwingCases({ ...request, kind: "principle", name }),
      symptoms: listPointingSymptoms({ ...request, kind: "principle", name }),
    },
  };
};

const mapCatalogueToNamedChains = (request: {
  readonly catalogue: SymptomCatalogue;
}): readonly NamedChain[] => {
  const { catalogue } = request;
  return [
    ...catalogue.checks.flatMap((check) => mapCheckToNamedChains({ catalogue, check })),
    ...catalogue.symptoms.map((symptom) => mapSymptomToNamedChain({ catalogue, symptom })),
    ...catalogue.rules.map((rule) => mapRuleToNamedChain({ catalogue, rule })),
    ...catalogue.cases.map((owing) => mapCaseToNamedChain({ catalogue, owing })),
    ...catalogue.principles.map((principle) => mapPrincipleToNamedChain({ catalogue, principle })),
  ];
};

type DistanceStep = { readonly character: string; readonly index: number };

const mapTextToSteps = (request: { readonly text: string }): readonly DistanceStep[] =>
  [...request.text].map((character, index) => ({ character, index }));

const mapRowToNextRow = (request: {
  readonly previous: readonly number[];
  readonly left: DistanceStep;
  readonly right: readonly DistanceStep[];
}): readonly number[] =>
  request.right.reduce<readonly number[]>(
    (row, right) => [
      ...row,
      Math.min(
        request.previous[right.index + 1] + 1,
        row[right.index] + 1,
        request.previous[right.index] + (request.left.character === right.character ? 0 : 1),
      ),
    ],
    [request.left.index + 1],
  );

const mapNamesToDistance = (request: { readonly left: string; readonly right: string }): number => {
  const right = mapTextToSteps({ text: request.right });
  const last = mapTextToSteps({ text: request.left }).reduce<readonly number[]>(
    (previous, left) => mapRowToNextRow({ previous, left, right }),
    Array.from({ length: right.length + 1 }, (_, index) => index),
  );
  return last[right.length];
};

const mapNameToClosestNames = (request: {
  readonly name: string;
  readonly names: readonly string[];
}): readonly string[] =>
  [...new Set(request.names)]
    .map((name) => ({
      name,
      distance: name.includes(request.name)
        ? 0
        : mapNamesToDistance({ left: request.name, right: name }),
    }))
    .filter(({ distance }) => distance <= CLOSEST_DISTANCE)
    .sort((left, right) => left.distance - right.distance || left.name.localeCompare(right.name))
    .slice(0, CLOSEST_COUNT)
    .map(({ name }) => name);

export const mapNameToChains = (request: {
  readonly catalogue: SymptomCatalogue;
  readonly name: string;
}): Result<readonly Chain[], ChainUnheld> => {
  const named = mapCatalogueToNamedChains(request);
  const chains = named.filter(({ name }) => name === request.name).map(({ chain }) => chain);
  return chains.length > 0
    ? { outcome: "ok", value: chains }
    : {
        outcome: "failed",
        error: {
          kind: "chain-unheld",
          name: request.name,
          closest: mapNameToClosestNames({
            name: request.name,
            names: named.map(({ name }) => name),
          }),
        },
      };
};
