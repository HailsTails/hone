import { mapCheckToAddressText } from "../../language-layer/check-address-text.ts";
import type { CheckAddress } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";
import type { RecordsAtRevision } from "../hone-records/hone-record.ts";
import { RECORDS_VERSION, createNamedRecordsFile } from "../hone-records/records-layout.ts";
import { mapClauseToChecks } from "./clause-checks.ts";
import type { CarriedEntry } from "./records-mapping.ts";
import type { VersionOneContent } from "./version-one-clauses.ts";

export type CarriedCarveOut =
  | {
      readonly carveOut: "read";
      readonly clause: ClauseAddress;
      readonly file: RepoPath;
      readonly entry: CarriedEntry;
    }
  | { readonly carveOut: "unreadable"; readonly entry: CarriedEntry };

type PlacedDebt = {
  readonly file: RepoPath;
  readonly record: {
    readonly answers: string;
    readonly file: RepoPath;
    readonly carried: CarriedEntry;
  };
};

const createPlacedDebt = (request: {
  readonly recordsFolder: RepoPath;
  readonly check: CheckAddress;
  readonly entry: CarriedEntry;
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
            answers: mapCheckToAddressText({ check: request.check }),
            file: request.file,
            carried: request.entry,
          },
        },
      ]
    : [];
};

type CarveOutDebt =
  | { readonly mapping: "mapped"; readonly placed: readonly PlacedDebt[] }
  | { readonly mapping: "unmapped" };

const createCarveOutDebt = (request: {
  readonly recordsFolder: RepoPath;
  readonly carveOut: CarriedCarveOut;
  readonly versionOne: Pick<VersionOneContent, "clauseChecks">;
}): CarveOutDebt => {
  const { carveOut } = request;
  if (carveOut.carveOut === "unreadable") {
    return { mapping: "unmapped" };
  }
  const placed = mapClauseToChecks({
    clauseChecks: request.versionOne.clauseChecks,
    clause: carveOut.clause,
  }).flatMap((check) =>
    createPlacedDebt({
      recordsFolder: request.recordsFolder,
      check,
      entry: carveOut.entry,
      file: carveOut.file,
    }),
  );
  return placed.length === 0 ? { mapping: "unmapped" } : { mapping: "mapped", placed };
};

export const createCarriedDebtAtBase = (request: {
  readonly recordsFolder: RepoPath;
  readonly carveOuts: readonly CarriedCarveOut[];
  readonly versionOne: Pick<VersionOneContent, "clauseChecks">;
}): RecordsAtRevision => {
  const debts = request.carveOuts.map((carveOut) => ({
    entry: carveOut.entry,
    debt: createCarveOutDebt({
      recordsFolder: request.recordsFolder,
      carveOut,
      versionOne: request.versionOne,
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
