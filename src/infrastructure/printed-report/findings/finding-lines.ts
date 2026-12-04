import type { ShownPathOf } from "../../../application/ports/installation/shown-path-of.ts";
import {
  type CheckSite,
  checkSiteText,
  locateRenderedFinding,
  locateNativeException,
  nativeSitesOf,
} from "../../../domain/finding/check-site.ts";
import type { AttributedCheckException, CheckFinding } from "../../../domain/finding/governance.ts";
import { qualifiedCheckAddressOf } from "../../../domain/language-layer/check-address.ts";
import {
  type ExampleAddress,
  mapAddressToSymptom,
  type RuleContent,
  type CheckEngines,
  type ObservedCheckMiss,
} from "../../../domain/language-layer/rule-content.ts";
import { mapSpecificsToReported } from "../../../domain/language-layer/specifics.ts";
import {
  type Check,
  mapPointsToNames,
  type SymptomCatalogue,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  AnsweredFinding,
  HeldException,
} from "../../../domain/records/answering/answering.ts";
import type { CheckEdition } from "../../../domain/report/run-report.ts";
import type { Result } from "../../../domain/result.ts";
import type { ScriptOptionCause } from "../../../domain/runner/runner-result-types.ts";
import { onOneLine } from "../printed-text.ts";
import { referencesText } from "../records/record-lines.ts";
import { scriptOptionAdviceOf } from "../records/script-option-advice.ts";
import { symptomSourceOf, symptomUnheldText } from "../symptoms/symptom-lines.ts";

type CatalogueRequest = { readonly catalogue: SymptomCatalogue };

const mapFindingToSpecificsText = (request: { readonly finding: CheckFinding }): string =>
  mapSpecificsToReported({ specifics: request.finding.specifics ?? {} })
    .map(({ specific, reported }) => ` ${specific}: ${reported}`)
    .join("");

const locatedText = (request: {
  readonly site: CheckSite;
  readonly finding: CheckFinding;
}): string =>
  `${checkSiteText(request)} ${request.finding.file}:${request.finding.anchor.line}:${request.finding.anchor.column} ${onOneLine({ text: request.finding.snippet })}${mapFindingToSpecificsText(request)}`;

export type NotedContent = Pick<
  RuleContent<"name" | "sourceFile">,
  "symptoms" | "pointsOfSymptom" | "examplesOfForm" | "recipe"
> &
  CheckEngines;

const symptomNote = (request: {
  readonly site: CheckSite;
  readonly symptomPage: string;
  readonly showPage: ShownPathOf;
  readonly content: NotedContent;
}): string => {
  if (request.site.sited !== "check") return "";
  const found = mapAddressToSymptom({
    content: request.content,
    symptom: request.site.address.symptom,
  });
  if (found.outcome === "failed") return ` ${symptomUnheldText({ failure: found.error })}`;
  const points = request.content.pointsOfSymptom(request.site.address.symptom);
  if (points.outcome === "failed") return ` ${symptomUnheldText({ failure: points.error })}`;
  const symptom = found.value;
  const source = symptomSourceOf({
    symptom,
    page: request.symptomPage,
    showPage: request.showPage,
  });
  const indicated = mapPointsToNames({ points: points.value }).join(", ");
  return ` symptom: ${symptom.name} (${source}) may indicate: ${indicated}`;
};

const RECIPE_PAGE_EXTENSION = ".md";

type ExampleContent = { readonly content: Pick<RuleContent, "recipe"> };

const mapExampleToText = (
  request: ExampleContent & {
    readonly example: ExampleAddress;
    readonly showPage: ShownPathOf;
  },
): string => {
  const { recipe, anchor } = request.example;
  const held = request.content.recipe(recipe);
  const sourceFile = held.outcome === "ok" ? held.value.sourceFile : undefined;
  return `${request.showPage({ target: sourceFile ?? `${recipe.name}${RECIPE_PAGE_EXTENSION}` })}#${anchor}`;
};

const mapExamplesToText = (
  request: ExampleContent & {
    readonly examples: readonly ExampleAddress[];
    readonly showPage: ShownPathOf;
  },
): string =>
  request.examples.length === 0
    ? ""
    : ` (${request.examples.map((example) => mapExampleToText({ ...request, example })).join(", ")})`;

const fixNote = (request: {
  readonly check: Result<Check, ObservedCheckMiss>;
  readonly content: Pick<NotedContent, "examplesOfForm" | "recipe">;
  readonly showPage: ShownPathOf;
  readonly finding: CheckFinding;
}): string => {
  const {
    check,
    content,
    finding: { remedy },
  } = request;
  if (check.outcome === "failed" || remedy === undefined) return "";
  const examples = content.examplesOfForm({ check: check.value, form: remedy.form });
  return ` form: ${remedy.form} (${request.showPage({ target: check.value.page })}#${remedy.form}) fix: ${onOneLine({ text: remedy.fix })}${mapExamplesToText({ content, examples, showPage: request.showPage })}`;
};

export const findingLine = (request: {
  readonly finding: CheckFinding;
  readonly symptomPage: string;
  readonly showPage: ShownPathOf;
  readonly content: NotedContent;
}): string => {
  const { check, site } = locateRenderedFinding({
    finding: request.finding,
    engines: request.content,
  });
  return `${locatedText({ site, finding: request.finding })}${symptomNote({ ...request, site })}${fixNote({ ...request, check })}`;
};

export const answeredLine = (request: {
  readonly answered: AnsweredFinding;
  readonly content: NotedContent;
  readonly showPage: ShownPathOf;
}): string => {
  const { finding, by } = request.answered;
  const { check, site } = locateRenderedFinding({ finding, engines: request.content });
  const owedFix = by.some((placed) => placed.record.kind === "debt")
    ? fixNote({ ...request, check, finding })
    : "";
  return `${locatedText({ site, finding })}${owedFix}${referencesText({ lead: "answered by", records: by })}`;
};

export const editionLine = (request: { readonly reading: CheckEdition }): string =>
  `${qualifiedCheckAddressOf(request.reading)} ${request.reading.engine.name} edition ${request.reading.edition} of ${request.reading.latest}`;

export const checkLine = (request: { readonly check: Check }): string =>
  qualifiedCheckAddressOf(request);

export const notRunLine = (request: { readonly check: Check }): string =>
  `${qualifiedCheckAddressOf(request)} adopted, engine not run: enforced by review`;

const INLINE_REACH_NOTE: Readonly<Record<"one-check" | "every-selected-check", string>> = {
  "one-check": "",
  "every-selected-check": " names no rule and escapes every selected check",
};

const scriptOptionNote = (request: { readonly cause: ScriptOptionCause }): string => {
  const { problem, fix } = scriptOptionAdviceOf(request);
  return request.cause.kind === "weakens-run" ? ` ${problem}: ${fix}` : `: ${problem}; ${fix}`;
};

const inlineDetail = (request: {
  readonly exception: { readonly file: string; readonly line: number; readonly text: string };
}): string =>
  `${request.exception.file}:${request.exception.line} ${onOneLine({ text: request.exception.text })}`;

const inlineDisableDetail = (request: {
  readonly exception: Extract<AttributedCheckException, { readonly kind: "inline-disable" }>;
}): string => `${inlineDetail(request)}${INLINE_REACH_NOTE[request.exception.reach]}`;

const unrecordedDetail = (request: { readonly exception: AttributedCheckException }): string => {
  const { exception } = request;
  switch (exception.kind) {
    case "ignore":
    case "config-override":
      return exception.file;
    case "suppression-entry":
      return `${exception.file} ${exception.location}`;
    case "inline-disable":
      return inlineDisableDetail({ exception });
    case "inline-rule-config":
      return inlineDetail({ exception });
    case "command-line-option":
      return `${exception.location} ${onOneLine({ text: exception.script })} ${onOneLine({ text: exception.option })}${scriptOptionNote({ cause: exception.cause })}`;
  }
};

export const unrecordedLines = (request: {
  readonly engines: CheckEngines;
  readonly exception: AttributedCheckException;
}): readonly string[] =>
  nativeSitesOf(request).map(
    (site) => `${checkSiteText({ site })} ${request.exception.kind} ${unrecordedDetail(request)}`,
  );

export const heldLine = (request: {
  readonly engines: CheckEngines;
  readonly held: HeldException;
}): string => {
  const { exception, by } = request.held;
  return `${checkSiteText({ site: locateNativeException({ engines: request.engines, exception }) })} ${exception.kind} ${inlineDisableDetail({ exception })}${referencesText({ lead: "held by", records: by })}`;
};
