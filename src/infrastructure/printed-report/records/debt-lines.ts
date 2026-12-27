import type {
  LackingBinding,
  PaidDebt,
  StaleReason,
  StaleRecord,
} from "../../../domain/records/answering/answering.ts";
import type { IncreasedTotal } from "../../../domain/records/answering/check-totals.ts";
import type { MiscountedDebt } from "../../../domain/records/answering/debt-counts.ts";
import type {
  EditionedSpecific,
  EditionedUnreportedBinding,
} from "../../../domain/records/answering/unreported-editions.ts";
import type { PlacedRecord } from "../../../domain/records/hone-records/hone-record.ts";
import { counted } from "../printed-text.ts";
import { recordSubjectText, referencesText } from "./record-lines.ts";

export type PruneCommand = { readonly pruneCommand: string };

export const mapPaidToLine = (request: PruneCommand & { readonly paid: PaidDebt }): string =>
  `${recordSubjectText(request.paid.debt)}${referencesText({ lead: "answered by", records: request.paid.answeredBy })}; run ${request.pruneCommand} to remove the paid debt`;

const STALE_REASON_TEXT: Readonly<Record<StaleReason, string>> = {
  "credited-nothing": "nothing it holds is found",
  "file-gone": "its file is no longer in the repository",
  "file-excluded": "its file is excluded by the settings, so nothing there was checked",
  "file-fixture": "its file is in a fixture folder, which holds test data no check judges",
  "file-vendored":
    "its file is in a folder declared vendored, so this check leaves it to its outside party",
  "file-generated":
    "its file is declared generated, so the checks it reaches leave it to its outside party",
  "file-in-nested-repository":
    "its file is in a folder with its own hone.config.json, whose own check judges it",
};

const mapMiscountedToLine = (
  request: PruneCommand & { readonly stale: MiscountedDebt },
): string => {
  const { debt, recorded, answered, measured } = request.stale;
  const records = `${recordSubjectText({ record: debt })}; it records ${counted({ count: recorded, noun: "finding" })}`;
  switch (measured) {
    case "every-check":
      return `${records} but answers ${answered}: run ${request.pruneCommand} to write its count`;
    case "some-checks":
      return `${records} but answers at least ${answered}, and a check it reaches could not judge its file: once every check can, run ${request.pruneCommand} to write its count`;
  }
};

export const mapStaleToLine = (request: PruneCommand & { readonly stale: StaleRecord }): string => {
  const { stale } = request;
  if (stale.reason === "miscounted") return mapMiscountedToLine({ ...request, stale });
  return `${recordSubjectText(stale.placed)}; ${STALE_REASON_TEXT[stale.reason]}: run ${request.pruneCommand} to remove it`;
};

export const mapLackingBindingToLine = (
  request: PruneCommand & { readonly lacking: LackingBinding },
): string =>
  `${recordSubjectText(request.lacking.placed)}; its findings report ${request.lacking.lacking.join(" and ")}, which it does not bind: authorise each one it should answer, then run ${request.pruneCommand} to remove it`;

const mapEditionedToText = (request: { readonly editioned: EditionedSpecific }): string => {
  const { specific, check, from } = request.editioned;
  return from === undefined
    ? `it binds ${specific}, which ${check} does not report at the edition it runs`
    : `it binds ${specific}, which ${check} reports from edition ${from}: set its edition to ${from} or later in checkSettings`;
};

export const mapUnreportedBindingToLine = (request: {
  readonly unreported: EditionedUnreportedBinding;
}): string =>
  `${recordSubjectText(request.unreported.placed)}; ${request.unreported.unreported
    .map((editioned) => mapEditionedToText({ editioned }))
    .join("; ")}`;

export const mapForfeitedToLine = (
  request: PruneCommand & { readonly placed: PlacedRecord },
): string =>
  `${recordSubjectText(request.placed)}; this change touched its file, so it no longer answers: fix what it held, then run ${request.pruneCommand} to remove it`;

export const mapIncreasedToLine = (request: { readonly increased: IncreasedTotal }): string => {
  const { check, files, ceiling, observed } = request.increased;
  return `${check} in ${files.join(", ")}: landing ${ceiling}, observed ${observed}; remove ${observed - ceiling}`;
};
