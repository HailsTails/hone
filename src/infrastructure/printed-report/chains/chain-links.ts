import type { ShownPathOf } from "../../../application/ports/installation/shown-path-of.ts";
import { qualifiedCheckAddressOf } from "../../../domain/language-layer/check-address.ts";
import type { Chain } from "../../../domain/language-layer/rule-chain.ts";
import type { RuleContent, SymptomLinks } from "../../../domain/language-layer/rule-content.ts";
import type {
  CheckAddress,
  CorrectUse,
  PointAddress,
  SymptomAddress,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type { Result } from "../../../domain/result.ts";
import { type OwnedName, ownedNameText } from "../../../domain/rule-set/rule-set-identity.ts";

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

export type ChainPageContent = Pick<
  RuleContent,
  "check" | "symptom" | "rule" | "case" | "principle" | "recipe"
>;

export type ChainPages = {
  readonly content: ChainPageContent;
  readonly showPage: ShownPathOf;
};

type Titled = { readonly sourceFile?: string; readonly title: string };

const mapHeldToLink = (request: {
  readonly kind: ChainLinkKind;
  readonly name: string;
  readonly held: Result<Titled, unknown>;
  readonly showPage: ShownPathOf;
}): ChainLink => {
  const { kind, name, held } = request;
  if (held.outcome === "failed") {
    return { kind, name, page: undefined, title: undefined };
  }
  const { sourceFile, title } = held.value;
  return {
    kind,
    name,
    page: sourceFile === undefined ? undefined : request.showPage({ target: sourceFile }),
    title,
  };
};

const mapCheckToLink = (request: ChainPages & { readonly check: CheckAddress }): ChainLink => {
  const held = request.content.check(request.check);
  return {
    kind: "check",
    name: qualifiedCheckAddressOf(request),
    page: held.outcome === "failed" ? undefined : request.showPage({ target: held.value.page }),
    title: undefined,
  };
};

const mapSymptomToLink = (request: ChainPages & { readonly symptom: SymptomAddress }): ChainLink =>
  mapHeldToLink({
    kind: "symptom",
    name: ownedNameText(request.symptom),
    held: request.content.symptom(request.symptom),
    showPage: request.showPage,
  });

const mapPrincipleToLink = (request: ChainPages & { readonly principle: OwnedName }): ChainLink =>
  mapHeldToLink({
    kind: "principle",
    name: ownedNameText(request.principle),
    held: request.content.principle(request.principle),
    showPage: request.showPage,
  });

const mapRuleToLink = (request: ChainPages & { readonly rule: OwnedName }): ChainLink =>
  mapHeldToLink({
    kind: "rule",
    name: ownedNameText(request.rule),
    held: request.content.rule(request.rule),
    showPage: request.showPage,
  });

const mapCaseToLink = (request: ChainPages & { readonly owing: OwnedName }): ChainLink =>
  mapHeldToLink({
    kind: "case",
    name: ownedNameText(request.owing),
    held: request.content.case(request.owing),
    showPage: request.showPage,
  });

const mapRecipeToLink = (request: ChainPages & { readonly recipe: OwnedName }): ChainLink =>
  mapHeldToLink({
    kind: "recipe",
    name: ownedNameText(request.recipe),
    held: request.content.recipe(request.recipe),
    showPage: request.showPage,
  });

const mapPointToLink = (request: ChainPages & { readonly point: PointAddress }): ChainLink =>
  request.point.kind === "rule"
    ? mapRuleToLink({ ...request, rule: request.point })
    : mapPrincipleToLink({ ...request, principle: request.point });

const mapCorrectUseToLink = (
  request: ChainPages & { readonly page: string | undefined; readonly use: CorrectUse },
): ChainLink => ({
  kind: "correct-use",
  name: request.use.kind.name,
  page: request.page,
  title:
    request.use.at === undefined
      ? request.use.situation
      : `${request.use.situation} ${request.use.at}`,
});

const mapSymptomToCorrectUseLinks = (
  request: ChainPages & { readonly symptom: SymptomAddress },
): readonly ChainLink[] => {
  const held = request.content.symptom(request.symptom);
  if (held.outcome === "failed") {
    return [];
  }
  const { page } = mapSymptomToLink(request);
  return held.value.correctUses.map((use) => mapCorrectUseToLink({ ...request, page, use }));
};

const mapSymptomToLinks = (
  request: ChainPages & { readonly links: SymptomLinks },
): readonly ChainLink[] => {
  const { links, ...pages } = request;
  return [
    mapSymptomToLink({ ...pages, symptom: links.symptom }),
    ...links.indications.flatMap((indication) => [
      mapCaseToLink({ ...pages, owing: indication.case }),
      ...indication.points.map((point) => mapPointToLink({ ...pages, point })),
    ]),
    ...links.recipes.map((recipe) => mapRecipeToLink({ ...pages, recipe })),
    ...mapSymptomToCorrectUseLinks({ ...pages, symptom: links.symptom }),
  ];
};

const mapChainToListed = (
  request: ChainPages & { readonly chain: Chain },
): readonly ChainLink[] => {
  const { chain, ...pages } = request;
  switch (chain.kind) {
    case "check":
      return [
        mapCheckToLink({ ...pages, check: chain.check }),
        ...mapSymptomToLinks({ ...pages, links: chain.symptom }),
      ];
    case "symptom":
      return [
        ...mapSymptomToLinks({ ...pages, links: chain.symptom }),
        ...chain.checks.map((check) => mapCheckToLink({ ...pages, check })),
      ];
    case "rule":
      return [
        mapRuleToLink({ ...pages, rule: chain.rule }),
        mapPrincipleToLink({ ...pages, principle: chain.principle }),
        ...chain.cases.map((owing) => mapCaseToLink({ ...pages, owing })),
        ...chain.symptoms.map((symptom) => mapSymptomToLink({ ...pages, symptom })),
      ];
    case "case":
      return [
        mapCaseToLink({ ...pages, owing: chain.case }),
        ...chain.owes.map((point) => mapPointToLink({ ...pages, point })),
        ...chain.symptoms.map((symptom) => mapSymptomToLink({ ...pages, symptom })),
      ];
    case "principle":
      return [
        mapPrincipleToLink({ ...pages, principle: chain.principle }),
        ...chain.rules.map((rule) => mapRuleToLink({ ...pages, rule })),
        ...chain.cases.map((owing) => mapCaseToLink({ ...pages, owing })),
        ...chain.symptoms.map((symptom) => mapSymptomToLink({ ...pages, symptom })),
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
