import { z } from "zod";

import type { CarriedCarveOut } from "../../../domain/records/upgrade/carried-debt-at-base.ts";
import { clauseAddressSchema } from "../../discipline-exceptions-folder/clause-address.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import type { VersionOneEntry } from "./version-one-entries.ts";

const carveOutEntrySchema = z.looseObject({
  kind: z.literal("file-carve-out"),
  clause: clauseAddressSchema,
  file: repoPathSchema,
});

export const mapEntriesToCarveOuts = (request: {
  readonly entries: readonly VersionOneEntry[];
}): readonly CarriedCarveOut[] =>
  request.entries.flatMap((entry): readonly CarriedCarveOut[] => {
    if (entry["kind"] !== "file-carve-out") {
      return [];
    }
    const parsed = carveOutEntrySchema.safeParse(entry);
    return parsed.success
      ? [{ carveOut: "read", clause: parsed.data.clause, file: parsed.data.file, entry }]
      : [{ carveOut: "unreadable", entry }];
  });
