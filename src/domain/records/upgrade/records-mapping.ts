import { mapCheckToAddressText } from "../../language-layer/check-address-text.ts";
import type { HeldCheck } from "../../language-layer/rule-content.ts";
import {
  type CheckAddress,
  mapCheckToAddress,
  mapSymptomToAuthorisation,
} from "../../language-layer/symptom-catalogue.ts";
import type { RepoPath } from "../../repository/repo-path-types.ts";
import type { Result } from "../../result.ts";
import type { ClauseAddress } from "../../rule-set/upgrade/clause-address-types.ts";
import { clauseAddressText } from "../../rule-set/upgrade/clause-address.ts";
import type { NamedFolderKind } from "../hone-records/named-folder-kind.ts";
import {
  type FiledRecordsDocument,
  createRecordsDocuments,
} from "../hone-records/records-documents.ts";
import { createNamedRecordsFile } from "../hone-records/records-layout.ts";
import { mapClauseToChecks } from "./clause-checks.ts";
import type { ExceptionRecord } from "./discipline-exceptions/exception-record.ts";
import type { UpgradeRefusal } from "./upgrade-refusal.ts";
import type { HeldVersionOneContent } from "./version-one-clauses.ts";

export type CarveOutAnswer =
  | { readonly credit: "findings" | "suppression-only"; readonly checks: readonly CheckAddress[] }
  | { readonly credit: "nothing" };

export type LocationAnswer =
  | { readonly reach: "answered-checks"; readonly checks: readonly CheckAddress[] }
  | { readonly reach: "whole-clause" };

type RecordOf<Kind extends ExceptionRecord["kind"]> = Extract<
  ExceptionRecord,
  { readonly kind: Kind }
>;

export type RecordInput<Carried> =
  | {
      readonly kind: "file-carve-out";
      readonly record: RecordOf<"file-carve-out">;
      readonly entry: Carried;
      readonly answer: CarveOutAnswer;
    }
  | {
      readonly kind: "authorised-location";
      readonly record: Pick<RecordOf<"authorised-location">, "clause" | "file">;
      readonly entry: Carried;
      readonly answer: LocationAnswer;
    }
  | { readonly kind: "clause-wide-carve-out"; readonly record: RecordOf<"clause-wide-carve-out"> };

export type AuthorisedClauseCheck = HeldCheck<"correctUses">;

export type RecordsMappingRequest<Carried> = {
  readonly recordsFolder: RepoPath;
  readonly inputs: readonly RecordInput<Carried>[];
  readonly versionOne: Pick<HeldVersionOneContent<"correctUses">, "clauseChecks">;
  readonly confinedOutsideDependencies: readonly string[];
};

export type UpgradedRecord<Carried> =
  | {
      readonly kind: "stated-debt";
      readonly answers: string;
      readonly file: RepoPath;
      readonly note?: string;
    }
  | {
      readonly kind: "carried";
      readonly answers: string;
      readonly file: RepoPath;
      readonly outsideParty?: string;
      readonly carried: Carried;
    };

export type MappedRecordsDocument<Carried> = FiledRecordsDocument<UpgradedRecord<Carried>>;

export type PlacedRecordLine = {
  readonly recordKind: Exclude<ExceptionRecord["kind"], "clause-wide-carve-out">;
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
  readonly newKind: "debt" | "authorised-location";
  readonly check: CheckAddress;
  readonly outsideParty?: string;
  readonly holding: "carried" | "stated";
};

export type DebtByFileLine = {
  readonly recordKind: "clause-wide-carve-out";
  readonly clause: ClauseAddress;
  readonly newKind: "debt-by-file";
  readonly reason: string;
  readonly owner: string;
};

export type NotCarriedLine = {
  readonly recordKind: "file-carve-out";
  readonly clause: ClauseAddress;
  readonly file: RepoPath;
  readonly newKind: "not-carried";
};

export type RecordLine = PlacedRecordLine | NotCarriedLine | DebtByFileLine;

export type MappedRecords<Carried> = {
  readonly documents: readonly MappedRecordsDocument<Carried>[];
  readonly lines: readonly RecordLine[];
};

type RecordOrigin = Pick<PlacedRecordLine, "recordKind" | "clause" | "file">;

type MappedFolderKind = Extract<NamedFolderKind, "debt" | "authorised-locations">;

const NEW_KIND_OF_FOLDER: Readonly<Record<MappedFolderKind, PlacedRecordLine["newKind"]>> = {
  debt: "debt",
  "authorised-locations": "authorised-location",
};

type PlacedRecord<Carried> = {
  readonly file: RepoPath;
  readonly record: UpgradedRecord<Carried>;
  readonly line: PlacedRecordLine;
};

type InputOutcome<Carried> = {
  readonly placed: readonly PlacedRecord<Carried>[];
  readonly unplaced: readonly Exclude<RecordLine, PlacedRecordLine>[];
  readonly refusals: readonly UpgradeRefusal[];
};

const refusedWith = <Carried>(request: {
  readonly refusal: UpgradeRefusal;
}): InputOutcome<Carried> => ({
  placed: [],
  unplaced: [],
  refusals: [request.refusal],
});

const listUniqueChecks = <Each extends CheckAddress>(request: {
  readonly checks: readonly Each[];
}): readonly Each[] =>
  request.checks.filter(
    (check, index) =>
      request.checks.findIndex(
        (earlier) => mapCheckToAddressText({ check: earlier }) === mapCheckToAddressText({ check }),
      ) === index,
  );

const mapRecordToLineEnd = <Carried>(request: {
  readonly record: UpgradedRecord<Carried>;
}): Pick<PlacedRecordLine, "outsideParty" | "holding"> => {
  const { record } = request;
  switch (record.kind) {
    case "stated-debt":
      return { holding: "stated" };
    case "carried":
      return record.outsideParty === undefined
        ? { holding: "carried" }
        : { outsideParty: record.outsideParty, holding: "carried" };
  }
};

const createPlacedRecordLine = <Carried>(request: {
  readonly origin: RecordOrigin;
  readonly kind: MappedFolderKind;
  readonly check: CheckAddress;
  readonly record: UpgradedRecord<Carried>;
}): PlacedRecordLine => ({
  ...request.origin,
  newKind: NEW_KIND_OF_FOLDER[request.kind],
  check: mapCheckToAddress({ check: request.check }),
  ...mapRecordToLineEnd({ record: request.record }),
});

const createPlacedRecord = <Carried>(request: {
  readonly recordsFolder: RepoPath;
  readonly origin: RecordOrigin;
  readonly kind: MappedFolderKind;
  readonly check: CheckAddress;
  readonly record: UpgradedRecord<Carried>;
}): Result<PlacedRecord<Carried>, UpgradeRefusal> => {
  const file = createNamedRecordsFile({
    recordsFolder: request.recordsFolder,
    ruleSet: request.check.symptom.ruleSet,
    kind: request.kind,
    name: request.check.symptom.name,
  });
  return file.outcome === "ok"
    ? {
        outcome: "ok",
        value: { file: file.value, record: request.record, line: createPlacedRecordLine(request) },
      }
    : {
        outcome: "failed",
        error: { kind: "records-name-refused", name: request.check.symptom.name },
      };
};

const outcomeOfPlacements = <Carried>(request: {
  readonly placements: readonly Result<PlacedRecord<Carried>, UpgradeRefusal>[];
}): InputOutcome<Carried> => ({
  placed: request.placements.flatMap((placement) =>
    placement.outcome === "ok" ? [placement.value] : [],
  ),
  unplaced: [],
  refusals: request.placements.flatMap((placement) =>
    placement.outcome === "failed" ? [placement.error] : [],
  ),
});

const noteOf = (request: { readonly reason: string | undefined }): { readonly note?: string } =>
  request.reason === undefined ? {} : { note: request.reason };

const originOf = (request: {
  readonly recordKind: RecordOrigin["recordKind"];
  readonly record: { readonly clause: ClauseAddress; readonly file: RepoPath };
}): RecordOrigin => ({
  recordKind: request.recordKind,
  clause: request.record.clause,
  file: request.record.file,
});

const holdingOf = (request: {
  readonly record: RecordOf<"file-carve-out">;
}): "carried" | "stated" =>
  request.record.whyChain !== undefined || request.record.provenance !== undefined
    ? "carried"
    : "stated";

const createDebtRecord = <Carried>(request: {
  readonly record: RecordOf<"file-carve-out">;
  readonly check: CheckAddress;
  readonly entry: Carried;
}): UpgradedRecord<Carried> => {
  const answers = mapCheckToAddressText({ check: request.check });
  const { file } = request.record;
  return holdingOf({ record: request.record }) === "carried"
    ? { kind: "carried", answers, file, carried: request.entry }
    : { kind: "stated-debt", answers, file, ...noteOf({ reason: request.record.reason }) };
};

const listCarriedChecks = (request: { readonly answer: CarveOutAnswer }): readonly CheckAddress[] =>
  request.answer.credit === "nothing" ? [] : request.answer.checks;

const mapCarveOutToOutcome = <Carried>(request: {
  readonly recordsFolder: RepoPath;
  readonly input: Extract<RecordInput<Carried>, { readonly kind: "file-carve-out" }>;
}): InputOutcome<Carried> => {
  const { record, answer, entry } = request.input;
  const carried = listCarriedChecks({ answer });
  if (carried.length === 0) {
    return {
      placed: [],
      unplaced: [
        {
          recordKind: "file-carve-out",
          clause: record.clause,
          file: record.file,
          newKind: "not-carried",
        },
      ],
      refusals: [],
    };
  }
  return outcomeOfPlacements({
    placements: listUniqueChecks({ checks: carried }).map((check) =>
      createPlacedRecord({
        recordsFolder: request.recordsFolder,
        origin: originOf({ recordKind: "file-carve-out", record }),
        kind: "debt",
        check,
        record: createDebtRecord({ record, check, entry }),
      }),
    ),
  });
};

const listAnsweredChecks = (request: {
  readonly answer: LocationAnswer;
  readonly clauseChecks: readonly AuthorisedClauseCheck[];
}): readonly AuthorisedClauseCheck[] => {
  const { answer, clauseChecks } = request;
  return answer.reach === "answered-checks"
    ? listUniqueChecks({ checks: answer.checks }).flatMap((answered) =>
        clauseChecks.filter(
          (check) =>
            mapCheckToAddressText({ check }) === mapCheckToAddressText({ check: answered }),
        ),
      )
    : clauseChecks;
};

const NODE_SCHEME = "node:";

const createLocationRecords = <Carried>(request: {
  readonly check: AuthorisedClauseCheck;
  readonly file: RepoPath;
  readonly entry: Carried;
  readonly confinedOutsideDependencies: readonly string[];
}): readonly UpgradedRecord<Carried>[] => {
  const { check, file, entry } = request;
  const answers = mapCheckToAddressText({ check });
  const authorisation = mapSymptomToAuthorisation({ symptom: check.heldSymptom });
  return authorisation.authorised === "binds" && authorisation.specifics.includes("outside-party")
    ? [...new Set([...request.confinedOutsideDependencies, NODE_SCHEME])].map((outsideParty) => ({
        kind: "carried",
        answers,
        file,
        outsideParty,
        carried: entry,
      }))
    : [{ kind: "carried", answers, file, carried: entry }];
};

const mapAuthorisedLocationToOutcome = <Carried>(request: {
  readonly recordsFolder: RepoPath;
  readonly input: Extract<RecordInput<Carried>, { readonly kind: "authorised-location" }>;
  readonly versionOne: Pick<HeldVersionOneContent<"correctUses">, "clauseChecks">;
  readonly confinedOutsideDependencies: readonly string[];
}): InputOutcome<Carried> => {
  const { record, entry, answer } = request.input;
  const clauseChecks = mapClauseToChecks({
    clauseChecks: request.versionOne.clauseChecks,
    clause: record.clause,
  });
  if (clauseChecks.length === 0) {
    return refusedWith({
      refusal: {
        kind: "clause-without-check",
        clause: clauseAddressText({ address: record.clause }),
      },
    });
  }
  return outcomeOfPlacements({
    placements: listAnsweredChecks({ answer, clauseChecks }).flatMap((check) =>
      createLocationRecords({
        check,
        file: record.file,
        entry,
        confinedOutsideDependencies: request.confinedOutsideDependencies,
      }).map((each) =>
        createPlacedRecord({
          recordsFolder: request.recordsFolder,
          origin: originOf({ recordKind: "authorised-location", record }),
          kind: "authorised-locations",
          check,
          record: each,
        }),
      ),
    ),
  });
};

const mapClauseWideCarveOutToOutcome = <Carried>(request: {
  readonly record: RecordOf<"clause-wide-carve-out">;
}): InputOutcome<Carried> => {
  const { clause, reason, whyChain } = request.record;
  return {
    placed: [],
    unplaced: [
      {
        recordKind: "clause-wide-carve-out",
        clause,
        newKind: "debt-by-file",
        reason,
        owner: whyChain.owner,
      },
    ],
    refusals: [],
  };
};

const mapInputToOutcome = <Carried>(request: {
  readonly recordsFolder: RepoPath;
  readonly input: RecordInput<Carried>;
  readonly versionOne: Pick<HeldVersionOneContent<"correctUses">, "clauseChecks">;
  readonly confinedOutsideDependencies: readonly string[];
}): InputOutcome<Carried> => {
  const { input } = request;
  switch (input.kind) {
    case "file-carve-out":
      return mapCarveOutToOutcome({ recordsFolder: request.recordsFolder, input });
    case "authorised-location":
      return mapAuthorisedLocationToOutcome({
        recordsFolder: request.recordsFolder,
        input,
        versionOne: request.versionOne,
        confinedOutsideDependencies: request.confinedOutsideDependencies,
      });
    case "clause-wide-carve-out":
      return mapClauseWideCarveOutToOutcome({ record: input.record });
  }
};

export const createMappedRecords = <Carried>(
  request: RecordsMappingRequest<Carried>,
): Result<MappedRecords<Carried>, readonly UpgradeRefusal[]> => {
  const outcomes = request.inputs.map((input) =>
    mapInputToOutcome({
      recordsFolder: request.recordsFolder,
      input,
      versionOne: request.versionOne,
      confinedOutsideDependencies: request.confinedOutsideDependencies,
    }),
  );
  const refusals = outcomes.flatMap((outcome) => outcome.refusals);
  const placed = outcomes.flatMap((outcome) => outcome.placed);
  const lines = outcomes.flatMap((outcome) => [
    ...outcome.placed.map(({ line }) => line),
    ...outcome.unplaced,
  ]);
  return refusals.length > 0
    ? { outcome: "failed", error: refusals }
    : { outcome: "ok", value: { documents: createRecordsDocuments({ filed: placed }), lines } };
};
