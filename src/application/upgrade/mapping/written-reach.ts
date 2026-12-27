import { qualifiedCheckAddressOf } from "../../../domain/language-layer/check-address.ts";
import type { CheckAddress } from "../../../domain/language-layer/symptom-catalogue.ts";
import { mapTextToRecordedReach } from "../../../domain/records/hone-records/recorded-reach.ts";
import {
  type ClauseChecks,
  mapClauseToChecks,
} from "../../../domain/records/upgrade/clause-checks.ts";
import type {
  RecordInput,
  UpgradedRecord,
} from "../../../domain/records/upgrade/records-mapping.ts";
import type { ReachBeyondEntries } from "../../ports/upgrade/plan-refusal.ts";

type Reach = "within-an-entry" | "beyond-the-entries";

const mapWrittenToReach = <Carried>(request: {
  readonly written: UpgradedRecord<Carried>;
  readonly inputs: readonly RecordInput<Carried>[];
  readonly clauseChecks: ClauseChecks<CheckAddress>;
}): Reach => {
  const reach = mapTextToRecordedReach({ text: request.written.answers });
  if (reach?.reaches !== "one-check") {
    return "beyond-the-entries";
  }
  const held = request.inputs.some((input) => {
    if (input.kind === "clause-wide-carve-out" || input.record.file !== request.written.file) {
      return false;
    }
    const { clause } = input.record;
    const recorded = qualifiedCheckAddressOf({
      check: { name: reach.check, symptom: { ruleSet: clause.ruleSet, name: reach.symptom } },
    });
    return mapClauseToChecks({ clauseChecks: request.clauseChecks, clause }).some(
      (check) => qualifiedCheckAddressOf({ check }) === recorded,
    );
  });
  return held ? "within-an-entry" : "beyond-the-entries";
};

export const mapWrittenToReachBeyondEntries = <Carried>(request: {
  readonly written: readonly UpgradedRecord<Carried>[];
  readonly inputs: readonly RecordInput<Carried>[];
  readonly clauseChecks: ClauseChecks<CheckAddress>;
}): readonly ReachBeyondEntries[] =>
  request.written
    .filter(
      (written) =>
        mapWrittenToReach({
          written,
          inputs: request.inputs,
          clauseChecks: request.clauseChecks,
        }) === "beyond-the-entries",
    )
    .map(({ answers, file }) => ({ symptom: answers, file }));
