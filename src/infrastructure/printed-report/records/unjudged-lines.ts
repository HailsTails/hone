import type { UnjudgedRecord } from "../../../domain/records/answering/answering.ts";
import type { UnjudgedCause } from "../../../domain/records/hone-records/unjudged.ts";
import { counted } from "../printed-text.ts";
import { mapRecordToAddressText, recordPlaceText } from "./record-lines.ts";

const mapCauseToLines = (request: {
  readonly address: string;
  readonly cause: UnjudgedCause;
  readonly unjudged: readonly UnjudgedRecord[];
}): readonly string[] => {
  const { address, cause, unjudged } = request;
  switch (cause) {
    case "base-not-measured":
      return [
        `${address} ${cause}: ${counted({ count: unjudged.length, noun: "carried record" })}`,
      ];
    case "base-entry-unmapped":
    case "file-not-measured":
    case "check-not-run":
      return unjudged.map(({ placed }) => `${address} ${cause}: ${recordPlaceText(placed)}`);
  }
};

export const mapUnjudgedToLines = (request: {
  readonly unjudged: readonly UnjudgedRecord[];
}): readonly string[] =>
  [
    ...Map.groupBy(request.unjudged, ({ placed }) =>
      mapRecordToAddressText({ record: placed.record }),
    ),
  ].flatMap(([address, atAddress]) =>
    [...Map.groupBy(atAddress, ({ cause }) => cause)].flatMap(([cause, unjudged]) =>
      mapCauseToLines({ address, cause, unjudged }),
    ),
  );
