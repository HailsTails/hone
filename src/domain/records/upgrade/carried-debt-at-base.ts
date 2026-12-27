import { mapCheckToAddressText } from "../../language-layer/check-address-text.ts";
import type { CheckAddress } from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";
import { RECORDS_VERSION, createNamedRecordsFile } from "../hone-records/records-layout.ts";
import { mapClauseToChecks } from "./clause-checks.ts";
import type { MappedRecordsDocument, UpgradedRecord } from "./records-mapping.ts";
import type { VersionOneContent } from "./version-one-clauses.ts";

export type CarriedCarveOut<Carried> =
  | {
      readonly carveOut: "read";
      readonly clause: ClauseAddress;
      readonly file: RepoPath;
      readonly entry: Carried;
    }
  | { readonly carveOut: "unreadable"; readonly entry: Carried };

export type UpgradedAtBase<Carried> = {
  readonly documents: readonly MappedRecordsDocument<Carried>[];
  readonly unmapped: readonly Carried[];
};

type PlacedDebt<Carried> = {
  readonly file: RepoPath;
  readonly record: UpgradedRecord<Carried>;
};

const createPlacedDebt = <Carried>(request: {
  readonly recordsFolder: RepoPath;
  readonly check: CheckAddress;
  readonly entry: Carried;
  readonly file: RepoPath;
}): readonly PlacedDebt<Carried>[] => {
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
            kind: "carried",
            answers: mapCheckToAddressText({ check: request.check }),
            file: request.file,
            carried: request.entry,
          },
        },
      ]
    : [];
};

type CarveOutDebt<Carried> =
  | { readonly mapping: "mapped"; readonly placed: readonly PlacedDebt<Carried>[] }
  | { readonly mapping: "unmapped" };

const createCarveOutDebt = <Carried>(request: {
  readonly recordsFolder: RepoPath;
  readonly carveOut: CarriedCarveOut<Carried>;
  readonly versionOne: Pick<VersionOneContent, "clauseChecks">;
}): CarveOutDebt<Carried> => {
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

export const createCarriedDebtAtBase = <Carried>(request: {
  readonly recordsFolder: RepoPath;
  readonly carveOuts: readonly CarriedCarveOut<Carried>[];
  readonly versionOne: Pick<VersionOneContent, "clauseChecks">;
}): UpgradedAtBase<Carried> => {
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
      version: RECORDS_VERSION,
      records: placed.filter((debt) => debt.file === file).map(({ record }) => record),
    })),
    unmapped: debts.flatMap(({ entry, debt }) => (debt.mapping === "unmapped" ? [entry] : [])),
  };
};
