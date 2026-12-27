import { compareCodeUnits } from "../code-unit-order.ts";
import type { Result } from "../result.ts";
import { type OwnedName, ownedNameText } from "../rule-set/rule-set-identity.ts";
import type { ChainUnheld } from "./chain-unheld.ts";
import { qualifiedCheckAddressOf } from "./check-address.ts";
import type { ChainLookups, ItemAddress, RuleContent, SymptomLinks } from "./rule-content.ts";
import type { CheckAddress, PointAddress, SymptomAddress } from "./symptom-catalogue.ts";

export type CheckChain = {
  readonly kind: "check";
  readonly check: CheckAddress;
  readonly symptom: SymptomLinks;
};

export type SymptomChain = {
  readonly kind: "symptom";
  readonly symptom: SymptomLinks;
  readonly checks: readonly CheckAddress[];
};

export type RuleChain = {
  readonly kind: "rule";
  readonly rule: OwnedName;
  readonly principle: OwnedName;
  readonly cases: readonly OwnedName[];
  readonly symptoms: readonly SymptomAddress[];
};

export type CaseChain = {
  readonly kind: "case";
  readonly case: OwnedName;
  readonly owes: readonly PointAddress[];
  readonly symptoms: readonly SymptomAddress[];
};

export type PrincipleChain = {
  readonly kind: "principle";
  readonly principle: OwnedName;
  readonly rules: readonly OwnedName[];
  readonly cases: readonly OwnedName[];
  readonly symptoms: readonly SymptomAddress[];
};

export type Chain = CheckChain | SymptomChain | RuleChain | CaseChain | PrincipleChain;

export type ChainContent = ChainLookups & Pick<RuleContent, "checksOfSymptom">;

type NamedChain = { readonly name: string; readonly chain: Chain };

const CLOSEST_COUNT = 5;

const CLOSEST_DISTANCE = 3;

const mapCheckToNamedChains = (request: {
  readonly content: ChainContent;
  readonly check: CheckAddress;
}): readonly NamedChain[] => {
  const symptom = request.content.symptomLinks(request.check.symptom);
  return symptom.outcome === "failed"
    ? []
    : [
        {
          name: qualifiedCheckAddressOf({ check: request.check }),
          chain: { kind: "check", check: request.check, symptom: symptom.value },
        },
      ];
};

const mapSymptomToNamedChains = (request: {
  readonly content: ChainContent;
  readonly symptom: SymptomAddress;
}): readonly NamedChain[] => {
  const symptom = request.content.symptomLinks(request.symptom);
  return symptom.outcome === "failed"
    ? []
    : [
        {
          name: ownedNameText(request.symptom),
          chain: {
            kind: "symptom",
            symptom: symptom.value,
            checks: request.content
              .checksOfSymptom(request.symptom)
              .map(({ name, symptom: owner }) => ({ name, symptom: owner })),
          },
        },
      ];
};

const mapRuleToNamedChains = (request: {
  readonly content: ChainContent;
  readonly rule: OwnedName;
}): readonly NamedChain[] => {
  const rule = request.content.rule(request.rule);
  const point: PointAddress = { kind: "rule", ...request.rule };
  return rule.outcome === "failed"
    ? []
    : [
        {
          name: ownedNameText(request.rule),
          chain: {
            kind: "rule",
            rule: request.rule,
            principle: { ruleSet: rule.value.principle.ruleSet, name: rule.value.principle.name },
            cases: request.content.owingCases(point),
            symptoms: request.content.indicatingSymptoms(point),
          },
        },
      ];
};

const mapCaseToNamedChains = (request: {
  readonly content: ChainContent;
  readonly owing: OwnedName;
}): readonly NamedChain[] => {
  const owes = request.content.caseOwes(request.owing);
  return owes.outcome === "failed"
    ? []
    : [
        {
          name: ownedNameText(request.owing),
          chain: {
            kind: "case",
            case: request.owing,
            owes: owes.value,
            symptoms: request.content.indicatingSymptoms({ kind: "case", ...request.owing }),
          },
        },
      ];
};

const mapPrincipleToNamedChain = (request: {
  readonly content: ChainContent;
  readonly principle: OwnedName;
}): NamedChain => {
  const point: PointAddress = { kind: "principle", ...request.principle };
  return {
    name: ownedNameText(request.principle),
    chain: {
      kind: "principle",
      principle: request.principle,
      rules: request.content.principleRules(request.principle),
      cases: request.content.owingCases(point),
      symptoms: request.content.indicatingSymptoms(point),
    },
  };
};

const mapItemToNamedChains = (request: {
  readonly content: ChainContent;
  readonly address: ItemAddress;
}): readonly NamedChain[] => {
  const { content, address } = request;
  if (address.kind === "check") {
    return mapCheckToNamedChains({ content, check: address.check });
  }
  const owned: OwnedName = { ruleSet: address.ruleSet, name: address.name };
  switch (address.kind) {
    case "symptom":
      return mapSymptomToNamedChains({ content, symptom: owned });
    case "rule":
      return mapRuleToNamedChains({ content, rule: owned });
    case "case":
      return mapCaseToNamedChains({ content, owing: owned });
    case "principle":
      return [mapPrincipleToNamedChain({ content, principle: owned })];
  }
};

type DistanceRow = {
  readonly start: number;
  readonly last: number;
  readonly cells: readonly { readonly character: string; readonly distance: number }[];
};

const mapRowToNextRow = (previous: DistanceRow, character: string): DistanceRow => {
  const start = previous.start + 1;
  let diagonal = previous.start;
  let last = start;
  const cells = previous.cells.map((above) => {
    const substitution = diagonal + (character === above.character ? 0 : 1);
    last = Math.min(above.distance + 1, last + 1, substitution);
    diagonal = above.distance;
    return { character: above.character, distance: last };
  });
  return { start, last, cells };
};

const mapNamesToDistance = (request: { readonly left: string; readonly right: string }): number => {
  const cells = [...request.right].map((character, index) => ({ character, distance: index + 1 }));
  return [...request.left].reduce<DistanceRow>(mapRowToNextRow, {
    start: 0,
    last: cells.length,
    cells,
  }).last;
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
    .sort(
      (left, right) =>
        left.distance - right.distance || compareCodeUnits({ left: left.name, right: right.name }),
    )
    .slice(0, CLOSEST_COUNT)
    .map(({ name }) => name);

export const mapNameToChains = (request: {
  readonly content: ChainContent;
  readonly name: string;
}): Result<readonly Chain[], ChainUnheld> => {
  const named = request.content.itemAddresses.flatMap((address) =>
    mapItemToNamedChains({ content: request.content, address }),
  );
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
