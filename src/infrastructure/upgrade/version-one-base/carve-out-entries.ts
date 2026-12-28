import { z } from "zod";

import type { CarriedEntry } from "../../../application/ports/records/written-records.ts";
import type { CarriedCarveOut } from "../../../domain/records/upgrade/carried-debt-at-base.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { clauseAddressSchema } from "../discipline-exceptions-folder/clause-address.ts";

const carveOutEntrySchema = z.looseObject({
  kind: z.literal("file-carve-out"),
  clause: clauseAddressSchema,
  file: repoPathSchema,
});

export const mapEntriesToCarveOuts = (request: {
  readonly entries: readonly CarriedEntry[];
}): readonly CarriedCarveOut<CarriedEntry>[] =>
  request.entries.flatMap((entry): readonly CarriedCarveOut<CarriedEntry>[] => {
    if (entry["kind"] !== "file-carve-out") {
      return [];
    }
    const parsed = carveOutEntrySchema.safeParse(entry);
    return parsed.success
      ? [{ carveOut: "read", clause: parsed.data.clause, file: parsed.data.file, entry }]
      : [{ carveOut: "unreadable", entry }];
  });
