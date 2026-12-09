import type {
  AuthoriseOutcome,
  Authorising,
  EvidenceRepointing,
} from "../../../application/ports/authorising.ts";
import type { UnansweringRecord } from "../../../domain/records/answering/answering.ts";
import type { IncreasedTotal } from "../../../domain/records/answering/check-totals.ts";
import {
  type DebtEffect,
  type DebtOutcome,
  debtAddressOf,
} from "../../../domain/records/debt/debt-effects.ts";
import { siteAddressText } from "../../../domain/records/debt/debt-sites.ts";
import type { PrunableDebt, PrunedReason } from "../../../domain/records/debt/prunable-debt.ts";
import type {
  RecountedDebt,
  UnraisedBecause,
  UnraisedDebt,
} from "../../../domain/records/debt/recounted-debt.ts";
import type { UnrecordableBecause } from "../../../domain/records/debt/unrecordable-site.ts";
import type { RecordRepointing } from "../../../domain/records/hone-records/records-edit.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { ScriptOptionCause } from "../../../domain/runner/runner-result-types.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import { NESTED_CONFIGURATION_ISSUE } from "../../command-line/nested-configuration-issue.ts";
import { counted } from "../printed-text.ts";
import { mapIncreasedToLine } from "./debt-lines.ts";
import {
  recordPlaceText,
  recordsFileText,
  recordSubjectText,
  refusalText,
} from "./record-lines.ts";
import { scriptOptionAdviceOf } from "./script-option-advice.ts";

const NO_DETAIL = "";

type RecordableOrigin = Extract<DebtEffect, { readonly effect: "touched" }>["of"];

const TOUCHED_DETAIL: Readonly<Record<RecordableOrigin, string>> = {
  finding:
    "this change created or changed the file, so this run would forfeit debt on it; fix the finding there",
  "native-exception":
    "this change created or changed the file, so this run would forfeit debt on it; fix what the comment hides, then remove the comment",
};

const UNRECORDABLE_DETAIL: Readonly<
  Record<Exclude<UnrecordableBecause["kind"], "command-line-option">, string>
> = {
  "no-check":
    "the catalogue gives this finding no symptom or check to record debt against; fix the finding",
  "no-run": "the engine that reported this finding has no run result to record debt against",
  ignore:
    "an ESLint ignore leaves the file out of the team's lint run, which no record can hold; Hone's run checked the file and recorded what it found there as debt, so what is left is the ignore: remove it, or, if the file is generated or vendored and not yours to hold to the checks, list it in exclude in hone.config.json so Hone's setting and the team's ignore agree",
  "inline-rule-config":
    "a comment that sets a rule's configuration changes what the rule checks, which no record can hold; remove the comment",
  "suppression-entry":
    "an entry in the suppressions file hides a finding from the team's lint run, which no record can hold; Hone's run still finds it and records it as debt, so remove the entry from the suppressions file",
  "config-override":
    "an override in the ESLint configuration turns the check down for this file, which no record can hold; where debt holds the check the projection already turns it off, so remove the override or narrow it to the files that need it",
  "inline-disable":
    "no record of this engine holds this comment; fix the code, or remove the comment",
};

const scriptOptionDetailOf = (request: { readonly cause: ScriptOptionCause }): string => {
  const { problem, fix } = scriptOptionAdviceOf(request);
  return `${request.cause.kind === "weakens-run" ? "a lint-script option " : ""}${problem}; ${fix}`;
};

const unrecordableDetailOf = (request: { readonly because: UnrecordableBecause }): string => {
  const { because } = request;
  return because.kind === "command-line-option"
    ? scriptOptionDetailOf({ cause: because.cause })
    : UNRECORDABLE_DETAIL[because.kind];
};

const detailOf = (request: { readonly outcome: DebtOutcome }): string => {
  const { outcome } = request;
  switch (outcome.effect) {
    case "recorded":
      return NO_DETAIL;
    case "already-recorded":
      return `${recordsFileText({ file: outcome.heldIn })} already holds debt on this symptom and file; the check says why it does not answer`;
    case "left":
      return `under --leave ${outcome.under}; record it as an authorised location with a why chain, or fix it`;
    case "touched":
      return TOUCHED_DETAIL[outcome.of];
    case "nested-configuration":
      return `the file loads the ${outcome.mechanism} configuration in ${outcome.folder}, and ${outcome.selectionFolder} holds its own ${SETTINGS_FILE_NAME}. The parent projection cannot apply debt there (${NESTED_CONFIGURATION_ISSUE}). Fix the finding or govern the folder from this repository`;
    case "unrecordable":
      return unrecordableDetailOf({ because: outcome.because });
  }
};

const withDetail = (request: { readonly head: string; readonly detail: string }): string =>
  request.detail === NO_DETAIL ? request.head : `${request.head}: ${request.detail}`;

export const debtOutcomeLine = (request: { readonly outcome: DebtOutcome }): string =>
  withDetail({
    head: `${siteAddressText({ site: request.outcome })} ${request.outcome.effect} ${request.outcome.file}`,
    detail: detailOf(request),
  });

export const movedRecordLine = (request: { readonly moved: RecordRepointing }): string =>
  `${recordPlaceText(request.moved)} repointed to ${request.moved.file}`;

export const projectNextLine = (request: { readonly projectCommand: string }): string =>
  `run ${request.projectCommand} to put the recorded debt into effect`;

const PRUNED_REASON_TEXT: Readonly<Record<PrunedReason, string>> = {
  paid: "paid",
  forfeited: "forfeited",
  "credited-nothing": "stale",
  "file-gone": "stale, its file is no longer in the repository",
  "file-excluded": "stale, its file is excluded by the settings",
  "file-generated": "stale, its file is declared generated",
  "file-in-nested-repository": "stale, its file is in a folder with its own hone.config.json",
};

export const prunedDebtLine = (request: { readonly pruned: PrunableDebt }): string =>
  `${debtAddressOf({ debt: request.pruned.debt })} removed ${request.pruned.debt.file}: ${PRUNED_REASON_TEXT[request.pruned.reason]}`;

export const prunedRecordLine = (request: { readonly stale: UnansweringRecord }): string =>
  `${recordSubjectText(request.stale.placed)} removed: ${PRUNED_REASON_TEXT[request.stale.reason]}`;

export const mapRecountedToLine = (request: { readonly recounted: RecountedDebt }): string => {
  const { recounted } = request;
  const address = debtAddressOf({ debt: recounted.debt });
  if ("raisedFrom" in recounted) {
    return `${address} raised ${recounted.debt.file}: from ${recounted.raisedFrom} to ${counted({ count: recounted.findings, noun: "finding" })}, counting each inline exception it holds`;
  }
  return "findings" in recounted
    ? `${address} counted ${recounted.debt.file}: ${counted({ count: recounted.findings, noun: "finding" })}`
    : `${address} replaced in ${recounted.debt.file} by ${recounted.checks.map(({ check, findings }) => `${check} ${counted({ count: findings, noun: "finding" })}`).join(", ")}`;
};

const UNRAISED_DETAIL: Readonly<Record<UnraisedBecause, string>> = {
  touched:
    "this change touches the file; raise the count with prune-debt in a change that touches nothing else",
  "beyond-inline-exceptions":
    "the inline exceptions it holds do not explain the difference, so the count is not raised; fix the findings that grew",
  "inline-exceptions-counted":
    "its held count says the count already includes the inline exceptions it holds, so the count is not raised; fix the findings that grew",
};

export const mapUnraisedToLine = (request: { readonly unraised: UnraisedDebt }): string => {
  const { unraised } = request;
  return `${debtAddressOf({ debt: unraised.debt })} left ${unraised.debt.file}: counts ${unraised.recorded}, this run answers ${unraised.answered} with it, ${counted({ count: unraised.inlineExceptions, noun: "inline exception" })} included; ${UNRAISED_DETAIL[unraised.because]}`;
};

const authorisingLines = (request: {
  readonly address: string;
  readonly file: RepoPath;
  readonly authorising: Authorising;
}): readonly string[] => {
  const { address, file, authorising } = request;
  switch (authorising.judged) {
    case "accepted":
      return [`${address} authorised ${file}`];
    case "already-held":
      return [
        `${address} already-authorised ${file}: ${recordsFileText({ file: authorising.heldIn })} already holds this record`,
      ];
    case "refused":
      return authorising.refusals.map(
        (refusal) => `${address} refused ${file}: ${refusalText({ refusal })}`,
      );
  }
};

const evidenceRepointingLines = (request: {
  readonly address: string;
  readonly file: RepoPath;
  readonly repointing: EvidenceRepointing;
}): readonly string[] => {
  const { address, file, repointing } = request;
  switch (repointing.judged) {
    case "repointed":
      return [`${address} repointed ${file}`];
    case "already-held":
      return [
        `${address} already-authorised ${file}: ${recordsFileText({ file: repointing.heldIn })} already holds this record`,
      ];
    case "not-held":
      return [`${address} not-held ${file}`];
    case "not-repointable":
      return repointing.differing.map(
        (path) => `${address} refused ${file}: ${path.join(".")} differs`,
      );
    case "refused":
      return repointing.refusals.map(
        (refusal) => `${address} refused ${file}: ${refusalText({ refusal })}`,
      );
  }
};

export const mapAuthoriseOutcomeToLines = (request: {
  readonly address: string;
  readonly file: RepoPath;
  readonly outcome: AuthoriseOutcome;
}): readonly string[] => {
  const { address, file, outcome } = request;
  switch (outcome.intent) {
    case "add":
      return authorisingLines({ address, file, authorising: outcome.authorising });
    case "repoint":
      return evidenceRepointingLines({ address, file, repointing: outcome.repointing });
  }
};

export const mapIncreasedToRecordDebtLine = (request: {
  readonly increased: IncreasedTotal;
}): string =>
  `${mapIncreasedToLine(request)}; under no-new-findings no debt is recorded past the landing total`;
