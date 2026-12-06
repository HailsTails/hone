import { z } from "zod";

import { checkAddressOf } from "../../domain/language-layer/check-address.ts";
import { type ClauseChecks, mapClauseToChecks } from "../../domain/language-layer/clause-checks.ts";
import type { Check } from "../../domain/language-layer/symptom-catalogue.ts";
import type { RecordsAtRevision } from "../../domain/records/hone-records/hone-record.ts";
import {
  RECORDS_VERSION,
  createNamedRecordsFile,
} from "../../domain/records/hone-records/records-layout.ts";
import type { RepoPath } from "../../domain/repository/repo-path-types.ts";
import { repoPathSchema } from "../hone-records-folder/repo-path.ts";
import { clauseAddressSchema } from "./clause-address.ts";
import type { VersionOneEntry } from "./version-one-entries.ts";

const carveOutEntrySchema = z.looseObject({
  kind: z.literal("file-carve-out"),
  clause: clauseAddressSchema,
  file: repoPathSchema,
});

type PlacedDebt = {
  readonly file: RepoPath;
  readonly record: {
    readonly answers: string;
    readonly file: RepoPath;
    readonly carried: VersionOneEntry;
  };
};

const createPlacedDebt = (request: {
  readonly recordsFolder: RepoPath;
  readonly check: Check;
  readonly entry: VersionOneEntry;
  readonly file: RepoPath;
}): readonly PlacedDebt[] => {
  const filed = createNamedRecordsFile({
    recordsFolder: request.recordsFolder,
    ruleSet: request.check.symptom.ruleSet,
    kind: "debt",
    name: request.check.symptom.name,
  });
  return filed.outcome === "ok"
    ? [
        {
          file: filed.value,
          record: {
            answers: checkAddressOf({ check: request.check }),
            file: request.file,
            carried: request.entry,
          },
        },
      ]
    : [];
};

type CarveOutDebt =
  | { readonly mapping: "not-a-carve-out" }
  | { readonly mapping: "mapped"; readonly placed: readonly PlacedDebt[] }
  | { readonly mapping: "unmapped" };

const createCarveOutDebt = (request: {
  readonly recordsFolder: RepoPath;
  readonly entry: VersionOneEntry;
  readonly clauseChecks: ClauseChecks;
}): CarveOutDebt => {
  if (request.entry["kind"] !== "file-carve-out") {
    return { mapping: "not-a-carve-out" };
  }
  const parsed = carveOutEntrySchema.safeParse(request.entry);
  if (!parsed.success) {
    return { mapping: "unmapped" };
  }
  const placed = mapClauseToChecks({
    clauseChecks: request.clauseChecks,
    clause: parsed.data.clause,
  }).flatMap((check) =>
    createPlacedDebt({
      recordsFolder: request.recordsFolder,
      check,
      entry: request.entry,
      file: parsed.data.file,
    }),
  );
  return placed.length === 0 ? { mapping: "unmapped" } : { mapping: "mapped", placed };
};

export const createCarriedDebtAtBase = (request: {
  readonly recordsFolder: RepoPath;
  readonly entries: readonly VersionOneEntry[];
  readonly clauseChecks: ClauseChecks;
}): RecordsAtRevision => {
  const debts = request.entries.map((entry) => ({
    entry,
    debt: createCarveOutDebt({
      recordsFolder: request.recordsFolder,
      entry,
      clauseChecks: request.clauseChecks,
    }),
  }));
  const placed = debts.flatMap(({ debt }) => (debt.mapping === "mapped" ? debt.placed : []));
  return {
    documents: [...new Set(placed.map(({ file }) => file))].map((file) => ({
      file,
      document: {
        version: RECORDS_VERSION,
        records: placed.filter((debt) => debt.file === file).map(({ record }) => record),
      },
    })),
    unmapped: debts.flatMap(({ entry, debt }) => (debt.mapping === "unmapped" ? [entry] : [])),
  };
};
