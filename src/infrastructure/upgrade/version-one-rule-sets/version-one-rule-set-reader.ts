import { z } from "zod";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { VersionTwoLoadFailure } from "../../../domain/report/load-failure.ts";
import type { AbsolutePath } from "../../../domain/repository/absolute-path-types.ts";
import type { Result } from "../../../domain/result.ts";
import type {
  ClauseId,
  DisciplineId,
  EngineId,
} from "../../../domain/rule-set/identifier-types.ts";
import type {
  ClauseDefinition,
  DisciplineFile,
  PieceFile,
} from "../../../domain/rule-set/rule-set-types.ts";
import type { SourceCaseFault } from "../../../domain/rule-set/source-case-fault.ts";
import { clauseEditionsSchema, mapEditionsToRefusedFields } from "../../content-files/edition.ts";
import {
  anchorKindSchema,
  clauseSettingDeclarationsSchema,
  mapEntriesToCount,
  mapSettingDeclarationsToRefusedFields,
  readClauseCases,
  readVersionOneJson,
  SUPPORTED_VERSION,
} from "../../content-files/rule-sets/rule-set-documents.ts";
import type { DeepReadonly, Equal } from "../../engines/protocol/runner-module/type-equality.ts";
import {
  clauseIdSchema,
  disciplineIdSchema,
  engineIdSchema,
} from "../../hone-config-file/identifiers.ts";
import { versionOneEngineIdSchema } from "./version-one-engine-id.ts";
import { createPieceFolderSegments } from "./version-one-piece-folder.ts";

const textDistinctness = (texts: readonly string[]): "distinct" | "repeated" =>
  new Set(texts).size === texts.length ? "distinct" : "repeated";

const ruleSetMechanismSchema = z.string().transform((text, context): EngineId => {
  const parsed = versionOneEngineIdSchema.safeParse(text);
  if (parsed.success) {
    return parsed.data;
  }
  context.addIssue({
    code: "custom",
    message: `not a mechanism: expected one of ${engineIdSchema.options.join(", ")}`,
  });
  return z.NEVER;
});

const clauseDefinitionSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("mechanical"),
      id: clauseIdSchema,
      summary: z.string(),
      mechanisms: z
        .array(ruleSetMechanismSchema)
        .refine((entries) => mapEntriesToCount(entries) === "some", {
          error: "a mechanical clause names no mechanism",
        }),
      anchor: anchorKindSchema,
      exceptions: z.enum(["allowed", "refused"]).default("allowed"),
      cases: z.unknown(),
    })
    .transform((clause) => ({
      kind: clause.kind,
      id: clause.id,
      mechanisms: clause.mechanisms,
      anchor: clause.anchor,
      exceptions: clause.exceptions,
      cases: clause.cases,
    })),
  z
    .object({
      kind: z.literal("judgement"),
      id: clauseIdSchema,
      summary: z.string(),
      enforcedBy: z.literal("review"),
    })
    .transform((clause) => ({ kind: clause.kind, id: clause.id, enforcedBy: clause.enforcedBy })),
]);

type ClauseWire = z.output<typeof clauseDefinitionSchema>;

const disciplineFileSchema = z.object({
  version: z.literal(SUPPORTED_VERSION),
  id: disciplineIdSchema,
  clauses: z
    .array(clauseDefinitionSchema)
    .refine((clauses) => textDistinctness(clauses.map((clause) => clause.id)) === "distinct", {
      error: "two clauses share an id",
    }),
});

export const pieceFileSchema = z.object({
  version: z.literal(SUPPORTED_VERSION),
  discipline: disciplineIdSchema,
  mechanism: ruleSetMechanismSchema,
  clauses: z
    .array(
      z.object({
        clause: clauseIdSchema,
        settings: z.unknown(),
        clauseSettings: clauseSettingDeclarationsSchema,
        editions: clauseEditionsSchema,
      }),
    )
    .refine((entries) => textDistinctness(entries.map((entry) => entry.clause)) === "distinct", {
      error: "two entries name the same clause",
    }),
});

export const isPieceFileSchemaEqual: Equal<
  DeepReadonly<z.output<typeof pieceFileSchema>>,
  PieceFile
> = true;

const isContentRefusal = (issue: z.core.$ZodIssue) =>
  issue.code === "custom" || issue.code === "invalid_format";

const mapSchemaErrorToFailure = (request: {
  readonly path: string;
  readonly error: z.ZodError;
}): VersionTwoLoadFailure => {
  const detail = z.prettifyError(request.error);
  return request.error.issues.every(isContentRefusal)
    ? { kind: "rule-set-invalid", path: request.path, fault: { kind: "unconverted", text: detail } }
    : { kind: "file-malformed", path: request.path, detail: { kind: "unconverted", text: detail } };
};

const createRuleSetInvalid = (request: {
  readonly path: string;
  readonly detail: string;
}): { readonly outcome: "failed"; readonly error: VersionTwoLoadFailure } => ({
  outcome: "failed",
  error: {
    kind: "rule-set-invalid",
    path: request.path,
    fault: { kind: "unconverted", text: request.detail },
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

const clauseSummariesSchema = z.object({
  clauses: z.array(z.object({ id: clauseIdSchema, summary: z.string() })),
});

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
  const { clause, index } = request;
  if (clause.kind === "judgement") {
    return { outcome: "ok", value: clause };
  }
  const cases = readClauseCases({ document: clause.cases });
  return cases.outcome === "ok"
    ? { outcome: "ok", value: { ...clause, cases: cases.value } }
    : {
        outcome: "failed",
        error: cases.error.map((fault) =>
          fault.kind === "field-refused"
            ? { ...fault, path: ["clauses", index, "cases", ...fault.path] }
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
): Result<DisciplineFile, VersionTwoLoadFailure> => {
  const { path } = request;
  const parsed = disciplineFileSchema.safeParse(request.document);
  if (!parsed.success) {
    return { outcome: "failed", error: mapSchemaErrorToFailure({ path, error: parsed.error }) };
  }
  if (parsed.data.id !== request.discipline) {
    return createRuleSetInvalid({
      path,
      detail: `id ${parsed.data.id} differs from its folder name ${request.discipline}`,
    });
  }
  const clauses = readClauseDefinitions({ clauses: parsed.data.clauses });
  return clauses.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "rule-set-invalid",
          path,
          fault: { kind: "clause-cases-refused", faults: clauses.error },
        },
      }
    : { outcome: "ok", value: { ...parsed.data, clauses: clauses.value } };
};

export const readSummarisedDisciplineFile = (
  request: DisciplineRequest,
): Result<SummarisedDiscipline, VersionTwoLoadFailure> => {
  const document = readVersionOneJson(request);
  if (document.outcome === "failed") {
    return document;
  }
  const file = mapDocumentToDiscipline({ ...request, document: document.value });
  if (file.outcome === "failed") {
    return file;
  }
  const summaries = clauseSummariesSchema.safeParse(document.value);
  return summaries.success
    ? {
        outcome: "ok",
        value: {
          file: file.value,
          summaries: new Map(summaries.data.clauses.map(({ id, summary }) => [id, summary])),
        },
      }
    : {
        outcome: "failed",
        error: mapSchemaErrorToFailure({ path: request.path, error: summaries.error }),
      };
};

export const readDisciplineFile = (
  request: DisciplineRequest,
): Result<DisciplineFile, VersionTwoLoadFailure> => {
  const document = readVersionOneJson(request);
  return document.outcome === "failed"
    ? document
    : mapDocumentToDiscipline({ ...request, document: document.value });
};

type MechanicalDefinition = Extract<
  DisciplineFile["clauses"][number],
  { readonly kind: "mechanical" }
>;

const undeclaredCaseEditionOf = (request: {
  readonly piece: PieceFile;
  readonly discipline: DisciplineFile;
}): string | undefined =>
  request.piece.clauses
    .flatMap((entry) => {
      const definition = request.discipline.clauses.find(
        (clause): clause is MechanicalDefinition =>
          clause.id === entry.clause && clause.kind === "mechanical",
      );
      const cases =
        definition === undefined ? [] : [...definition.cases.flag, ...definition.cases.allow];
      return cases.flatMap((sourceCase) =>
        sourceCase.edition === undefined || entry.editions.declared.includes(sourceCase.edition)
          ? []
          : [
              `case ${sourceCase.name} of clause ${entry.clause} runs under edition ${sourceCase.edition}, which this piece does not declare; it declares ${entry.editions.declared.join(", ")}`,
            ],
      );
    })
    .at(0);

export const readPieceFile = (request: {
  readonly fileText: FileTextPort;
  readonly path: PathPort;
  readonly ruleSetRoot: AbsolutePath;
  readonly installRoot: AbsolutePath;
  readonly mechanism: EngineId;
  readonly discipline: DisciplineFile;
}): Result<PieceFile, VersionTwoLoadFailure> => {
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
  const parsed = pieceFileSchema.safeParse(document.value);
  if (!parsed.success) {
    return { outcome: "failed", error: mapSchemaErrorToFailure({ path, error: parsed.error }) };
  }
  const piece = parsed.data;
  const refused = piece.clauses.flatMap((entry, index) => [
    ...mapSettingDeclarationsToRefusedFields({
      path: ["clauses", index, "clauseSettings"],
      declarations: entry.clauseSettings,
    }),
    ...mapEditionsToRefusedFields({
      editions: entry.editions,
      path: ["clauses", index, "editions"],
    }),
  ]);
  if (refused.length > 0) {
    return {
      outcome: "failed",
      error: { kind: "rule-set-invalid", path, fault: { kind: "fields-refused", fields: refused } },
    };
  }
  if (piece.discipline !== request.discipline.id) {
    return createRuleSetInvalid({
      path,
      detail: `discipline ${piece.discipline} differs from its folder name ${request.discipline.id}`,
    });
  }
  if (piece.mechanism !== request.mechanism) {
    return createRuleSetInvalid({
      path,
      detail: `mechanism ${piece.mechanism} differs from its folder name ${request.mechanism}`,
    });
  }
  const declared = request.discipline.clauses.map((clause) => clause.id);
  const undeclared = piece.clauses.find((entry) => !declared.includes(entry.clause));
  if (undeclared !== undefined) {
    return createRuleSetInvalid({
      path,
      detail: `clause ${undeclared.clause} is not declared by discipline ${request.discipline.id}`,
    });
  }
  const unsupported = undeclaredCaseEditionOf({ piece, discipline: request.discipline });
  if (unsupported !== undefined) {
    return createRuleSetInvalid({ path, detail: unsupported });
  }
  return { outcome: "ok", value: piece };
};
