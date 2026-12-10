import type { ShownPathOf } from "../../../application/ports/installation/shown-path-of.ts";
import { qualifiedCheckAddressOf } from "../../../domain/language-layer/check-address.ts";
import type { Chain } from "../../../domain/language-layer/rule-chain.ts";
import type {
  Case,
  Check,
  CorrectUse,
  Pointed,
  Principle,
  Recipe,
  Rule,
  Symptom,
  SymptomCatalogue,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { ownedNameText } from "../../../domain/rule-set/rule-set-identity.ts";
import { mapSymptomToSource } from "../symptoms/symptom-lines.ts";

export type ChainLinkKind =
  | "check"
  | "symptom"
  | "rule"
  | "case"
  | "principle"
  | "recipe"
  | "correct-use";

export type ChainLink = {
  readonly kind: ChainLinkKind;
  readonly name: string;
  readonly page: string | undefined;
  readonly title: string | undefined;
};

export type ChainPages = {
  readonly catalogue: SymptomCatalogue;
  readonly symptomPage: string;
  readonly showPage: ShownPathOf;
};

type Sourced = { readonly name: string; readonly sourceFile?: string };

const mapHeldToPage = (
  request: ChainPages & { readonly held: readonly Sourced[]; readonly name: string },
): string | undefined => {
  const sourceFile = request.held.find((entry) => entry.name === request.name)?.sourceFile;
  return sourceFile === undefined ? undefined : request.showPage({ target: sourceFile });
};

const mapCheckToLink = (request: ChainPages & { readonly check: Check }): ChainLink => ({
  kind: "check",
  name: qualifiedCheckAddressOf(request),
  page: request.showPage({ target: request.check.page }),
  title: undefined,
});

const mapSymptomToLink = (request: ChainPages & { readonly symptom: Symptom }): ChainLink => ({
  kind: "symptom",
  name: ownedNameText(request.symptom),
  page: mapSymptomToSource({ ...request, page: request.symptomPage }),
  title: request.symptom.title,
});

const mapPrincipleToLink = (
  request: ChainPages & { readonly principle: Principle },
): ChainLink => ({
  kind: "principle",
  name: request.principle.name,
  page: mapHeldToPage({
    ...request,
    held: request.catalogue.principles,
    name: request.principle.name,
  }),
  title: request.principle.title,
});

const mapRuleToLink = (request: ChainPages & { readonly rule: Rule }): ChainLink => ({
  kind: "rule",
  name: request.rule.name,
  page: mapHeldToPage({ ...request, held: request.catalogue.rules, name: request.rule.name }),
  title: request.rule.title,
});

const mapCaseToLink = (request: ChainPages & { readonly owing: Case }): ChainLink => ({
  kind: "case",
  name: request.owing.name,
  page: mapHeldToPage({ ...request, held: request.catalogue.cases, name: request.owing.name }),
  title: request.owing.title,
});

const mapPointToLink = (request: ChainPages & { readonly point: Pointed }): ChainLink =>
  request.point.kind === "rule"
    ? mapRuleToLink({ ...request, rule: request.point.rule })
    : mapPrincipleToLink({ ...request, principle: request.point.principle });

const mapRecipeToLink = (request: ChainPages & { readonly recipe: Recipe }): ChainLink => {
  const name = ownedNameText(request.recipe);
  const sourceFile =
    request.catalogue.recipes.find((recipe) => ownedNameText(recipe) === name)?.sourceFile ??
    request.recipe.sourceFile;
  return {
    kind: "recipe",
    name,
    page: sourceFile === undefined ? undefined : request.showPage({ target: sourceFile }),
    title: request.recipe.title,
  };
};

const mapCorrectUseToLink = (
  request: ChainPages & { readonly symptom: Symptom; readonly use: CorrectUse },
): ChainLink => ({
  kind: "correct-use",
  name: request.use.kind.name,
  page: mapSymptomToSource({ ...request, page: request.symptomPage }),
  title:
    request.use.at === undefined
      ? request.use.situation
      : `${request.use.situation} ${request.use.at}`,
});

const mapSymptomToLinks = (
  request: ChainPages & { readonly symptom: Symptom },
): readonly ChainLink[] => [
  mapSymptomToLink(request),
  ...request.symptom.mayIndicate.flatMap((indication) => [
    mapCaseToLink({ ...request, owing: indication.case }),
    ...indication.points.map((point) => mapPointToLink({ ...request, point })),
  ]),
  ...request.symptom.recipes.map((recipe) => mapRecipeToLink({ ...request, recipe })),
  ...request.symptom.correctUses.map((use) => mapCorrectUseToLink({ ...request, use })),
];

const mapChainToListed = (
  request: ChainPages & { readonly chain: Chain },
): readonly ChainLink[] => {
  const { chain } = request;
  switch (chain.kind) {
    case "check":
      return [
        mapCheckToLink({ ...request, check: chain.check }),
        ...mapSymptomToLinks({ ...request, symptom: chain.symptom }),
      ];
    case "symptom":
      return [
        ...mapSymptomToLinks({ ...request, symptom: chain.symptom }),
        ...chain.checks.map((check) => mapCheckToLink({ ...request, check })),
      ];
    case "rule":
      return [
        mapRuleToLink({ ...request, rule: chain.rule }),
        mapPrincipleToLink({ ...request, principle: chain.rule.principle }),
        ...chain.cases.map((owing) => mapCaseToLink({ ...request, owing })),
        ...chain.symptoms.map((symptom) => mapSymptomToLink({ ...request, symptom })),
      ];
    case "case":
      return [
        mapCaseToLink({ ...request, owing: chain.case }),
        ...chain.case.owes.map((point) => mapPointToLink({ ...request, point })),
        ...chain.symptoms.map((symptom) => mapSymptomToLink({ ...request, symptom })),
      ];
    case "principle":
      return [
        mapPrincipleToLink({ ...request, principle: chain.principle }),
        ...chain.rules.map((rule) => mapRuleToLink({ ...request, rule })),
        ...chain.cases.map((owing) => mapCaseToLink({ ...request, owing })),
        ...chain.symptoms.map((symptom) => mapSymptomToLink({ ...request, symptom })),
      ];
  }
};

export const mapChainToLinks = (
  request: ChainPages & { readonly chain: Chain },
): readonly ChainLink[] =>
  mapChainToListed(request).reduce<readonly ChainLink[]>(
    (kept, link) =>
      link.kind !== "correct-use" &&
      kept.some((earlier) => earlier.kind === link.kind && earlier.name === link.name)
        ? kept
        : [...kept, link],
    [],
  );
