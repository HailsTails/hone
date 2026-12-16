import type { ExceptionRecord } from "../../../../../domain/records/discipline-exceptions/exception-record.ts";
import type { RepoPath } from "../../../../../domain/repository/repo-path-types.ts";
import type { ClauseAddress } from "../../../../../domain/rule-set/clause-address-types.ts";
import {
  type ClauseIndex,
  clauseAddressText,
  createClauseIndex,
  createGroupedClauseIndex,
  readClauseEntries,
  readClauseEntry,
} from "../../../../../domain/rule-set/clause-address.ts";
import { escapedGlobPath } from "../../../protocol/check-scope/escaped-glob-path.ts";
import { SOURCE_FILES } from "../../../protocol/check-scope/scope-patterns.ts";
import type { RuleOptions } from "../../../protocol/plugin-settings/eslint-piece-settings-types.ts";
import type { NamespaceRule } from "../pieces/namespace-sources.ts";
import { enabledRuleEntry, reservedNamespace } from "../toolchain/eslint-instance.ts";
import { createNamespacePluginText, type NamespacePluginText } from "./namespace-plugin-text.ts";

export type ProjectedClause = {
  readonly address: ClauseAddress;
  readonly ruleId: string;
  readonly options: RuleOptions;
};

export type ProjectedPiece = {
  readonly pluginNamespace: string;
  readonly pluginImports: readonly string[];
  readonly pluginRules: readonly NamespaceRule[];
  readonly clauses: readonly ProjectedClause[];
};

type RuleLine = { readonly ruleId: string; readonly entry: string };

type ClauseRuleId = { readonly clause: ClauseAddress; readonly ruleId: string };

type ClauseRuleIds = ClauseIndex<readonly ClauseRuleId[]>;

type FileRecord = Exclude<ExceptionRecord, { readonly kind: "clause-wide-carve-out" }>;

type ClauseWideRecord = Extract<ExceptionRecord, { readonly kind: "clause-wide-carve-out" }>;

type FileClauses = {
  readonly file: RepoPath;
  readonly clauses: readonly ClauseAddress[];
  readonly clausesText: string;
};

type FileRecordGroup = {
  readonly clausesText: string;
  readonly clauses: readonly ClauseAddress[];
  readonly files: readonly RepoPath[];
};

const FILE_RECORDS_CATEGORY = "file-records";

const CLAUSE_SEPARATOR = ", ";

const codeUnitOrder = (request: { readonly left: string; readonly right: string }): number => {
  if (request.left < request.right) {
    return -1;
  }
  return request.left > request.right ? 1 : 0;
};

const quoted = (request: { readonly text: string }): string => JSON.stringify(request.text);

const rulesLine = (request: { readonly rules: readonly RuleLine[] }): string =>
  `    rules: { ${[...request.rules]
    .sort((left, right) => codeUnitOrder({ left: left.ruleId, right: right.ruleId }))
    .map((rule) => `${quoted({ text: rule.ruleId })}: ${rule.entry}`)
    .join(", ")} },`;

const enabledLine = (request: { readonly clause: ProjectedClause }): RuleLine => ({
  ruleId: request.clause.ruleId,
  entry: JSON.stringify(enabledRuleEntry({ options: request.clause.options })),
});

const offLines = (request: { readonly ruleIds: readonly string[] }): readonly RuleLine[] =>
  request.ruleIds.map((ruleId) => ({ ruleId, entry: quoted({ text: "off" }) }));

const blockText = (request: { readonly lines: readonly string[] }): string =>
  ["  {", ...request.lines, "  },"].join("\n");

const pieceBlock = (request: { readonly piece: ProjectedPiece; readonly plugin: string }): string =>
  blockText({
    lines: [
      `    name: ${quoted({ text: `${reservedNamespace}/piece/${request.piece.pluginNamespace}` })},`,
      `    files: [${quoted({ text: SOURCE_FILES })}],`,
      `    plugins: { ${quoted({ text: request.piece.pluginNamespace })}: ${request.plugin} },`,
      rulesLine({ rules: request.piece.clauses.map((clause) => enabledLine({ clause })) }),
    ],
  });

const createClauseRuleIds = (request: {
  readonly pieces: readonly ProjectedPiece[];
}): ClauseRuleIds =>
  createGroupedClauseIndex({
    members: request.pieces.flatMap((piece) =>
      piece.clauses.map(({ address, ruleId }) => ({ clause: address, ruleId })),
    ),
  });

const mapClauseToRuleIds = (request: {
  readonly ruleIds: ClauseRuleIds;
  readonly address: ClauseAddress;
}): readonly string[] =>
  (readClauseEntry({ index: request.ruleIds, clause: request.address }) ?? [])
    .map(({ ruleId }) => ruleId)
    .sort((left, right) => codeUnitOrder({ left, right }));

const filesLines = (request: { readonly files: readonly RepoPath[] }): readonly string[] => [
  "    files: [",
  ...request.files.map((file) => `      ${quoted({ text: escapedGlobPath({ path: file }) })},`),
  "    ],",
];

const createFileRecordGroupBlock = (request: {
  readonly group: FileRecordGroup;
  readonly ruleIds: ClauseRuleIds;
}): string =>
  blockText({
    lines: [
      `    name: ${quoted({ text: `${reservedNamespace}/${FILE_RECORDS_CATEGORY}/${request.group.clausesText}` })},`,
      ...filesLines({ files: request.group.files }),
      rulesLine({
        rules: offLines({
          ruleIds: [
            ...new Set(
              request.group.clauses.flatMap((address) =>
                mapClauseToRuleIds({ ruleIds: request.ruleIds, address }),
              ),
            ),
          ],
        }),
      }),
    ],
  });

const createClauseWideBlock = (request: {
  readonly record: ClauseWideRecord;
  readonly ruleIds: ClauseRuleIds;
}): string =>
  blockText({
    lines: [
      `    name: ${quoted({
        text: `${reservedNamespace}/${request.record.kind}/${clauseAddressText({ address: request.record.clause })}`,
      })},`,
      rulesLine({
        rules: offLines({
          ruleIds: mapClauseToRuleIds({ ruleIds: request.ruleIds, address: request.record.clause }),
        }),
      }),
    ],
  });

const clauseWideOrder = (request: {
  readonly left: ClauseWideRecord;
  readonly right: ClauseWideRecord;
}): number =>
  codeUnitOrder({
    left: clauseAddressText({ address: request.left.clause }),
    right: clauseAddressText({ address: request.right.clause }),
  });

const fileRecordsOf = (request: {
  readonly records: readonly ExceptionRecord[];
}): readonly FileRecord[] =>
  request.records.flatMap((record) => (record.kind === "clause-wide-carve-out" ? [] : [record]));

const mapClausesToDistinctSorted = (request: {
  readonly clauses: readonly ClauseAddress[];
}): readonly ClauseAddress[] =>
  readClauseEntries({
    index: createClauseIndex({ entries: request.clauses.map((address) => [address, address]) }),
  }).toSorted((left, right) =>
    codeUnitOrder({
      left: clauseAddressText({ address: left }),
      right: clauseAddressText({ address: right }),
    }),
  );

const clausesOfEachFile = (request: {
  readonly records: readonly FileRecord[];
}): readonly FileClauses[] =>
  [...Map.groupBy(request.records, (record) => record.file)].map(([file, records]) => {
    const clauses = mapClausesToDistinctSorted({ clauses: records.map((record) => record.clause) });
    return {
      file,
      clauses,
      clausesText: clauses.map((address) => clauseAddressText({ address })).join(CLAUSE_SEPARATOR),
    };
  });

const fileRecordGroups = (request: {
  readonly records: readonly ExceptionRecord[];
}): readonly FileRecordGroup[] =>
  [
    ...Map.groupBy(
      clausesOfEachFile({ records: fileRecordsOf(request) }),
      (fileClauses) => fileClauses.clausesText,
    ),
  ]
    .sort(([left], [right]) => codeUnitOrder({ left, right }))
    .map(([clausesText, sharers]) => ({
      clausesText,
      clauses: mapClausesToDistinctSorted({
        clauses: sharers.flatMap((fileClauses) => fileClauses.clauses),
      }),
      files: sharers
        .map((fileClauses) => fileClauses.file)
        .sort((left, right) => codeUnitOrder({ left, right })),
    }));

const sortedClauseWideRecords = (request: {
  readonly records: readonly ExceptionRecord[];
}): readonly ClauseWideRecord[] =>
  request.records
    .flatMap((record) => (record.kind === "clause-wide-carve-out" ? [record] : []))
    .sort((left, right) => clauseWideOrder({ left, right }));

const sortedPieces = (request: {
  readonly pieces: readonly ProjectedPiece[];
}): readonly ProjectedPiece[] =>
  [...request.pieces].sort((left, right) =>
    codeUnitOrder({ left: left.pluginNamespace, right: right.pluginNamespace }),
  );

type PieceText = { readonly piece: ProjectedPiece; readonly text: NamespacePluginText };

const mapPiecesToTexts = (request: {
  readonly pieces: readonly ProjectedPiece[];
  readonly namespacePluginSpecifier: string;
}): readonly PieceText[] =>
  request.pieces.map((piece, index) => ({
    piece,
    text: createNamespacePluginText({
      namespace: piece.pluginNamespace,
      importName: `piece${index}`,
      namespacePluginSpecifier: request.namespacePluginSpecifier,
      specifiers: piece.pluginImports,
      rules: piece.pluginRules,
    }),
  }));

const createConfigBlocks = (request: {
  readonly pieces: readonly ProjectedPiece[];
  readonly texts: readonly PieceText[];
  readonly records: readonly ExceptionRecord[];
}): readonly string[] => {
  const ruleIds = createClauseRuleIds({ pieces: request.pieces });
  return [
    ...request.texts.map(({ piece, text }) => pieceBlock({ piece, plugin: text.plugin })),
    ...fileRecordGroups({ records: request.records }).map((group) =>
      createFileRecordGroupBlock({ group, ruleIds }),
    ),
    ...sortedClauseWideRecords({ records: request.records }).map((record) =>
      createClauseWideBlock({ record, ruleIds }),
    ),
  ];
};

export const projectionText = (request: {
  readonly selectedPieces: readonly ProjectedPiece[];
  readonly records: readonly ExceptionRecord[];
  readonly namespacePluginSpecifier: string;
}): string => {
  const pieces = sortedPieces({ pieces: request.selectedPieces });
  const texts = mapPiecesToTexts({
    pieces,
    namespacePluginSpecifier: request.namespacePluginSpecifier,
  });
  const imports = texts.flatMap(({ text }) => text.imports);
  const blocks = createConfigBlocks({ pieces, texts, records: request.records });
  return `${imports.join("\n")}\n\nexport default [\n${blocks.join("\n")}\n];\n`;
};
