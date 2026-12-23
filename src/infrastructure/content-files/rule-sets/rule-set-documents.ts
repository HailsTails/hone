import { z } from "zod";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { CatalogueReadFailure } from "../../../domain/report/load-failure.ts";
import type { Result } from "../../../domain/result.ts";
import { CHECK_SETTING_KINDS } from "../../../domain/rule-set/authored-rule-set-types.ts";
import type { AlongsideFile, SourceCase } from "../../../domain/rule-set/rule-set-types.ts";
import { RESERVED_EDITION_SETTING } from "../../../domain/settings/clause-settings/reserved-edition-setting.ts";
import {
  JSON_KIND_NAMES,
  jsonKindOf,
  sameJsonValue,
} from "../../../domain/settings/json-values/json-kind.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { layersWireSchema, mapLayersToFaults } from "../../hone-config-file/layers.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { mapFailureToText } from "../../printed-report/load-failures/failure-fields-table.ts";
import { SETTINGS_FAULT_FIELDS } from "../../printed-report/load-failures/settings-fault-fields.ts";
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
    if (first !== undefined) {
      return [first, ...rest];
    }
    context.addIssue({ code: "custom", message: "names no file; leave alongside out instead" });
    return z.NEVER;
  });
const caseLayersSchema = layersWireSchema.superRefine((layers, context) => {
  mapLayersToFaults(layers).forEach((failure) => {
    context.addIssue({
      code: "custom",
      message: mapFailureToText({
        table: SETTINGS_FAULT_FIELDS,
        wording: { failure, whole: "layers" },
      }),
      params: failure,
    });
  });
});

export const sourceCaseSchema = z.object({
  name: z.string(),
  fileName: repoPathSchema,
  source: z.string(),
  expectedLines: z.array(z.number()),
  edition: editionSchema.optional(),
  layers: caseLayersSchema.optional(),
  generated: z.strictObject({ outsideParty: z.string().min(1) }).optional(),
  alongside: alongsideFilesSchema.optional(),
});

const flagCaseSchema = sourceCaseSchema.refine(
  (sourceCase) => mapEntriesToCount(sourceCase.expectedLines) === "some",
  { error: "a flag case names no expected line" },
);

const allowCaseSchema = sourceCaseSchema.refine(
  (sourceCase) => mapEntriesToCount(sourceCase.expectedLines) === "empty",
  { error: "an allow case names expected lines" },
);

export const anchorKindSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("keyword"), keyword: z.string() }),
  z.object({ kind: z.literal("file") }),
]);

export const clauseCasesSchema = z.object({
  flag: z.array(flagCaseSchema).refine((entries) => mapEntriesToCount(entries) === "some", {
    error: "a mechanical clause has no flag case",
  }),
  allow: z.array(allowCaseSchema).refine((entries) => mapEntriesToCount(entries) === "some", {
    error: "a mechanical clause has no allow case",
  }),
});

export const isSourceCaseSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof sourceCaseSchema>>,
  SourceCase
> = true;

const clauseSettingDeclarationSchema = z
  .strictObject({
    kind: z.enum(CHECK_SETTING_KINDS).optional(),
    default: z.json(),
    choices: z.array(z.json()).min(1).optional(),
  })
  .superRefine((declaration, context) => {
    if (declaration.choices === undefined) return;
    const defaultKind = jsonKindOf({ value: declaration.default });
    if (declaration.choices.some((choice) => jsonKindOf({ value: choice }) !== defaultKind)) {
      context.addIssue({
        code: "custom",
        path: ["choices"],
        message: `every choice must be ${JSON_KIND_NAMES[defaultKind]}, as the default is`,
      });
    }
    if (
      !declaration.choices.some(
        (choice) => sameJsonValue({ left: choice, right: declaration.default }) === "same",
      )
    ) {
      context.addIssue({
        code: "custom",
        path: ["default"],
        message: "the default must be one of the choices",
      });
    }
  });

export const clauseSettingDeclarationsSchema = z
  .record(z.string().min(1), clauseSettingDeclarationSchema)
  .default({})
  .refine((declarations) => !Object.hasOwn(declarations, RESERVED_EDITION_SETTING), {
    error: `${RESERVED_EDITION_SETTING} is reserved for the clause's editions; declare them under editions`,
  });
