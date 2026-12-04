import type { RecordPlace, RecordRefusal, RefusedRecord } from "./hone-record.ts";

export const mapRefusedToRefusalsAt = (request: {
  readonly refused: readonly RefusedRecord[];
  readonly place: RecordPlace;
}): readonly RecordRefusal[] =>
  request.refused
    .filter(
      (candidate) =>
        candidate.place.file === request.place.file &&
        candidate.place.index === request.place.index,
    )
    .flatMap((candidate) => candidate.refusals);
