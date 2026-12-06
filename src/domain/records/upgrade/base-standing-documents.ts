import type { ClauseChecks } from "../../language-layer/clause-checks.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { Result } from "../../result.ts";
import { codePointOrder } from "../code-point-order.ts";
import { RECORDS_VERSION } from "../hone-records/records-layout.ts";
import {
  type BaseSelection,
  type ConfinedAtBase,
  mapBaseSelectionToConfined,
  mapConfinedToPackages,
} from "./confined-at-base.ts";
import {
  type AuthorisationContent,
  type CarriedEntry,
  type MappedRecords,
  createMappedRecords,
  type MappedRecordsDocument,
  type RecordInput,
} from "./records-mapping.ts";
import type { UpgradeRefusal } from "./upgrade-refusal.ts";

export type BaseEntryRequest = {
  readonly recordsFolder: RepoPath;
  readonly selection: BaseSelection;
  readonly input: Extract<RecordInput, { readonly kind: "authorised-location" }>;
  readonly clauseChecks: ClauseChecks;
  readonly content: AuthorisationContent;
};

export type BaseEntryStanding =
  | { readonly standing: "held-at-base"; readonly documents: readonly MappedRecordsDocument[] }
  | {
      readonly standing: "held-without-parties-at-base";
      readonly documents: readonly MappedRecordsDocument[];
    }
  | { readonly standing: "not-held-at-base"; readonly entry: CarriedEntry };

const mapDocumentsToPartyless = (request: {
  readonly documents: readonly MappedRecordsDocument[];
}): readonly MappedRecordsDocument[] =>
  request.documents.flatMap((document) => {
    const records = document.records.filter((record) => !("outsideParty" in record));
    return records.length === 0 ? [] : [{ ...document, records }];
  });

export const mapMappingToBaseEntryStanding = (request: {
  readonly confined: ConfinedAtBase["confined"];
  readonly mapped: Result<MappedRecords, readonly UpgradeRefusal[]>;
  readonly entry: CarriedEntry;
}): BaseEntryStanding => {
  const { mapped } = request;
  const notHeld: BaseEntryStanding = { standing: "not-held-at-base", entry: request.entry };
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

export const createBaseEntryStanding = (request: BaseEntryRequest): BaseEntryStanding => {
  const confined = mapBaseSelectionToConfined({ selection: request.selection });
  const mapped = createMappedRecords({
    recordsFolder: request.recordsFolder,
    inputs: [request.input],
    clauseChecks: request.clauseChecks,
    content: request.content,
    confinedOutsideDependencies: mapConfinedToPackages({ confined }),
  });
  return mapMappingToBaseEntryStanding({
    confined: confined.confined,
    mapped,
    entry: request.input.entry,
  });
};

export const mapStandingsToUnmappedEntries = (request: {
  readonly standings: readonly BaseEntryStanding[];
}): readonly CarriedEntry[] =>
  request.standings.flatMap((each) => (each.standing === "not-held-at-base" ? [each.entry] : []));

export const mapStandingsToHeldDocuments = (request: {
  readonly standings: readonly BaseEntryStanding[];
}): readonly MappedRecordsDocument[] => {
  const held = request.standings.flatMap((each) =>
    each.standing === "not-held-at-base" ? [] : each.documents,
  );
  const files: readonly RepoPath[] = [...new Set(held.map(({ file }) => file))];
  return files
    .toSorted((left, right) => codePointOrder({ left, right }))
    .map((file) => ({
      file,
      version: RECORDS_VERSION,
      records: held.filter((document) => document.file === file).flatMap(({ records }) => records),
    }));
};
