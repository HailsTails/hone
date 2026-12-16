import { z } from "zod";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import type { CheckPiece, PieceClause } from "../../application/ports/settings-sources.ts";
import { isCatalogueName, type CatalogueName } from "../../domain/language-layer/catalogue-name.ts";
import {
  checkAddressOfNames,
  type CheckNames,
} from "../../domain/language-layer/check-address-text.ts";
import { SPECIFICS, type SpecificEditions } from "../../domain/language-layer/specifics.ts";
import type { VersionTwoLoadFailure } from "../../domain/report/load-failure.ts";
import type { Result } from "../../domain/result.ts";
import type {
  AuthoredPieceDeclaration,
  CheckScope,
} from "../../domain/rule-set/authored-rule-set-types.ts";
import type { PieceSettings } from "../../domain/rule-set/authored-rule-set-types.ts";
import type { EngineId } from "../../domain/rule-set/identifier-types.ts";
import { CONVENTION_KEYS, type ConventionKey } from "../../domain/settings/conventions.ts";
import { VOCABULARY_PARTS, type VocabularyPart } from "../../domain/vocabulary/vocabulary.ts";
import { editionSchema } from "../content-files/edition.ts";
import { parsedJson } from "../content-files/parsed-json.ts";
import { createNamedPieceFolderSegments } from "../content-files/rule-sets/piece-folder.ts";
import { anchorKindSchema, pieceFileSchema } from "../content-files/rule-sets/rule-set-reader.ts";
import {
  createRunnerFolderSegments,
  createSharedPluginFolderSegments,
  INSTALL_INFRASTRUCTURE_SEGMENTS,
} from "../node/modules/install-layout.ts";
import type { DeepReadonly, Equal } from "./protocol/runner-module/type-equality.ts";

const legacyPieceEntry = pieceFileSchema.shape.clauses.element.shape;

const catalogueNameSchema = z.string().refine(isCatalogueName);

export const namedPieceModuleScopeSchema = z.enum(["piece", "shared", "runner"]).default("piece");

export const checkScopeSchema = z.enum(["tests", "unit-tests", "production"]);

export const namedPieceImplementationSchema = z.strictObject({
  symptom: catalogueNameSchema,
  check: catalogueNameSchema,
});

export type NamedPiece = PieceClause & {
  readonly settings: PieceSettings;
  readonly forms: Readonly<Record<string, CheckNames>>;
  readonly conventions: readonly ConventionKey[];
  readonly vocabulary: readonly VocabularyPart[];
  readonly scope?: CheckScope | undefined;
  readonly findingSpecificsFrom?: SpecificEditions | undefined;
  readonly declarationPath: string;
  readonly implementation: CheckNames;
  readonly exampleOwner: CheckNames;
  readonly examplesPath: string;
};

const checkDeclaration = {
  version: z.literal(2),
  exceptions: z.enum(["allowed", "refused"]).default("allowed"),
  checkSettings: legacyPieceEntry.clauseSettings,
};

const implementationSchema = z.strictObject({
  ...checkDeclaration,
  anchor: anchorKindSchema,
  moduleScope: namedPieceModuleScopeSchema,
  conventions: z.array(z.enum(CONVENTION_KEYS)).default([]),
  vocabulary: z.array(z.enum(VOCABULARY_PARTS)).default([]),
  scope: checkScopeSchema.optional(),
  settings: z.record(z.string(), z.json()),
  forms: z.record(z.string(), namedPieceImplementationSchema).default({}),
  editions: legacyPieceEntry.editions,
  findingSpecificsFrom: z.partialRecord(z.enum(SPECIFICS), editionSchema).optional(),
});

const SHARED_SETTING_FIELDS: ReadonlySet<string> = new Set([
  "module",
  "pluginModule",
  "pluginNamespace",
  "reuses",
]);

const pointerSchema = z.strictObject({
  ...checkDeclaration,
  anchor: anchorKindSchema.optional(),
  settings: z
    .record(z.string(), z.json())
    .refine((settings) => Object.keys(settings).every((key) => !SHARED_SETTING_FIELDS.has(key)), {
      error: "implementation settings belong to the referenced declaration",
    })
    .default({}),
  vocabulary: z.array(z.enum(VOCABULARY_PARTS)).optional(),
  implementation: namedPieceImplementationSchema,
  editions: z.union([z.undefined(), legacyPieceEntry.editions]),
  examples: z.literal("with-implementation").optional(),
});

const namedPieceSchema = z.union([implementationSchema, pointerSchema]);

export const isAuthoredPieceDeclarationSchemaEqual: Equal<
  DeepReadonly<z.input<typeof namedPieceSchema>>,
  AuthoredPieceDeclaration
> = true;

type NamedPieceRequest = {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: Pick<PathPort, "join">;
  readonly installRoot: string;
  readonly ruleSetRoot: string;
  readonly mechanism: EngineId;
  readonly symptom: CatalogueName;
  readonly check: CatalogueName;
};

const readPieceDeclaration = (request: {
  readonly fileText: Pick<FileTextPort, "read">;
  readonly path: string;
  readonly address: string;
}): Result<z.output<typeof namedPieceSchema>, VersionTwoLoadFailure> => {
  const text = request.fileText.read({ path: request.path });
  if (text.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "file-unreadable",
        path: request.path,
        detail: `${request.address}: ${text.error.detail}`,
      },
    };
  }
  const document = parsedJson({ text: text.value });
  if (document.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: request.path,
        detail: `${request.address}: ${document.error}`,
      },
    };
  }
  const piece = namedPieceSchema.safeParse(document.value);
  return piece.success
    ? { outcome: "ok", value: piece.data }
    : {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: request.path,
          detail: `${request.address}: ${z.prettifyError(piece.error)}`,
        },
      };
};

export const createNamedPiecePath = (request: Omit<NamedPieceRequest, "fileText">): string =>
  request.path.join({ segments: [...createNamedPieceFolderSegments(request), "piece.json"] });

type PieceDeclaration = z.output<typeof namedPieceSchema>;

const readDeclaredPiece = (
  request: NamedPieceRequest & { readonly declarationPath: string },
): Result<PieceDeclaration, VersionTwoLoadFailure> => {
  const address = `${request.symptom}#${request.check}`;
  const path = request.declarationPath;
  if (request.fileText.exists({ path }) === "absent") {
    return {
      outcome: "failed",
      error: { kind: "piece-missing", address, mechanism: request.mechanism },
    };
  }
  return readPieceDeclaration({ fileText: request.fileText, path, address });
};

type PieceImplementation = z.output<typeof implementationSchema>;

const readSharedPiece = (
  request: NamedPieceRequest,
): Result<PieceImplementation, VersionTwoLoadFailure> => {
  const declarationPath = createNamedPiecePath(request);
  const shared = readDeclaredPiece({ ...request, declarationPath });
  if (shared.outcome === "failed") {
    return shared.error.kind === "piece-missing"
      ? {
          outcome: "failed",
          error: {
            kind: "file-malformed",
            path: declarationPath,
            detail: "referenced implementation is missing",
          },
        }
      : shared;
  }
  return "implementation" in shared.value
    ? {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: declarationPath,
          detail: "an implementation reference must point to a piece declaring its implementation",
        },
      }
    : { outcome: "ok", value: shared.value };
};

const resolveExamplesPath = (
  request: NamedPieceRequest & { readonly exampleOwner: CheckNames },
): string => {
  const { exampleOwner, fileText, installRoot, path, ruleSetRoot } = request;
  const file = `${exampleOwner.check}.examples.json`;
  const local = path.join({
    segments: [...createNamedPieceFolderSegments({ ...request, ...exampleOwner }), file],
  });
  if (ruleSetRoot !== installRoot || fileText.exists({ path: local }) === "present") return local;
  const shared = path.join({
    segments: [
      installRoot,
      ...INSTALL_INFRASTRUCTURE_SEGMENTS,
      "content-files",
      "rule-sets",
      "check-examples",
      exampleOwner.symptom,
      file,
    ],
  });
  return fileText.exists({ path: shared }) === "present" ? shared : local;
};

export const readNamedPiece = (
  request: NamedPieceRequest,
): Result<NamedPiece, VersionTwoLoadFailure> => {
  const declarationPath = createNamedPiecePath(request);
  const declared = readDeclaredPiece({ ...request, declarationPath });
  if (declared.outcome === "failed") return declared;
  const piece = declared.value;
  const localCheck = { symptom: request.symptom, check: request.check };
  const implementation = "implementation" in piece ? piece.implementation : localCheck;
  const shared: Result<PieceImplementation, VersionTwoLoadFailure> =
    "implementation" in piece
      ? readSharedPiece({ ...request, ...implementation })
      : { outcome: "ok", value: piece };
  if (shared.outcome === "failed") return shared;
  const owner = shared.value;
  if (owner.moduleScope !== "piece" && request.ruleSetRoot !== request.installRoot) {
    return {
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: declarationPath,
        detail: "a team piece must keep its module in its own piece folder",
      },
    };
  }
  const exampleOwner =
    "examples" in piece && piece.examples === "with-implementation" ? implementation : localCheck;
  const moduleFolder =
    owner.moduleScope === "shared"
      ? createSharedPluginFolderSegments(request)
      : owner.moduleScope === "runner"
        ? createRunnerFolderSegments(request)
        : createNamedPieceFolderSegments({ ...request, ...implementation });
  return {
    outcome: "ok",
    value: {
      anchor: piece.anchor ?? owner.anchor,
      exceptions: piece.exceptions,
      settings: { ...owner.settings, ...piece.settings },
      declarations: piece.checkSettings,
      editions: piece.editions ?? owner.editions,
      forms: owner.forms,
      conventions: owner.conventions,
      vocabulary: ("vocabulary" in piece ? piece.vocabulary : undefined) ?? owner.vocabulary,
      scope: owner.scope,
      findingSpecificsFrom: owner.findingSpecificsFrom,
      declarationPath,
      implementation,
      exampleOwner,
      examplesPath: resolveExamplesPath({ ...request, exampleOwner }),
      pieceRoot: request.path.join({ segments: moduleFolder }),
    },
  };
};

export const mapNamedPieceToCheckPiece = (piece: NamedPiece): CheckPiece => ({
  anchor: piece.anchor,
  exceptions: piece.exceptions,
  pieceRoot: piece.pieceRoot,
  settings: piece.settings,
  declarations: piece.declarations,
  editions: piece.editions,
  conventions: piece.conventions,
  vocabulary: piece.vocabulary,
  scope: piece.scope,
  findingSpecificsFrom: piece.findingSpecificsFrom,
  forms: Object.fromEntries(
    Object.entries(piece.forms).map(([form, name]) => [form, checkAddressOfNames(name)]),
  ),
});
