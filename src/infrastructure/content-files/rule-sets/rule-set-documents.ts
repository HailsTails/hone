import { z } from "zod";

import type { FieldPath, FieldRefused } from "../../../domain/json-values/field-refused.ts";
import { jsonKindOf, sameJsonValue } from "../../../domain/json-values/json-kind.ts";
import { CHECK_SETTING_KINDS } from "../../../domain/rule-set/authored-rule-set-types.ts";
import type { AlongsideFile, SourceCase } from "../../../domain/rule-set/rule-set-types.ts";
import type { SourceCaseFault } from "../../../domain/rule-set/source-case-fault.ts";
import { RESERVED_EDITION_SETTING } from "../../../domain/settings/check-settings/edition-pin.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { layersWireSchema, mapLayersToFaults } from "../../hone-config-file/layers.ts";
import { vendoredSinceBaseWireSchema } from "../../hone-config-file/vendored.ts";
import { repoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { editionSchema } from "../edition.ts";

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
  vendored: vendoredSinceBaseWireSchema.optional(),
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

export const isSourceCaseSchemaEqual: Equal<
  DeepReadonlyKeepingTuples<z.output<typeof sourceCaseSchema>>,
  SourceCase
> = true;

const checkSettingDeclarationSchema = z.strictObject({
  kind: z.enum(CHECK_SETTING_KINDS).exactOptional(),
  default: z.json(),
  choices: z.array(z.json()).min(1).exactOptional(),
});

export const checkSettingDeclarationsSchema = z
  .record(z.string().min(1), checkSettingDeclarationSchema)
  .default({});

type CheckSettingDeclarationWire = z.output<typeof checkSettingDeclarationSchema>;

const mapDeclarationToRefusedFields = (request: {
  readonly path: FieldPath;
  readonly declaration: CheckSettingDeclarationWire;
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
  readonly declarations: z.output<typeof checkSettingDeclarationsSchema>;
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
