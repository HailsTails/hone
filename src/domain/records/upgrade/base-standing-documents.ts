import type { ClauseChecks } from "../../language-layer/clause-checks.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { Result } from "../../result.ts";
import type { ReadonlyJsonValue } from "../../settings/json-values/json-value.ts";
import { codePointOrder } from "../code-point-order.ts";
import type { RecordsAtRevision } from "../hone-records/hone-record.ts";
import { RECORDS_VERSION } from "../hone-records/records-layout.ts";
import { type CarriedCarveOut, createCarriedDebtAtBase } from "./carried-debt-at-base.ts";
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

export const mapMappedRecordsToBaseEntryStanding = (request: {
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
  return mapMappedRecordsToBaseEntryStanding({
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

export const createBaseStandingRecords = (request: {
  readonly recordsFolder: RepoPath;
  readonly base: RecordsAtRevision;
  readonly selection: BaseSelection;
  readonly inputs: readonly BaseEntryRequest["input"][];
  readonly unreadable: readonly ReadonlyJsonValue[];
  readonly carveOuts: readonly CarriedCarveOut[];
  readonly clauseChecks: ClauseChecks;
  readonly content: AuthorisationContent;
}): RecordsAtRevision => {
  const { base } = request;
  const debt = createCarriedDebtAtBase({
    recordsFolder: request.recordsFolder,
    carveOuts: request.carveOuts,
    clauseChecks: request.clauseChecks,
  });
  const standings = request.inputs.map((input) =>
    createBaseEntryStanding({
      recordsFolder: request.recordsFolder,
      selection: request.selection,
      input,
      clauseChecks: request.clauseChecks,
      content: request.content,
    }),
  );
  const heldAtBase = new Set(base.documents.map(({ file }) => file));
  const absentAtBase = [
    ...mapStandingsToHeldDocuments({ standings }).map(({ file, version, records }) => ({
      file,
      document: { version, records },
    })),
    ...debt.documents,
  ].filter(({ file }) => !heldAtBase.has(file));
  return {
    documents: [...base.documents, ...absentAtBase],
    unmapped: [
      ...base.unmapped,
      ...request.unreadable,
      ...mapStandingsToUnmappedEntries({ standings }),
      ...debt.unmapped,
    ],
  };
};
