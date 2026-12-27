import type { RecordsSplit } from "../../../application/ports/upgrade/exception-repository.ts";
import type { CommandOutcome } from "../outcomes/command-outcome.ts";

const mapRecordsSplitToText = (request: { readonly split: RecordsSplit }): string => {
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

export const mapRecordsSplitToOutcome = (request: {
  readonly split: RecordsSplit;
}): CommandOutcome => ({ code: 0, text: mapRecordsSplitToText(request) });
