import { z } from "zod";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import type { CheckPiece, PieceClause } from "../../application/ports/settings-sources.ts";
import { isCatalogueName, type CatalogueName } from "../../domain/language-layer/catalogue-name.ts";
import {
  mapCheckNamesToAddressText,
  type CheckNames,
  mapCheckToAddressText,
} from "../../domain/language-layer/check-address-text.ts";
import { SPECIFICS, type SpecificEditions } from "../../domain/language-layer/specifics.ts";
import type { LoadFailure } from "../../domain/report/load-failure.ts";
import type { ParserText } from "../../domain/report/parser-text.ts";
import type { UnconvertedText } from "../../domain/report/unconverted-text.ts";
import type { Result } from "../../domain/result.ts";
import type {
  AuthoredPieceDeclaration,
  CheckScope,
  ClauseSettingDeclarations,
} from "../../domain/rule-set/authored-rule-set-types.ts";
import {
  CHECK_SCOPES,
  CLAUSE_EXCEPTIONS,
  PIECE_MODULE_SCOPES,
  type PieceSettings,
} from "../../domain/rule-set/authored-rule-set-types.ts";
import type { EngineId } from "../../domain/rule-set/identifier-types.ts";
import {
  createCheckSettingDeclarations,
  type CheckSettingDeclarations,
} from "../../domain/settings/clause-settings/check-setting-declarations.ts";
import type { SettingDeclarationRefused } from "../../domain/settings/clause-settings/check-setting-refusal.ts";
import { CONVENTION_KEYS, type ConventionKey } from "../../domain/settings/conventions.ts";
import { clauseEditionsSchema, editionSchema } from "../content-files/edition.ts";
import { mapTextToJson } from "../content-files/parsed-json.ts";
import { createNamedPieceFolderSegments } from "../content-files/rule-sets/piece-folder.ts";
import {
  anchorKindSchema,
  clauseSettingDeclarationsSchema,
} from "../content-files/rule-sets/rule-set-documents.ts";
import {
  createRunnerFolderSegments,
  createSharedPluginFolderSegments,
  INSTALL_INFRASTRUCTURE_SEGMENTS,
} from "../node/modules/install-layout.ts";
import { mapPieceToTypeNeed } from "./piece-type-need.ts";
import type { DeepReadonly, Equal } from "./protocol/runner-module/type-equality.ts";

const catalogueNameSchema = z.string().refine(isCatalogueName);

export const namedPieceModuleScopeSchema = z.enum(PIECE_MODULE_SCOPES).default("piece");

export const checkScopeSchema = z.enum(CHECK_SCOPES);

export const namedPieceImplementationSchema = z.strictObject({
  symptom: catalogueNameSchema,
  check: catalogueNameSchema,
});

export type NamedPiece = PieceClause & {
  readonly settings: PieceSettings;
  readonly forms: Readonly<Record<string, CheckNames>>;
  readonly conventions: readonly ConventionKey[];
  readonly scope?: CheckScope | undefined;
  readonly findingSpecificsFrom?: SpecificEditions | undefined;
  readonly declarationPath: string;
  readonly implementation: CheckNames;
  readonly exampleOwner: CheckNames;
  readonly examplesPath: string;
};

const checkDeclaration = {
  version: z.literal(2),
  exceptions: z.enum(CLAUSE_EXCEPTIONS).default("allowed"),
  checkSettings: clauseSettingDeclarationsSchema,
};

const implementationSchema = z.strictObject({
  ...checkDeclaration,
  anchor: anchorKindSchema,
  moduleScope: namedPieceModuleScopeSchema,
  conventions: z.array(z.enum(CONVENTION_KEYS)).default([]),
  scope: checkScopeSchema.optional(),
  settings: z.record(z.string(), z.json()),
  forms: z.record(z.string(), namedPieceImplementationSchema).default({}),
  editions: clauseEditionsSchema,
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
  implementation: namedPieceImplementationSchema,
  editions: z.union([z.undefined(), clauseEditionsSchema]),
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

export type NamedPieceFailure =
  | Extract<LoadFailure, { readonly kind: "file-unreadable" | "piece-missing" }>
  | (Extract<LoadFailure, { readonly kind: "file-malformed" }> & {
      readonly detail: ParserText<"json"> | UnconvertedText | SettingDeclarationRefused;
    });

const readPieceDeclaration = (request: {
  readonly fileText: Pick<FileTextPort, "read">;
  readonly path: string;
  readonly address: string;
}): Result<z.output<typeof namedPieceSchema>, NamedPieceFailure> => {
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
  const document = mapTextToJson({ text: text.value });
  if (document.outcome === "failed") {
    return {
      outcome: "failed",
      error: {
        kind: "file-malformed",
        path: request.path,
        detail: document.error,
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
          detail: {
            kind: "unconverted",
            text: `${request.address}: ${z.prettifyError(piece.error)}`,
          },
        },
      };
};

export const namedPiecePathOf = (request: Omit<NamedPieceRequest, "fileText">): string =>
  request.path.join({ segments: [...createNamedPieceFolderSegments(request), "piece.json"] });

type PieceDeclaration = z.output<typeof namedPieceSchema>;

const readDeclaredPiece = (
  request: NamedPieceRequest & { readonly declarationPath: string },
): Result<PieceDeclaration, NamedPieceFailure> => {
  const address = mapCheckToAddressText({
    check: { name: request.check, symptom: { name: request.symptom } },
  });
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

const sharedPieceAt = (
  request: NamedPieceRequest,
): Result<PieceImplementation, NamedPieceFailure> => {
  const declarationPath = namedPiecePathOf(request);
  const shared = readDeclaredPiece({ ...request, declarationPath });
  if (shared.outcome === "failed") {
    return shared.error.kind === "piece-missing"
      ? {
          outcome: "failed",
          error: {
            kind: "file-malformed",
            path: declarationPath,
            detail: { kind: "unconverted", text: "referenced implementation is missing" },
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
          detail: {
            kind: "unconverted",
            text: "an implementation reference must point to a piece declaring its implementation",
          },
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

const createPieceSettingDeclarations = (request: {
  readonly declared: ClauseSettingDeclarations;
  readonly owner: PieceImplementation;
  readonly declarationPath: string;
  readonly symptom: NamedPieceRequest["symptom"];
  readonly check: NamedPieceRequest["check"];
}): Result<CheckSettingDeclarations, NamedPieceFailure> => {
  const declarations = createCheckSettingDeclarations({
    declared: request.declared,
    implementation: request.owner.checkSettings,
  });
  return declarations.outcome === "ok"
    ? declarations
    : {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: request.declarationPath,
          detail: {
            kind: "setting-declaration-refused",
            check: mapCheckToAddressText({
              check: { name: request.check, symptom: { name: request.symptom } },
            }),
            refusal: declarations.error,
          },
        },
      };
};

const createModuleOutsidePieceFailure = (request: {
  readonly declarationPath: string;
}): Result<NamedPiece, NamedPieceFailure> => ({
  outcome: "failed",
  error: {
    kind: "file-malformed",
    path: request.declarationPath,
    detail: {
      kind: "unconverted",
      text: "a team piece must keep its module in its own piece folder",
    },
  },
});

const createModuleFolderSegments = (
  request: NamedPieceRequest & {
    readonly implementation: CheckNames;
    readonly moduleScope: PieceImplementation["moduleScope"];
  },
): readonly string[] => {
  switch (request.moduleScope) {
    case "shared":
      return createSharedPluginFolderSegments(request);
    case "runner":
      return createRunnerFolderSegments(request);
    case "piece":
      return createNamedPieceFolderSegments({ ...request, ...request.implementation });
  }
};

export const readNamedPiece = (
  request: NamedPieceRequest,
): Result<NamedPiece, NamedPieceFailure> => {
  const declarationPath = namedPiecePathOf(request);
  const declared = readDeclaredPiece({ ...request, declarationPath });
  if (declared.outcome === "failed") return declared;
  const piece = declared.value;
  const localCheck = { symptom: request.symptom, check: request.check };
  const implementation = "implementation" in piece ? piece.implementation : localCheck;
  const shared: Result<PieceImplementation, NamedPieceFailure> =
    "implementation" in piece
      ? sharedPieceAt({ ...request, ...implementation })
      : { outcome: "ok", value: piece };
  if (shared.outcome === "failed") return shared;
  const owner = shared.value;
  const declarations = createPieceSettingDeclarations({
    ...request,
    declared: piece.checkSettings,
    owner,
    declarationPath,
  });
  if (declarations.outcome === "failed") return declarations;
  if (owner.moduleScope !== "piece" && request.ruleSetRoot !== request.installRoot) {
    return createModuleOutsidePieceFailure({ declarationPath });
  }
  const exampleOwner =
    "examples" in piece && piece.examples === "with-implementation" ? implementation : localCheck;
  const moduleFolder = createModuleFolderSegments({
    ...request,
    implementation,
    moduleScope: owner.moduleScope,
  });
  return {
    outcome: "ok",
    value: {
      anchor: piece.anchor ?? owner.anchor,
      exceptions: piece.exceptions,
      settings: { ...owner.settings, ...piece.settings },
      declarations: declarations.value,
      editions: piece.editions ?? owner.editions,
      forms: owner.forms,
      conventions: owner.conventions,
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

export const mapNamedPieceToCheckPiece = (request: {
  readonly mechanism: EngineId;
  readonly piece: NamedPiece;
}): CheckPiece => {
  const { mechanism, piece } = request;
  const typeNeed = mapPieceToTypeNeed({ mechanism, settings: piece.settings });
  return {
    anchor: piece.anchor,
    exceptions: piece.exceptions,
    pieceRoot: piece.pieceRoot,
    settings: piece.settings,
    declarations: piece.declarations,
    editions: piece.editions,
    conventions: piece.conventions,
    scope: piece.scope,
    findingSpecificsFrom: piece.findingSpecificsFrom,
    forms: Object.fromEntries(
      Object.entries(piece.forms).map(([form, name]) => [form, mapCheckNamesToAddressText(name)]),
    ),
    ...(typeNeed === "needs-types" ? { typeNeed } : {}),
  };
};
