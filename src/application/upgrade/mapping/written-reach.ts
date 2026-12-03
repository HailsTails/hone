import type { RuleContent } from "../../../domain/language-layer/rule-content.ts";
import { recordedReachOf } from "../../../domain/records/hone-records/recorded-reach.ts";
import type {
  RecordInput,
  WrittenRecord,
} from "../../../domain/records/upgrade/records-mapping.ts";
import { sameClauseAddress } from "../../../domain/rule-set/clause-address.ts";
import type { ReachBeyondEntries } from "../../ports/upgrade/plan-refusal.ts";

type Reach = "within-an-entry" | "beyond-the-entries";

const reachOf = (request: {
  readonly written: WrittenRecord;
  readonly inputs: readonly RecordInput[];
  readonly content: Pick<RuleContent, "check">;
}): Reach => {
  const reach = recordedReachOf({ text: request.written.answers });
  if (reach === "not-a-recorded-reach" || reach.reaches !== "one-check") {
    return "beyond-the-entries";
  }
  const held = request.inputs.some((input) => {
    if (input.kind === "clause-wide-carve-out" || input.record.file !== request.written.file) {
      return false;
    }
    const { clause } = input.record;
    const check = request.content.check({
      name: reach.check,
      symptom: { ruleSet: clause.ruleSet, name: reach.symptom },
    });
    return (
      check.outcome === "ok" &&
      check.value.clause !== undefined &&
      sameClauseAddress({ left: check.value.clause, right: clause }) === "same"
    );
  });
  return held ? "within-an-entry" : "beyond-the-entries";
};

export const reachBeyondEntriesOf = (request: {
  readonly written: readonly WrittenRecord[];
  readonly inputs: readonly RecordInput[];
  readonly content: Pick<RuleContent, "check">;
}): readonly ReachBeyondEntries[] =>
  request.written
    .filter(
      (written) =>
        reachOf({ written, inputs: request.inputs, content: request.content }) ===
        "beyond-the-entries",
    )
    .map(({ answers, file }) => ({ symptom: answers, file }));
