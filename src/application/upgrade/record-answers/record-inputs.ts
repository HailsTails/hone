import type { HeadRecord } from "../../../domain/records/upgrade/head-records.ts";
import type { RecordInput } from "../../../domain/records/upgrade/records-mapping.ts";
import type { Result } from "../../../domain/result.ts";
import { clauseAddressText } from "../../../domain/rule-set/upgrade/clause-address.ts";
import type {
  CarveOutUnanswered,
  LocationUnanswered,
  Unanswered,
} from "../../ports/upgrade/plan-refusal.ts";
import type { RecordAnswered } from "../../ports/upgrade/record-answer-oracle.ts";

const carveOutInputOf = <Carried>(request: {
  readonly head: Extract<HeadRecord<Carried>, { readonly kind: "file-carve-out" }>;
  readonly answered: readonly RecordAnswered[];
}): Result<RecordInput<Carried>, CarveOutUnanswered> => {
  const { head } = request;
  const [answer] = request.answered.flatMap((each) =>
    each.kind === "file-carve-out" && each.record === head.record ? [each.answer] : [],
  );
  return answer === undefined
    ? {
        outcome: "failed",
        error: {
          kind: "carve-out-unanswered",
          clause: clauseAddressText({ address: head.record.clause }),
          file: head.record.file,
        },
      }
    : { outcome: "ok", value: { ...head, answer } };
};

const locationInputOf = <Carried>(request: {
  readonly head: Extract<HeadRecord<Carried>, { readonly kind: "authorised-location" }>;
  readonly answered: readonly RecordAnswered[];
}): Result<RecordInput<Carried>, LocationUnanswered> => {
  const { head } = request;
  const [answer] = request.answered.flatMap((each) =>
    each.kind === "authorised-location" && each.record === head.record ? [each.answer] : [],
  );
  return answer === undefined
    ? {
        outcome: "failed",
        error: {
          kind: "location-unanswered",
          clause: clauseAddressText({ address: head.record.clause }),
          file: head.record.file,
        },
      }
    : { outcome: "ok", value: { ...head, answer } };
};

const inputOf = <Carried>(request: {
  readonly head: HeadRecord<Carried>;
  readonly answered: readonly RecordAnswered[];
}): Result<RecordInput<Carried>, Unanswered> => {
  const { head, answered } = request;
  switch (head.kind) {
    case "file-carve-out":
      return carveOutInputOf({ head, answered });
    case "authorised-location":
      return locationInputOf({ head, answered });
    case "clause-wide-carve-out":
      return { outcome: "ok", value: head };
  }
};

export const recordInputsOf = <Carried>(request: {
  readonly heads: readonly HeadRecord<Carried>[];
  readonly answered: readonly RecordAnswered[];
}): Result<readonly RecordInput<Carried>[], Unanswered> => {
  const inputs = request.heads.map((head) => inputOf({ head, answered: request.answered }));
  const failed = inputs.find((input) => input.outcome === "failed");
  return (
    failed ?? {
      outcome: "ok",
      value: inputs.flatMap((input) => (input.outcome === "ok" ? [input.value] : [])),
    }
  );
};
