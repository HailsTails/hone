import { z } from "zod";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { FieldPath, FieldRefused } from "../../../domain/report/field-refused.ts";
import type { CatalogueReadFailure } from "../../../domain/report/load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import { CHECK_SETTING_KINDS } from "../../../domain/rule-set/authored-rule-set-types.ts";
import type { AlongsideFile, SourceCase } from "../../../domain/rule-set/rule-set-types.ts";
import type { SourceCaseFault } from "../../../domain/rule-set/source-case-fault.ts";
import { RESERVED_EDITION_SETTING } from "../../../domain/settings/clause-settings/edition-pin.ts";
import { jsonKindOf, sameJsonValue } from "../../../domain/settings/json-values/json-kind.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { layersWireSchema, mapLayersToFaults } from "../../hone-config-file/layers.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { readDocumentFields } from "../document-fields.ts";
import { editionSchema } from "../edition.ts";
import { mapTextToJson } from "../parsed-json.ts";

export const SUPPORTED_VERSION = 1;

export type VersionOneJsonText = {
  readonly text: string;
  readonly document: unknown;
};

export const readVersionOneJsonText = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: string;
}): Result<VersionOneJsonText, CatalogueReadFailure> => {
  const text = request.fileText.read({ path: request.path });
  if (text.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path: request.path, detail: text.error.detail },
    };
  }
  const parsed = mapTextToJson({ text: text.value });
  if (parsed.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-malformed", path: request.path, detail: parsed.error },
    };
  }
  const document = parsed.value;
  if (
    typeof document === "object" &&
    document !== null &&
    "version" in document &&
    document.version !== SUPPORTED_VERSION
  ) {
    return {
      outcome: "failed",
      error: { kind: "unsupported-version", path: request.path, found: document.version },
    };
  }
  return { outcome: "ok", value: { text: text.value, document } };
};

export const readVersionOneJson = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: string;
}): Result<unknown, CatalogueReadFailure> => {
  const read = readVersionOneJsonText(request);
  return read.outcome === "failed" ? read : { outcome: "ok", value: read.value.document };
};

export const mapEntriesToCount = (entries: readonly unknown[]): "empty" | "some" =>
  entries.length > 0 ? "some" : "empty";

const alongsideFileSchema = z.object({ fileName: repoPathSchema, source: z.string() });

type AlongsideFiles = readonly [AlongsideFile, ...AlongsideFile[]];

const alongsideFilesSchema = z
  .array(alongsideFileSchema)
  .transform((files, context): AlongsideFiles => {
    const [first, ...rest] = files;
    if (first !== undefined) return [first, ...rest];
    context.addIssue({ code: "too_small", origin: "array", minimum: 1, input: files });
    return z.NEVER;
  });

export const sourceCaseSchema = z.object({
  name: z.string(),
  fileName: repoPathSchema,
  source: z.string(),
  expectedLines: z.array(z.number()),
  edition: editionSchema.optional(),
  layers: layersWireSchema.optional(),
  generated: z.strictObject({ outsideParty: z.string().min(1) }).optional(),
  alongside: alongsideFilesSchema.optional(),
});

export const flagCaseSchema = sourceCaseSchema.extend({
  expectedLines: z.array(z.number()).min(1),
});

export const allowCaseSchema = sourceCaseSchema.extend({
  expectedLines: z.array(z.number()).max(0),
});

export const anchorKindSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("keyword"), keyword: z.string() }),
  z.object({ kind: z.literal("file") }),
]);

const clauseCasesSchema = z.object({
  flag: z.array(flagCaseSchema).min(1),
  allow: z.array(allowCaseSchema).min(1),
});

const layeredCasesSchema = z
  .array(z.object({ name: z.string(), layers: layersWireSchema }).nullable().catch(null))
  .catch([]);

const layeredCaseListsSchema = z
  .object({ flag: layeredCasesSchema, allow: layeredCasesSchema })
  .catch({ flag: [], allow: [] });

export const mapDocumentToLayersFaults = (request: {
  readonly document: unknown;
}): readonly SourceCaseFault[] => {
  const { flag, allow } = layeredCaseListsSchema.parse(request.document);
  return [...flag, ...allow]
    .filter((layered) => layered !== null)
    .flatMap(({ name, layers }) =>
      mapLayersToFaults(layers).map((fault): SourceCaseFault => ({
        kind: "case-layers-refused",
        sourceCase: name,
        fault,
      })),
    );
};

export const readClauseCases = (request: {
  readonly document: unknown;
}): Result<z.output<typeof clauseCasesSchema>, readonly SourceCaseFault[]> => {
  const layersFaults = mapDocumentToLayersFaults(request);
  const cases = readDocumentFields({ schema: clauseCasesSchema, document: request.document });
  if (cases.outcome === "failed") {
    return { outcome: "failed", error: [...cases.error, ...layersFaults] };
  }
  return layersFaults.length > 0 ? { outcome: "failed", error: layersFaults } : cases;
};

export const isSourceCaseSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof sourceCaseSchema>>,
  SourceCase
> = true;

const clauseSettingDeclarationSchema = z.strictObject({
  kind: z.enum(CHECK_SETTING_KINDS).optional(),
  default: z.json(),
  choices: z.array(z.json()).min(1).optional(),
});

export const clauseSettingDeclarationsSchema = z
  .record(z.string().min(1), clauseSettingDeclarationSchema)
  .default({});

type ClauseSettingDeclarationWire = z.output<typeof clauseSettingDeclarationSchema>;

const mapDeclarationToRefusedFields = (request: {
  readonly path: FieldPath;
  readonly declaration: ClauseSettingDeclarationWire;
}): readonly FieldRefused[] => {
  const { choices, default: declared } = request.declaration;
  if (choices === undefined) {
    return [];
  }
  const expected = jsonKindOf({ value: declared });
  const unlike = choices.flatMap((choice, index): readonly FieldRefused[] =>
    jsonKindOf({ value: choice }) === expected
      ? []
      : [
          {
            kind: "field-refused",
            path: [...request.path, "choices", index],
            refusal: { kind: "kind-unlike-default", expected },
          },
        ],
  );
  return choices.some((choice) => sameJsonValue({ left: choice, right: declared }) === "same")
    ? unlike
    : [
        ...unlike,
        {
          kind: "field-refused",
          path: [...request.path, "default"],
          refusal: { kind: "default-not-a-choice" },
        },
      ];
};

export const mapSettingDeclarationsToRefusedFields = (request: {
  readonly path: FieldPath;
  readonly declarations: z.output<typeof clauseSettingDeclarationsSchema>;
}): readonly FieldRefused[] => {
  const reserved: readonly FieldRefused[] = Object.hasOwn(
    request.declarations,
    RESERVED_EDITION_SETTING,
  )
    ? [
        {
          kind: "field-refused",
          path: [...request.path, RESERVED_EDITION_SETTING],
          refusal: { kind: "setting-reserved-for-editions" },
        },
      ]
    : [];
  return [
    ...reserved,
    ...Object.entries(request.declarations).flatMap(([name, declaration]) =>
      mapDeclarationToRefusedFields({ path: [...request.path, name], declaration }),
    ),
  ];
};
