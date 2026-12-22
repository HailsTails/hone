import type { ShownPathOf } from "../../../application/ports/installation/shown-path-of.ts";
import type { SymptomUnheld } from "../../../domain/language-layer/rule-content.ts";
import type {
  Indication,
  Pointed,
  Recipe,
  Symptom,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import { ownedNameText } from "../../../domain/rule-set/rule-set-identity.ts";

export const mapSymptomUnheldToText = (request: { readonly failure: SymptomUnheld }): string =>
  `${ownedNameText(request.failure.symptom)}: the catalogue and the records disagree, since a check, sighting or record names this symptom and no catalogue holds it`;

const lowerFirst = (request: { readonly text: string }): string =>
  `${request.text.charAt(0).toLowerCase()}${request.text.slice(1)}`;

const pointedTitleOf = (request: { readonly point: Pointed }): string =>
  request.point.kind === "rule" ? request.point.rule.title : request.point.principle.title;

const indicatedCaseText = (request: { readonly indication: Indication }): string => {
  const caseText = lowerFirst({ text: request.indication.case.title });
  return request.indication.situation === undefined
    ? caseText
    : `${caseText}: ${request.indication.situation}`;
};

const indicationText = (request: { readonly indication: Indication }): string =>
  `${indicatedCaseText(request)} → ${request.indication.points.map((point) => pointedTitleOf({ point })).join(", ")}`;

const recipeSentence = (request: { readonly recipes: readonly Recipe[] }): string => {
  const titles = request.recipes.map((recipe) => recipe.title);
  if (titles.length === 0) {
    return "";
  }
  return ` ${titles.length === 1 ? "Recipe" : "Recipes"}: ${titles.join("; ")}.`;
};

export const mapSymptomToPage = (request: {
  readonly symptom: Pick<Symptom, "sourceFile">;
  readonly showPage: ShownPathOf;
}): string | undefined =>
  request.symptom.sourceFile === undefined
    ? undefined
    : request.showPage({ target: request.symptom.sourceFile });

type PrintedSymptom = Pick<
  Symptom,
  "name" | "title" | "mayIndicate" | "breachUsuallySits" | "recipes" | "sourceFile"
>;

export const mapSymptomToLine = (request: {
  readonly symptom: PrintedSymptom;
  readonly showPage: ShownPathOf;
}): string => {
  const { symptom } = request;
  const indications = symptom.mayIndicate
    .map((indication) => indicationText({ indication }))
    .join("; ");
  const page = mapSymptomToPage(request);
  const reading = page === undefined ? "" : ` Read ${page}`;
  return `${symptom.name}: ${symptom.title}. May indicate: ${indications}. The breach usually sits ${symptom.breachUsuallySits}.${recipeSentence(symptom)}${reading}`;
};
