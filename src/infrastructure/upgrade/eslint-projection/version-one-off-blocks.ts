import type { OffBlock } from "../../../application/ports/engine/projection-steps.ts";
import type { ExceptionRecord } from "../../../domain/records/discipline-exceptions/exception-record.ts";
import type { RepoPath } from "../../../domain/repository/repo-path-types.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import { clauseAddressText } from "../../../domain/rule-set/clause-address.ts";

export type ClauseRule = { readonly address: ClauseAddress; readonly ruleId: string };

type FileRecord = Exclude<ExceptionRecord, { readonly kind: "clause-wide-carve-out" }>;

type ClauseWideRecord = Extract<ExceptionRecord, { readonly kind: "clause-wide-carve-out" }>;

type FileClauses = {
  readonly file: RepoPath;
  readonly addresses: readonly string[];
  readonly label: string;
};

const FILE_RECORDS_CATEGORY = "file-records";

const CLAUSE_WIDE_CATEGORY = "clause-wide-carve-out";

const CLAUSE_SEPARATOR = ", ";

const compareCodeUnits = (request: { readonly left: string; readonly right: string }): number => {
  if (request.left < request.right) {
    return -1;
  }
  return request.left > request.right ? 1 : 0;
};

const sortTexts = (request: { readonly texts: readonly string[] }): readonly string[] =>
  [...new Set(request.texts)].sort((left, right) => compareCodeUnits({ left, right }));

const mapClausesToRuleIds = (request: {
  readonly rules: readonly ClauseRule[];
  readonly addresses: readonly string[];
}): readonly string[] =>
  sortTexts({
    texts: request.rules
      .filter((rule) => request.addresses.includes(clauseAddressText({ address: rule.address })))
      .map((rule) => rule.ruleId),
  });

const filterFileRecords = (request: {
  readonly records: readonly ExceptionRecord[];
}): readonly FileRecord[] =>
  request.records.flatMap((record) => (record.kind === "clause-wide-carve-out" ? [] : [record]));

const filterClauseWideRecords = (request: {
  readonly records: readonly ExceptionRecord[];
}): readonly ClauseWideRecord[] =>
  request.records.flatMap((record) => (record.kind === "clause-wide-carve-out" ? [record] : []));

const mapFileRecordsToFileClauses = (request: {
  readonly records: readonly FileRecord[];
}): readonly FileClauses[] =>
  [...Map.groupBy(request.records, (record) => record.file)].map(([file, records]) => {
    const addresses = sortTexts({
      texts: records.map((record) => clauseAddressText({ address: record.clause })),
    });
    return { file, addresses, label: addresses.join(CLAUSE_SEPARATOR) };
  });

const createFileRecordBlocks = (request: {
  readonly records: readonly ExceptionRecord[];
  readonly rules: readonly ClauseRule[];
}): readonly OffBlock[] =>
  [
    ...Map.groupBy(
      mapFileRecordsToFileClauses({ records: filterFileRecords(request) }),
      (fileClauses) => fileClauses.label,
    ),
  ]
    .sort(([left], [right]) => compareCodeUnits({ left, right }))
    .map(([label, sharers]) => ({
      category: FILE_RECORDS_CATEGORY,
      label,
      ruleIds: mapClausesToRuleIds({
        rules: request.rules,
        addresses: sharers.flatMap((fileClauses) => fileClauses.addresses),
      }),
      scope: {
        kind: "files",
        files: sharers
          .map((fileClauses) => fileClauses.file)
          .sort((left, right) => compareCodeUnits({ left, right })),
      },
    }));

const createClauseWideBlocks = (request: {
  readonly records: readonly ExceptionRecord[];
  readonly rules: readonly ClauseRule[];
}): readonly OffBlock[] =>
  filterClauseWideRecords(request)
    .map((record) => clauseAddressText({ address: record.clause }))
    .sort((left, right) => compareCodeUnits({ left, right }))
    .map((address) => ({
      category: CLAUSE_WIDE_CATEGORY,
      label: address,
      ruleIds: mapClausesToRuleIds({ rules: request.rules, addresses: [address] }),
      scope: { kind: "every-file" },
    }));

export const mapRecordsToOffBlocks = (request: {
  readonly records: readonly ExceptionRecord[];
  readonly rules: readonly ClauseRule[];
}): readonly OffBlock[] => [...createFileRecordBlocks(request), ...createClauseWideBlocks(request)];
