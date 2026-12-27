import type {
  AuthoriseOutcome,
  Authorising,
  EvidenceRepointing,
} from "../../../application/ports/authorising.ts";
import type { UnansweringRecord } from "../../../domain/records/answering/answering.ts";
import type { IncreasedTotal } from "../../../domain/records/answering/check-totals.ts";
import { type DebtOutcome, debtAddressOf } from "../../../domain/records/debt/debt-effects.ts";
import { siteAddressText } from "../../../domain/records/debt/debt-sites.ts";
import type { PrunableDebt, PrunedReason } from "../../../domain/records/debt/prunable-debt.ts";
import type { RecountedDebt } from "../../../domain/records/debt/recounted-debt.ts";
import type { UnrecordableBecause } from "../../../domain/records/debt/unrecordable-site.ts";
import type { Debt } from "../../../domain/records/hone-records/hone-record.ts";
import type { RecordRepointing } from "../../../domain/records/hone-records/records-edit.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import { ownedNameText, type OwnedName } from "../../../domain/rule-set/rule-set-identity.ts";
import type { ScriptOptionCause } from "../../../domain/runner/runner-result-types.ts";
import { SETTINGS_FILE_NAME } from "../../../domain/settings/settings-file.ts";
import { NESTED_CONFIGURATION_ISSUE } from "../../command-line/nested-configuration-issue.ts";
import { counted } from "../printed-text.ts";
import { mapIncreasedToLine } from "./debt-lines.ts";
import {
  recordPlaceText,
  recordsFileText,
  recordSubjectText,
  mapRefusalToText,
  mapRefusedToLines,
} from "./record-lines.ts";
import { scriptOptionAdviceOf } from "./script-option-advice.ts";

const NO_DETAIL = "";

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

const mapOutcomeToDetail = (request: { readonly outcome: DebtOutcome }): string => {
  const { outcome } = request;
  switch (outcome.effect) {
    case "recorded":
      return NO_DETAIL;
    case "already-recorded":
      return `${recordsFileText({ file: outcome.heldIn })} already holds debt on this symptom and file; the check says why it does not answer`;
    case "left":
      return `under --leave ${outcome.under}; record it as an authorised location with a why chain, or fix it`;
    case "nested-configuration":
      return `the file loads the ${outcome.engine} configuration in ${outcome.folder}, and ${outcome.selectionFolder} holds its own ${SETTINGS_FILE_NAME}. The parent projection cannot apply debt there (${NESTED_CONFIGURATION_ISSUE}). Fix the finding or govern the folder from this repository`;
    case "unrecordable":
      return unrecordableDetailOf({ because: outcome.because });
  }
};

const withDetail = (request: { readonly head: string; readonly detail: string }): string =>
  request.detail === NO_DETAIL ? request.head : `${request.head}: ${request.detail}`;

export const debtOutcomeLine = (request: { readonly outcome: DebtOutcome }): string =>
  withDetail({
    head: `${siteAddressText({ site: request.outcome })} ${request.outcome.effect} ${request.outcome.file}`,
    detail: mapOutcomeToDetail(request),
  });

export const movedRecordLine = (request: { readonly moved: RecordRepointing }): string =>
  `${recordPlaceText(request.moved)} repointed to ${request.moved.file}`;

export const createProjectionUnwrittenLine = (request: {
  readonly projectCommand: string;
}): string =>
  `the records above are written, but writing the projection failed: run ${request.projectCommand} once the failure below is fixed`;

const PRUNED_REASON_TEXT: Readonly<Record<PrunedReason, string>> = {
  paid: "paid",
  forfeited: "forfeited",
  "credited-nothing": "stale",
  "file-gone": "stale, its file is no longer in the repository",
  "file-excluded": "stale, its file is excluded by the settings",
  "file-fixture": "stale, its file is in a fixture folder",
  "file-vendored": "stale, its file is in a folder declared vendored",
  "file-generated": "stale, its file is declared generated",
  "file-in-nested-repository": "stale, its file is in a folder with its own hone.config.json",
};

export const prunedDebtLine = (request: { readonly pruned: PrunableDebt }): string =>
  `${debtAddressOf({ debt: request.pruned.debt })} removed ${request.pruned.debt.file}: ${PRUNED_REASON_TEXT[request.pruned.reason]}`;

export const prunedRecordLine = (request: { readonly stale: UnansweringRecord }): string =>
  `${recordSubjectText(request.stale.placed)} removed: ${PRUNED_REASON_TEXT[request.stale.reason]}`;

const mapCountChangeToText = (request: {
  readonly debt: Debt;
  readonly findings: number;
}): string => {
  const { debt, findings } = request;
  const written = counted({ count: findings, noun: "finding" });
  return debt.findings === undefined
    ? `counted ${debt.file}: ${written}`
    : `recounted ${debt.file}: from ${debt.findings} to ${written}`;
};

export const mapRecountedToLine = (request: { readonly recounted: RecountedDebt }): string => {
  const { recounted } = request;
  const address = debtAddressOf({ debt: recounted.debt });
  return "findings" in recounted
    ? `${address} ${mapCountChangeToText(recounted)}`
    : `${address} replaced in ${recounted.debt.file} by ${recounted.checks.map(({ check, findings }) => `${check} ${counted({ count: findings, noun: "finding" })}`).join(", ")}`;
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
        (refusal) => `${address} refused ${file}: ${mapRefusalToText({ refusal })}`,
      );
  }
};

const mapRepointingToLines = (request: {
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
    case "held-refused":
      return repointing.refused
        .flatMap((refused) => mapRefusedToLines({ refused }))
        .map((line) => `${address} refused ${file}: a record that may hold it is refused: ${line}`);
    case "held-carried":
      return [
        `${address} refused ${file}: ${recordPlaceText({ place: repointing.place })} is carried from version 1`,
      ];
    case "not-repointable":
      return repointing.differing.map(
        (path) => `${address} refused ${file}: ${path.join(".")} differs`,
      );
    case "refused":
      return repointing.refusals.map(
        (refusal) => `${address} refused ${file}: ${mapRefusalToText({ refusal })}`,
      );
  }
};

export const mapAuthoriseOutcomeToLines = (request: {
  readonly answers: OwnedName;
  readonly file: RepoPath;
  readonly outcome: AuthoriseOutcome;
}): readonly string[] => {
  const { file, outcome } = request;
  const address = ownedNameText(request.answers);
  switch (outcome.intent) {
    case "add":
      return authorisingLines({ address, file, authorising: outcome.authorising });
    case "repoint":
      return mapRepointingToLines({ address, file, repointing: outcome.repointing });
  }
};

export const mapIncreasedToRecordDebtLine = (request: {
  readonly increased: IncreasedTotal;
}): string =>
  `${mapIncreasedToLine(request)}; under no-new-findings no debt is recorded past the landing total`;
