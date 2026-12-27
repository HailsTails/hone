import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { Result } from "../../result.ts";
import { createRecordsDocuments } from "../hone-records/records-documents.ts";
import {
  type CarriedCarveOut,
  type UpgradedAtBase,
  createCarriedDebtAtBase,
} from "./carried-debt-at-base.ts";
import {
  type BaseSelection,
  type ConfinedAtBase,
  mapBaseSelectionToConfined,
  mapConfinedToPackages,
} from "./confined-at-base.ts";
import {
  type MappedRecords,
  createMappedRecords,
  type MappedRecordsDocument,
  type RecordInput,
} from "./records-mapping.ts";
import type { UpgradeRefusal } from "./upgrade-refusal.ts";
import type { HeldVersionOneContent } from "./version-one-clauses.ts";

export type BaseEntryRequest<Carried> = {
  readonly recordsFolder: RepoPath;
  readonly selection: BaseSelection;
  readonly input: Extract<RecordInput<Carried>, { readonly kind: "authorised-location" }>;
  readonly versionOne: Pick<HeldVersionOneContent<"correctUses">, "clauseChecks">;
};

export type BaseEntryStanding<Carried> =
  | {
      readonly standing: "held-at-base";
      readonly documents: readonly MappedRecordsDocument<Carried>[];
    }
  | {
      readonly standing: "held-without-parties-at-base";
      readonly documents: readonly MappedRecordsDocument<Carried>[];
    }
  | { readonly standing: "not-held-at-base"; readonly entry: Carried };

const mapDocumentsToPartyless = <Carried>(request: {
  readonly documents: readonly MappedRecordsDocument<Carried>[];
}): readonly MappedRecordsDocument<Carried>[] =>
  request.documents.flatMap((document) => {
    const records = document.records.filter(
      (record) => record.kind === "stated-debt" || record.outsideParty === undefined,
    );
    return records.length === 0 ? [] : [{ ...document, records }];
  });

export const mapMappedRecordsToBaseEntryStanding = <Carried>(request: {
  readonly confined: ConfinedAtBase["confined"];
  readonly mapped: Result<MappedRecords<Carried>, readonly UpgradeRefusal[]>;
  readonly entry: Carried;
}): BaseEntryStanding<Carried> => {
  const { mapped } = request;
  const notHeld: BaseEntryStanding<Carried> = {
    standing: "not-held-at-base",
    entry: request.entry,
  };
  if (mapped.outcome === "failed") {
    return notHeld;
  }
  switch (request.confined) {
    case "listed":
      return { standing: "held-at-base", documents: mapped.value.documents };
    case "unreadable": {
      const partyless = mapDocumentsToPartyless({ documents: mapped.value.documents });
      return partyless.length === 0
        ? notHeld
        : { standing: "held-without-parties-at-base", documents: partyless };
    }
  }
};

export const createBaseEntryStanding = <Carried>(
  request: BaseEntryRequest<Carried>,
): BaseEntryStanding<Carried> => {
  const confined = mapBaseSelectionToConfined({ selection: request.selection });
  const mapped = createMappedRecords({
    recordsFolder: request.recordsFolder,
    inputs: [request.input],
    versionOne: request.versionOne,
    confinedOutsideDependencies: mapConfinedToPackages({ confined }),
  });
  return mapMappedRecordsToBaseEntryStanding({
    confined: confined.confined,
    mapped,
    entry: request.input.entry,
  });
};

export const mapStandingsToUnmappedEntries = <Carried>(request: {
  readonly standings: readonly BaseEntryStanding<Carried>[];
}): readonly Carried[] =>
  request.standings.flatMap((each) => (each.standing === "not-held-at-base" ? [each.entry] : []));

export const mapStandingsToHeldDocuments = <Carried>(request: {
  readonly standings: readonly BaseEntryStanding<Carried>[];
}): readonly MappedRecordsDocument<Carried>[] => {
  const held = request.standings.flatMap((each) =>
    each.standing === "not-held-at-base" ? [] : each.documents,
  );
  return createRecordsDocuments({
    filed: held.flatMap(({ file, records }) => records.map((record) => ({ file, record }))),
  });
};

export const createBaseStandingRecords = <Carried>(request: {
  readonly recordsFolder: RepoPath;
  readonly heldAtBase: readonly RepoPath[];
  readonly selection: BaseSelection;
  readonly inputs: readonly BaseEntryRequest<Carried>["input"][];
  readonly unreadable: readonly Carried[];
  readonly carveOuts: readonly CarriedCarveOut<Carried>[];
  readonly versionOne: Pick<HeldVersionOneContent<"correctUses">, "clauseChecks">;
}): UpgradedAtBase<Carried> => {
  const debt = createCarriedDebtAtBase({
    recordsFolder: request.recordsFolder,
    carveOuts: request.carveOuts,
    versionOne: request.versionOne,
  });
  const standings = request.inputs.map((input) =>
    createBaseEntryStanding({
      recordsFolder: request.recordsFolder,
      selection: request.selection,
      input,
      versionOne: request.versionOne,
    }),
  );
  return {
    documents: [...mapStandingsToHeldDocuments({ standings }), ...debt.documents].filter(
      ({ file }) => !request.heldAtBase.includes(file),
    ),
    unmapped: [
      ...request.unreadable,
      ...mapStandingsToUnmappedEntries({ standings }),
      ...debt.unmapped,
    ],
  };
};
