import type { ShownPathOf } from "../../../application/ports/installation/shown-path-of.ts";
import {
  type CheckSite,
  mapCheckSiteToText,
  locateCheckSite,
} from "../../../domain/finding/check-site.ts";
import type { AttributedCheckException, CheckFinding } from "../../../domain/finding/governance.ts";
import { qualifiedCheckAddressOf } from "../../../domain/language-layer/check-address.ts";
import {
  type CheckEngines,
  type HeldCheck,
  mapSymptomToPoints,
  type ObservedCheckMiss,
  type RuleContent,
} from "../../../domain/language-layer/rule-content.ts";
import { mapSpecificsToReported } from "../../../domain/language-layer/specifics.ts";
import {
  type Check,
  type CheckAddress,
  type CorrectUse,
  mapPointsToNames,
  type RecipeExample,
} from "../../../domain/language-layer/symptom-catalogue.ts";
import type {
  AnsweredFinding,
  HeldException,
} from "../../../domain/records/answering/answering.ts";
import { mapPlacedRecordsToDebtHolding } from "../../../domain/records/hone-records/placed-debt.ts";
import type {
  CheckEdition,
  CheckForfeiture,
  OverrideStanding,
} from "../../../domain/report/run-report.ts";
import type { Result } from "../../../domain/result.ts";
import { ownedNameText } from "../../../domain/rule-set/rule-set-identity.ts";
import type { OtherWriters } from "../../../domain/runner/check-observations.ts";
import type { CheckInlineReach } from "../../../domain/runner/check-observations.ts";
import type { JudgingConvention } from "../../../domain/runner/check-observations.ts";
import { mapRemedyToForm } from "../../../domain/runner/remedy-form.ts";
import type {
  Remedy,
  ScriptOptionCause,
  UnresolvedReference,
} from "../../../domain/runner/runner-result-types.ts";
import type { IdentifierCasingChoices } from "../../../domain/settings/casing.ts";
import type { TestFileNames } from "../../../domain/settings/test-files.ts";
import { onOneLine } from "../printed-text.ts";
import { referencesText } from "../records/record-lines.ts";
import { scriptOptionAdviceOf } from "../records/script-option-advice.ts";
import { mapSymptomToPage } from "../symptoms/symptom-lines.ts";

const mapFindingToSpecificsText = (request: { readonly finding: CheckFinding }): string =>
  mapSpecificsToReported({ specifics: request.finding.specifics ?? {} })
    .map(({ specific, reported }) => ` ${specific}: ${reported}`)
    .join("");

const mapOtherWritersToText = (writers: OtherWriters): string =>
  writers.more === 0
    ? ` also written in: ${writers.files.join(", ")}`
    : ` also written in: ${writers.files.join(", ")} and ${writers.more} more`;

const mapFindingToAlsoWrittenInText = (request: { readonly finding: CheckFinding }): string =>
  request.finding.alsoWrittenIn === undefined
    ? ""
    : mapOtherWritersToText(request.finding.alsoWrittenIn);

const mapIdentifierCasingsToText = (casings: IdentifierCasingChoices): string =>
  Object.entries(casings)
    .map(([kind, choices]) => `${kind} in ${choices.join(" or ")}`)
    .join(", ");

const mapTestFileNamesToText = (names: TestFileNames): string =>
  [
    { setting: "suffixes", values: names.suffixes },
    { setting: "testFolders", values: names.folders },
    { setting: "integrationSuffixes", values: names.integrationSuffixes },
  ]
    .filter(({ values }) => values.length > 0)
    .map(({ setting, values }) => `${setting} ${values.join(" or ")}`)
    .join(", ");

const mapConventionToText = (convention: JudgingConvention): string => {
  switch (convention.reach) {
    case "files":
      return `casing of ${convention.folder}, files in ${convention.casings.join(" or ")}`;
    case "identifiers":
      return `casing of ${convention.folder}, ${mapIdentifierCasingsToText(convention.casings)}, any other kind in Hone's default`;
    case "test-files":
      return `testFiles of ${convention.names.within}, ${mapTestFileNamesToText(convention.names)}`;
  }
};

const mapFindingToJudgedByText = (request: { readonly finding: CheckFinding }): string => {
  const { judgedBy } = request.finding;
  return judgedBy === undefined ? "" : ` judged by: ${mapConventionToText(judgedBy)}`;
};

const createLocatedText = (request: {
  readonly site: CheckSite;
  readonly finding: CheckFinding;
}): string =>
  `${mapCheckSiteToText(request)} ${request.finding.file}:${request.finding.anchor.line}:${request.finding.anchor.column} ${onOneLine({ text: request.finding.snippet })}${mapFindingToSpecificsText(request)}${mapFindingToAlsoWrittenInText(request)}${mapFindingToJudgedByText(request)}`;

type NotedCheck = HeldCheck<"ruleSet" | "name" | "sourceFile" | "mayIndicate" | "correctUses">;

export type NotedContent = Pick<RuleContent, "examplesOfForm" | "formHome" | "symptom">;

export type NotedEngines = Pick<CheckEngines<NotedCheck>, "checkOnEngine">;

const mapCorrectUseToText = (request: { readonly use: CorrectUse }): string => {
  const { kind, situation, at } = request.use;
  return at === undefined ? `${kind.name} (${situation})` : `${kind.name} (${situation}) ${at}`;
};

const mapCorrectUsesToText = (request: { readonly correctUses: readonly CorrectUse[] }): string =>
  request.correctUses.length === 0
    ? ""
    : ` correct uses: ${request.correctUses.map((use) => mapCorrectUseToText({ use })).join("; ")}`;

const mapCheckToSymptomNote = (request: {
  readonly check: Result<NotedCheck, ObservedCheckMiss>;
  readonly showPage: ShownPathOf;
}): string => {
  if (request.check.outcome === "failed") return "";
  const symptom = request.check.value.heldSymptom;
  const page = mapSymptomToPage({ symptom, showPage: request.showPage });
  const source = page === undefined ? "" : ` (${page})`;
  const indicated = mapPointsToNames({ points: mapSymptomToPoints({ symptom }) }).join(", ");
  return ` symptom: ${ownedNameText(symptom)}${source} may indicate: ${indicated}${mapCorrectUsesToText({ correctUses: symptom.correctUses })}`;
};

const mapExamplesToText = (request: {
  readonly examples: readonly RecipeExample[];
  readonly showPage: ShownPathOf;
}): string =>
  request.examples.length === 0
    ? ""
    : ` (${request.examples.map(({ page }) => request.showPage({ target: page })).join(", ")})`;

const mapUnresolvedReferenceToText = (request: {
  readonly reason: UnresolvedReference;
}): string => {
  const { reason } = request;
  switch (reason.kind) {
    case "reference-missing":
      return `reference ${reason.reference} is missing`;
    case "reference-ambiguous":
      return `reference ${reason.reference} matches ${reason.matches.join(", ")} by case`;
    case "reference-cycle":
      return `references form a cycle: ${reason.chain.join(", ")}`;
    case "config-diagnostic":
      return reason.diagnostics
        .map(({ code, message }) => `TS${code} ${onOneLine({ text: message.text })}`)
        .join("; ");
  }
};

const mapReasonToText = (request: { readonly remedy: Remedy }): string =>
  "unresolved" in request.remedy
    ? ` reason: ${mapUnresolvedReferenceToText({ reason: request.remedy.unresolved })}`
    : "";

const mapCheckToFixNote = (request: {
  readonly check: Result<Check, ObservedCheckMiss>;
  readonly content: Pick<NotedContent, "examplesOfForm" | "formHome">;
  readonly showPage: ShownPathOf;
  readonly finding: CheckFinding;
}): string => {
  const {
    check,
    content,
    finding: { remedy },
  } = request;
  if (check.outcome === "failed" || remedy === undefined) return "";
  const form = mapRemedyToForm(remedy);
  const home = content.formHome({ check: check.value, form }) ?? check.value;
  const examples = content.examplesOfForm({ check: home, form });
  const declared = home.forms.find(({ name }) => name === form);
  const fix =
    declared === undefined || "missing" in declared
      ? ""
      : ` fix: ${onOneLine({ text: declared.fix })}`;
  return ` form: ${form} (${request.showPage({ target: home.page })}#${form})${fix}${mapReasonToText({ remedy })}${mapExamplesToText({ examples, showPage: request.showPage })}`;
};

export const mapFindingToLine = (request: {
  readonly finding: CheckFinding;
  readonly showPage: ShownPathOf;
  readonly content: NotedContent;
  readonly engines: NotedEngines;
}): string => {
  const { check, site } = locateCheckSite({
    observation: request.finding,
    engines: request.engines,
  });
  return `${createLocatedText({ site, finding: request.finding })}${mapCheckToSymptomNote({ ...request, check })}${mapCheckToFixNote({ ...request, check })}`;
};

export const mapAnsweredToLine = (request: {
  readonly answered: AnsweredFinding;
  readonly content: NotedContent;
  readonly engines: NotedEngines;
  readonly showPage: ShownPathOf;
}): string => {
  const { finding, by } = request.answered;
  const { check, site } = locateCheckSite({ observation: finding, engines: request.engines });
  const owedFix =
    mapPlacedRecordsToDebtHolding(by) === "holds-debt"
      ? mapCheckToFixNote({ ...request, check, finding })
      : "";
  return `${createLocatedText({ site, finding })}${owedFix}${referencesText({ lead: "answered by", records: by })}`;
};

export const editionLine = (request: { readonly reading: CheckEdition }): string =>
  `${qualifiedCheckAddressOf(request.reading)} ${request.reading.engine.name} edition ${request.reading.edition} of ${request.reading.latest}`;

const mapStandingToNote = (request: { readonly standing: OverrideStanding }): string => {
  switch (request.standing.standing) {
    case "applied":
      return "";
    case "replaced":
      return `, not applied: --forfeiture ${request.standing.by} replaces every check's override for this run`;
    case "left-to-another-run":
      return ", not applied: this run leaves forfeiture to another run";
    case "left-to-a-later-change":
      return ", not applied: this run leaves forfeiture to a later change";
  }
};

export const mapForfeitureToLine = (request: { readonly reading: CheckForfeiture }): string =>
  `${qualifiedCheckAddressOf(request.reading)} forfeiture ${request.reading.forfeiture}${mapStandingToNote({ standing: request.reading })}`;

export const mapCheckToLine = (request: { readonly check: CheckAddress }): string =>
  qualifiedCheckAddressOf(request);

export const mapCheckToNotRunLine = (request: { readonly check: CheckAddress }): string =>
  `${qualifiedCheckAddressOf(request)} adopted, engine not run: enforced by review`;

const INLINE_REACH_NOTE: Readonly<Record<CheckInlineReach, string>> = {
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

export const mapExceptionToUnrecordedLine = (request: {
  readonly engines: Pick<CheckEngines, "checkOnEngine">;
  readonly exception: AttributedCheckException;
}): string => {
  const { site } = locateCheckSite({ engines: request.engines, observation: request.exception });
  return `${mapCheckSiteToText({ site })} ${request.exception.kind} ${unrecordedDetail(request)}`;
};

export const mapHeldExceptionToLine = (request: {
  readonly engines: Pick<CheckEngines, "checkOnEngine">;
  readonly held: HeldException;
}): string => {
  const { exception, by } = request.held;
  const { site } = locateCheckSite({ engines: request.engines, observation: exception });
  return `${mapCheckSiteToText({ site })} ${exception.kind} ${inlineDisableDetail({ exception })}${referencesText({ lead: "held by", records: by })}`;
};
