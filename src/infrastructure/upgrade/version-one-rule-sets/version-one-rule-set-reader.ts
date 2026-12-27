import { z } from "zod";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { FieldPath } from "../../../domain/json-values/field-refused.ts";
import type { UpgradeReadFailure } from "../../../domain/records/upgrade/upgrade-read-failure.ts";
import type {
  ClauseDefinition,
  DisciplineFile,
  PieceFile,
} from "../../../domain/records/upgrade/version-one-rule-set-types.ts";
import type { VersionOneFieldRefused } from "../../../domain/report/upgrade/version-one-field-refused.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import { type EngineId } from "../../../domain/rule-set/identifier-types.ts";
import type { SourceCaseFault } from "../../../domain/rule-set/source-case-fault.ts";
import type {
  ClauseId,
  DisciplineId,
} from "../../../domain/rule-set/upgrade/version-one-identifier-types.ts";
import { VERSION_ONE_ENGINE_IDS } from "../../../domain/rule-set/upgrade/version-one-identifiers.ts";
import { declaredEditionsSchema, mapEditionsToRefusedFields } from "../../content-files/edition.ts";
import {
  anchorKindSchema,
  checkSettingDeclarationsSchema,
  mapSettingDeclarationsToRefusedFields,
} from "../../content-files/rule-sets/rule-set-documents.ts";
import type { DeepReadonly, Equal } from "../../engines/protocol/runner-module/type-equality.ts";
import { readClauseCases } from "./clause-cases.ts";
import { readVersionOneDocumentFields } from "./version-one-document-fields.ts";
import { clauseIdSchema, disciplineIdSchema } from "./version-one-identifier-schemas.ts";
import { readVersionOneJson, SUPPORTED_VERSION } from "./version-one-json.ts";
import { createPieceFolderSegments } from "./version-one-piece-folder.ts";

const ruleSetMechanismSchema = z
  .enum([...VERSION_ONE_ENGINE_IDS, "audit"])
  .transform((engine): EngineId => (engine === "audit" ? "walker" : engine));

const clauseDefinitionSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("mechanical"),
      id: clauseIdSchema,
      summary: z.string(),
      mechanisms: z.array(ruleSetMechanismSchema).min(1),
      anchor: anchorKindSchema,
      exceptions: z.enum(["allowed", "refused"]).default("allowed"),
      cases: z.unknown(),
    })
    .transform((clause) => ({
      summary: clause.summary,
      definition: {
        kind: clause.kind,
        id: clause.id,
        mechanisms: clause.mechanisms,
        anchor: clause.anchor,
        exceptions: clause.exceptions,
        cases: clause.cases,
      },
    })),
  z
    .object({
      kind: z.literal("judgement"),
      id: clauseIdSchema,
      summary: z.string(),
      enforcedBy: z.literal("review"),
    })
    .transform((clause) => ({
      summary: clause.summary,
      definition: { kind: clause.kind, id: clause.id, enforcedBy: clause.enforcedBy },
    })),
]);

type ClauseWire = z.output<typeof clauseDefinitionSchema>;

const disciplineFileSchema = z.object({
  version: z.literal(SUPPORTED_VERSION),
  id: disciplineIdSchema,
  clauses: z.array(clauseDefinitionSchema),
});

export const pieceFileSchema = z.object({
  version: z.literal(SUPPORTED_VERSION),
  discipline: disciplineIdSchema,
  mechanism: ruleSetMechanismSchema,
  clauses: z.array(
    z.object({
      clause: clauseIdSchema,
      settings: z.unknown(),
      clauseSettings: checkSettingDeclarationsSchema,
      editions: declaredEditionsSchema,
    }),
  ),
});

type PieceWire = z.output<typeof pieceFileSchema>;

export const isPieceFileSchemaEqual: Equal<
  DeepReadonly<z.output<typeof pieceFileSchema>>,
  PieceFile
> = true;

const mapRepeatedTextsToRefusedFields = (request: {
  readonly texts: readonly string[];
  readonly path: (index: number) => FieldPath;
}): readonly VersionOneFieldRefused[] =>
  request.texts.flatMap((text, index) => {
    const first = request.texts.indexOf(text);
    return first === index
      ? []
      : [
          {
            kind: "field-refused",
            path: request.path(index),
            refusal: { kind: "value-repeated", first },
          },
        ];
  });

const createDiffersFromFolder = (request: {
  readonly field: string;
  readonly value: string;
  readonly folder: string;
}): readonly VersionOneFieldRefused[] =>
  request.value === request.folder
    ? []
    : [
        {
          kind: "field-refused",
          path: [request.field],
          refusal: { kind: "differs-from-folder", folder: request.folder },
        },
      ];

const createRuleSetInvalid = (request: {
  readonly path: string;
  readonly fields: readonly VersionOneFieldRefused[];
}): { readonly outcome: "failed"; readonly error: UpgradeReadFailure } => ({
  outcome: "failed",
  error: {
    kind: "rule-set-invalid",
    path: request.path,
    fault: { kind: "version-one-fields-refused", fields: request.fields },
  },
});

export const disciplineFilePath = (request: {
  readonly path: PathPort;
  readonly ruleSetRoot: AbsolutePath;
  readonly discipline: DisciplineId;
}): string =>
  request.path.join({
    segments: [request.ruleSetRoot, "rules", request.discipline, "discipline.json"],
  });

export const pieceFilePath = (request: {
  readonly path: PathPort;
  readonly ruleSetRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly mechanism: EngineId;
  readonly discipline: DisciplineId;
}): string =>
  request.path.join({ segments: [...createPieceFolderSegments(request), "piece.json"] });

export type SummarisedDiscipline = {
  readonly file: DisciplineFile;
  readonly summaries: ReadonlyMap<ClauseId, string>;
};

type DisciplineRequest = {
  readonly fileText: FileTextPort;
  readonly path: string;
  readonly discipline: DisciplineId;
};

const readClauseDefinition = (request: {
  readonly clause: ClauseWire;
  readonly index: number;
}): Result<ClauseDefinition, readonly SourceCaseFault[]> => {
  const { definition } = request.clause;
  if (definition.kind === "judgement") {
    return { outcome: "ok", value: definition };
  }
  const cases = readClauseCases({ document: definition.cases });
  return cases.outcome === "ok"
    ? { outcome: "ok", value: { ...definition, cases: cases.value } }
    : {
        outcome: "failed",
        error: cases.error.map((fault) =>
          fault.kind === "field-refused"
            ? { ...fault, path: ["clauses", request.index, "cases", ...fault.path] }
            : fault,
        ),
      };
};

const readClauseDefinitions = (request: {
  readonly clauses: readonly ClauseWire[];
}): Result<readonly ClauseDefinition[], readonly SourceCaseFault[]> => {
  const read = request.clauses.map((clause, index) => readClauseDefinition({ clause, index }));
  const faults = read.flatMap((clause) => (clause.outcome === "failed" ? clause.error : []));
  return faults.length > 0
    ? { outcome: "failed", error: faults }
    : {
        outcome: "ok",
        value: read.flatMap((clause) => (clause.outcome === "ok" ? [clause.value] : [])),
      };
};

const mapDocumentToDiscipline = (
  request: DisciplineRequest & { readonly document: unknown },
): Result<SummarisedDiscipline, UpgradeReadFailure> => {
  const { path } = request;
  const parsed = readVersionOneDocumentFields({
    schema: disciplineFileSchema,
    document: request.document,
  });
  if (parsed.outcome === "failed") {
    return createRuleSetInvalid({ path, fields: parsed.error });
  }
  const { id, clauses } = parsed.value;
  const refused = [
    ...createDiffersFromFolder({ field: "id", value: id, folder: request.discipline }),
    ...mapRepeatedTextsToRefusedFields({
      texts: clauses.map((clause) => clause.definition.id),
      path: (index) => ["clauses", index, "id"],
    }),
  ];
  if (refused.length > 0) {
    return createRuleSetInvalid({ path, fields: refused });
  }
  const definitions = readClauseDefinitions({ clauses });
  return definitions.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "rule-set-invalid",
          path,
          fault: { kind: "clause-cases-refused", faults: definitions.error },
        },
      }
    : {
        outcome: "ok",
        value: {
          file: { version: parsed.value.version, id, clauses: definitions.value },
          summaries: new Map(clauses.map((clause) => [clause.definition.id, clause.summary])),
        },
      };
};

export const readSummarisedDisciplineFile = (
  request: DisciplineRequest,
): Result<SummarisedDiscipline, UpgradeReadFailure> => {
  const document = readVersionOneJson(request);
  return document.outcome === "failed"
    ? document
    : mapDocumentToDiscipline({ ...request, document: document.value });
};

export const readDisciplineFile = (
  request: DisciplineRequest,
): Result<DisciplineFile, UpgradeReadFailure> => {
  const summarised = readSummarisedDisciplineFile(request);
  return summarised.outcome === "failed"
    ? summarised
    : { outcome: "ok", value: summarised.value.file };
};

const mapEntryToRefusedFields = (request: {
  readonly entry: PieceWire["clauses"][number];
  readonly index: number;
  readonly discipline: DisciplineFile;
}): readonly VersionOneFieldRefused[] => {
  const { entry, index } = request;
  const definition = request.discipline.clauses.find((clause) => clause.id === entry.clause);
  if (definition === undefined) {
    return [
      {
        kind: "field-refused",
        path: ["clauses", index, "clause"],
        refusal: { kind: "clause-undeclared", discipline: request.discipline.id },
      },
    ];
  }
  const cases =
    definition.kind === "mechanical" ? [...definition.cases.flag, ...definition.cases.allow] : [];
  return cases.flatMap((sourceCase): readonly VersionOneFieldRefused[] =>
    sourceCase.edition === undefined || entry.editions.declared.includes(sourceCase.edition)
      ? []
      : [
          {
            kind: "field-refused",
            path: ["clauses", index, "editions", "declared"],
            refusal: {
              kind: "case-edition-undeclared",
              edition: sourceCase.edition,
              sourceCase: sourceCase.name,
            },
          },
        ],
  );
};

const mapPieceToRefusedFields = (request: {
  readonly piece: PieceWire;
  readonly mechanism: EngineId;
  readonly discipline: DisciplineFile;
}): readonly VersionOneFieldRefused[] => {
  const { piece } = request;
  return [
    ...createDiffersFromFolder({
      field: "discipline",
      value: piece.discipline,
      folder: request.discipline.id,
    }),
    ...createDiffersFromFolder({
      field: "mechanism",
      value: piece.mechanism,
      folder: request.mechanism,
    }),
    ...mapRepeatedTextsToRefusedFields({
      texts: piece.clauses.map((entry) => entry.clause),
      path: (index) => ["clauses", index, "clause"],
    }),
    ...piece.clauses.flatMap((entry, index) => [
      ...mapSettingDeclarationsToRefusedFields({
        path: ["clauses", index, "clauseSettings"],
        declarations: entry.clauseSettings,
      }),
      ...mapEditionsToRefusedFields({
        editions: entry.editions,
        path: ["clauses", index, "editions"],
      }),
      ...mapEntryToRefusedFields({ entry, index, discipline: request.discipline }),
    ]),
  ];
};

export const readPieceFile = (request: {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly ruleSetRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly mechanism: EngineId;
  readonly discipline: DisciplineFile;
}): Result<PieceFile, UpgradeReadFailure> => {
  const path = pieceFilePath({
    path: request.path,
    ruleSetRoot: request.ruleSetRoot,
    installRoot: request.installRoot,
    mechanism: request.mechanism,
    discipline: request.discipline.id,
  });
  const document = readVersionOneJson({ fileText: request.fileText, path });
  if (document.outcome === "failed") {
    return document;
  }
  const parsed = readVersionOneDocumentFields({
    schema: pieceFileSchema,
    document: document.value,
  });
  if (parsed.outcome === "failed") {
    return createRuleSetInvalid({ path, fields: parsed.error });
  }
  const refused = mapPieceToRefusedFields({
    piece: parsed.value,
    mechanism: request.mechanism,
    discipline: request.discipline,
  });
  return refused.length > 0 ? createRuleSetInvalid({ path, fields: refused }) : parsed;
};
