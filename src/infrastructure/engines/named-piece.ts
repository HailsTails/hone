import { z } from "zod";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import type { CheckPiece, DeclaredPiece } from "../../application/ports/settings-sources.ts";
import type { ContentFileFailure } from "../../domain/content-files/content-file-failure.ts";
import type { FieldRefused } from "../../domain/json-values/field-refused.ts";
import { isCatalogueName, type CatalogueName } from "../../domain/language-layer/catalogue-name.ts";
import {
  mapCheckNamesToAddressText,
  type CheckNames,
  mapCheckToAddressText,
} from "../../domain/language-layer/check-address-text.ts";
import { SPECIFICS, type SpecificEditions } from "../../domain/language-layer/specifics.ts";
import type { ParserText } from "../../domain/report/parser-text.ts";
import type { Result } from "../../domain/result.ts";
import type {
  AuthoredPieceDeclaration,
  CheckScope,
  CheckSettingDeclarations,
} from "../../domain/rule-set/authored-rule-set-types.ts";
import {
  CHECK_SCOPES,
  CHECK_EXCEPTIONS,
  PIECE_MODULE_SCOPES,
  type PieceSettings,
} from "../../domain/rule-set/authored-rule-set-types.ts";
import type { EngineId } from "../../domain/rule-set/identifier-types.ts";
import type { PieceDeclarationFault } from "../../domain/rule-set/piece-declaration-fault.ts";
import type { EngineFailure } from "../../domain/runner/engine-failure.ts";
import type { SettingDeclarationRefused } from "../../domain/settings/check-settings/check-setting-refusal.ts";
import {
  createTypedSettingDeclarations,
  type TypedSettingDeclarations,
} from "../../domain/settings/check-settings/typed-setting-declarations.ts";
import { CONVENTION_KEYS, type ConventionReading } from "../../domain/settings/conventions.ts";
import { readDocumentFields } from "../content-files/document-fields.ts";
import {
  declaredEditionsSchema,
  editionSchema,
  mapEditionsToRefusedFields,
} from "../content-files/edition.ts";
import { mapTextToJson } from "../content-files/parsed-json.ts";
import { createNamedPieceFolderSegments } from "../content-files/rule-sets/piece-folder.ts";
import {
  anchorKindSchema,
  checkSettingDeclarationsSchema,
  mapSettingDeclarationsToRefusedFields,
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

export type NamedPiece = DeclaredPiece & {
  readonly settings: PieceSettings;
  readonly forms: Readonly<Record<string, CheckNames>>;
  readonly conventions: readonly ConventionReading[];
  readonly scope?: CheckScope | undefined;
  readonly findingSpecificsFrom?: SpecificEditions | undefined;
  readonly declarationPath: string;
  readonly implementation: CheckNames;
  readonly exampleOwner: CheckNames;
  readonly examplesPath: string;
};

const checkDeclaration = {
  version: z.literal(2),
  exceptions: z.enum(CHECK_EXCEPTIONS).default("allowed"),
  checkSettings: checkSettingDeclarationsSchema,
};

const implementationSchema = z.strictObject({
  ...checkDeclaration,
  anchor: anchorKindSchema,
  moduleScope: namedPieceModuleScopeSchema,
  conventions: z
    .array(
      z.union([
        z.enum(CONVENTION_KEYS),
        z.strictObject({ key: z.enum(CONVENTION_KEYS), from: editionSchema }),
      ]),
    )
    .default([]),
  scope: checkScopeSchema.optional(),
  settings: z.record(z.string(), z.json()),
  forms: z.record(z.string(), namedPieceImplementationSchema).default({}),
  editions: declaredEditionsSchema,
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
  settings: z.record(z.string(), z.json()).default({}),
  implementation: namedPieceImplementationSchema,
  editions: z.union([z.undefined(), declaredEditionsSchema]),
  examples: z.literal("with-implementation").optional(),
});

export const isAuthoredPieceDeclarationSchemaEqual: Equal<
  DeepReadonly<z.input<typeof implementationSchema> | z.input<typeof pointerSchema>>,
  AuthoredPieceDeclaration
> = true;

type NamedPieceRequest = {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: Pick<PathPort, "join">;
  readonly installRoot: string;
  readonly ruleSetRoot: string;
  readonly engine: EngineId;
  readonly symptom: CatalogueName;
  readonly check: CatalogueName;
};

export type NamedPieceFailure =
  | Extract<ContentFileFailure, { readonly kind: "file-unreadable" }>
  | Extract<EngineFailure, { readonly kind: "check-missing" }>
  | (Extract<ContentFileFailure, { readonly kind: "file-malformed" }> & {
      readonly detail: ParserText<"json"> | SettingDeclarationRefused | PieceDeclarationFault;
    });

type PieceImplementation = z.output<typeof implementationSchema>;

type PieceDeclaration = PieceImplementation | z.output<typeof pointerSchema>;

const mapHeldSettingsToRefusedFields = (request: {
  readonly declaration: PieceDeclaration;
}): readonly FieldRefused[] =>
  "implementation" in request.declaration
    ? Object.keys(request.declaration.settings)
        .filter((key) => SHARED_SETTING_FIELDS.has(key))
        .map((key): FieldRefused => ({
          kind: "field-refused",
          path: ["settings", key],
          refusal: { kind: "setting-held-by-implementation" },
        }))
    : [];

const mapDeclarationToRefusedFields = (request: {
  readonly declaration: PieceDeclaration;
}): readonly FieldRefused[] => {
  const { editions, checkSettings } = request.declaration;
  return [
    ...mapSettingDeclarationsToRefusedFields({
      path: ["checkSettings"],
      declarations: checkSettings,
    }),
    ...(editions === undefined ? [] : mapEditionsToRefusedFields({ editions, path: ["editions"] })),
    ...mapHeldSettingsToRefusedFields(request),
  ];
};

const readDeclarationFields = (request: {
  readonly document: unknown;
}): Result<PieceDeclaration, readonly FieldRefused[]> => {
  const { document } = request;
  const read: Result<PieceDeclaration, readonly FieldRefused[]> =
    typeof document === "object" && document !== null && "implementation" in document
      ? readDocumentFields({ schema: pointerSchema, document })
      : readDocumentFields({ schema: implementationSchema, document });
  if (read.outcome === "failed") {
    return read;
  }
  const refused = mapDeclarationToRefusedFields({ declaration: read.value });
  return refused.length > 0 ? { outcome: "failed", error: refused } : read;
};

const readPieceDeclaration = (request: {
  readonly fileText: Pick<FileTextPort, "read">;
  readonly path: string;
  readonly address: string;
}): Result<PieceDeclaration, NamedPieceFailure> => {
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
  const piece = readDeclarationFields({ document: document.value });
  return piece.outcome === "ok"
    ? piece
    : {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: request.path,
          detail: {
            kind: "piece-declaration-refused",
            check: request.address,
            fields: piece.error,
          },
        },
      };
};

export const namedPiecePathOf = (request: Omit<NamedPieceRequest, "fileText">): string =>
  request.path.join({ segments: [...createNamedPieceFolderSegments(request), "piece.json"] });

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
      error: { kind: "check-missing", address, engine: request.engine },
    };
  }
  return readPieceDeclaration({ fileText: request.fileText, path, address });
};

const readSharedPiece = (
  request: NamedPieceRequest,
): Result<PieceImplementation, NamedPieceFailure> => {
  const declarationPath = namedPiecePathOf(request);
  const shared = readDeclaredPiece({ ...request, declarationPath });
  if (shared.outcome === "failed") {
    return shared.error.kind === "check-missing"
      ? {
          outcome: "failed",
          error: {
            kind: "file-malformed",
            path: declarationPath,
            detail: { kind: "implementation-missing" },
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
          detail: { kind: "implementation-held-elsewhere" },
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
  readonly declared: CheckSettingDeclarations;
  readonly owner: PieceImplementation;
  readonly declarationPath: string;
  readonly symptom: NamedPieceRequest["symptom"];
  readonly check: NamedPieceRequest["check"];
}): Result<TypedSettingDeclarations, NamedPieceFailure> => {
  const declarations = createTypedSettingDeclarations({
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
    detail: { kind: "team-module-shared" },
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
      ? readSharedPiece({ ...request, ...implementation })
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
  readonly engine: EngineId;
  readonly piece: NamedPiece;
}): CheckPiece => {
  const { engine, piece } = request;
  const typeNeed = mapPieceToTypeNeed({ engine, settings: piece.settings });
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
