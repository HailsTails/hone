import type { RecordsSplit } from "../../../application/ports/records/exception-repository.ts";
import type { LoadFailure } from "../../../domain/report/load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import { type CommandOutcome, loadFailureOutcome } from "./command-outcome.ts";

const recordsSplitText = (request: { readonly split: RecordsSplit }): string => {
  const { split } = request;
  switch (split.effect) {
    case "split":
      return split.writes.map((write) => `${write.path} ${write.effect}\n`).join("");
    case "already-split":
      return `${split.path} already holds the records split: nothing to split\n`;
    case "no-records":
      return `${split.path} holds no records: nothing to split\n`;
  }
};

export const splitRecordsCommandOutcome = (request: {
  readonly result: Result<RecordsSplit, LoadFailure>;
}): CommandOutcome =>
  request.result.outcome === "failed"
    ? loadFailureOutcome({ failure: request.result.error })
    : { code: 0, text: recordsSplitText({ split: request.result.value }) };
