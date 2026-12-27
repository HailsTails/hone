import { mapCheckToAddressText } from "../../language-layer/check-address-text.ts";
import type { PlacedRecord } from "../hone-records/hone-record.ts";
import { listReachedPlaces, type RecipeChecks } from "../hone-records/record-reach.ts";
import type { VendoredEdits } from "./measured-at.ts";

export const listRecordsFollowingRenames = (
  request: RecipeChecks & {
    readonly records: readonly PlacedRecord[];
    readonly vendoredEdits: VendoredEdits;
  },
): readonly PlacedRecord[] => {
  const { records, checks, vendoredEdits } = request;
  return records.filter(
    ({ record }) =>
      !listReachedPlaces({ record, checks }).some(
        ({ check, file }) =>
          vendoredEdits.files.includes(file) &&
          vendoredEdits.readers.includes(mapCheckToAddressText({ check })),
      ),
  );
};
