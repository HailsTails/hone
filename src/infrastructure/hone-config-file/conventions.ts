import { z } from "zod";

import type { Result } from "../../domain/result.ts";
import {
  CONVENTION_KEYS,
  type ConventionKey,
  type ConventionsReading,
  type DeclaredLayer,
  DEFAULT_CONVENTIONS,
  type GeneratedFiles,
} from "../../domain/settings/conventions.ts";
import type { TestFiles } from "../../domain/settings/test-files.ts";
import { objectFormLayersSchema } from "./layers-object-form.ts";
import { layersWireSchema, mapLayersToWire } from "./layers.ts";

const UNDER_A_NAMED_FOLDER = /^(?!\.\.?\/)[^*?[\]{}!/]+\//;

const GLOB_OUTSIDE_STARS = /[[\]{}!]/;

const generatedGlobsSchema = z
  .array(
    z
      .string()
      .refine((glob) => UNDER_A_NAMED_FOLDER.test(glob), {
        error: "a generated entry names files under a named folder",
      })
      .refine((glob) => !GLOB_OUTSIDE_STARS.test(glob), {
        error: "a generated entry uses only *, ** and ? as wildcards",
      })
      .refine((glob) => !glob.endsWith("/"), {
        error: "a generated entry names a folder without a trailing /",
      }),
  )
  .min(1);

const generatedWireSchema = z
  .array(z.strictObject({ files: generatedGlobsSchema, outsideParty: z.string().min(1) }))
  .optional();

const NAME_PART = /^[\w-]+$/;

const namePartSchema = (request: { readonly refusal: string }) =>
  z.string().regex(NAME_PART, { error: request.refusal });

const SUFFIX_REFUSAL = "a test-file suffix is the name part before the extension";

const testFileSuffixSchema = namePartSchema({ refusal: SUFFIX_REFUSAL });

const firstTestFileSuffixSchema = z
  .string({ error: "testFiles names at least one suffix" })
  .regex(NAME_PART, { error: SUFFIX_REFUSAL });

const testFilesWireSchema = z
  .strictObject({
    suffixes: z.tuple([firstTestFileSuffixSchema], testFileSuffixSchema),
    folders: z.array(namePartSchema({ refusal: "a test folder is one folder name, not a path" })),
    integrationSuffixes: z.array(testFileSuffixSchema).optional(),
  })
  .superRefine((testFiles, context) => {
    (testFiles.integrationSuffixes ?? [])
      .filter((suffix) => testFiles.suffixes.includes(suffix))
      .forEach((suffix) => {
        context.addIssue({
          code: "custom",
          path: ["integrationSuffixes"],
          message: `${suffix} is both a test suffix and an integration suffix; a name part holds one role`,
        });
      });
  })
  .transform((testFiles): TestFiles => ({
    suffixes: testFiles.suffixes,
    folders: testFiles.folders,
    integrationSuffixes:
      testFiles.integrationSuffixes ??
      DEFAULT_CONVENTIONS.testFiles.integrationSuffixes.filter(
        (suffix) => !testFiles.suffixes.includes(suffix),
      ),
  }))
  .optional();

const conventionsDocumentSchema = z.strictObject({
  generated: generatedWireSchema,
  layers: layersWireSchema.optional(),
  testFiles: testFilesWireSchema,
});

type ConventionsDocument = z.infer<typeof conventionsDocumentSchema>;

const conventionsReadingOf = (request: {
  readonly document: ConventionsDocument;
}): ConventionsReading => {
  const generated = request.document.generated;
  const layers = request.document.layers;
  const testFiles = request.document.testFiles;
  const presence: Readonly<Record<ConventionKey, "declared" | "absent">> = {
    generated: generated === undefined ? "absent" : "declared",
    layers: layers === undefined ? "absent" : "declared",
    testFiles: testFiles === undefined ? "absent" : "declared",
  };
  const declared = CONVENTION_KEYS.filter((key) => presence[key] === "declared");
  return {
    conventions: {
      generated:
        generated === undefined
          ? DEFAULT_CONVENTIONS.generated
          : generated.map((entry) => ({ files: entry.files, outsideParty: entry.outsideParty })),
      layers: layers ?? DEFAULT_CONVENTIONS.layers,
      testFiles: testFiles ?? DEFAULT_CONVENTIONS.testFiles,
    },
    declared,
  };
};

export type ConventionsWire = {
  readonly generated?: readonly GeneratedFiles[];
  readonly layers?: readonly DeclaredLayer[];
  readonly testFiles?: TestFiles;
};

export const conventionsWireOf = (request: {
  readonly reading: ConventionsReading;
}): ConventionsWire => {
  const { conventions, declared } = request.reading;
  return {
    ...(declared.includes("generated") ? { generated: conventions.generated } : {}),
    ...(declared.includes("layers") ? { layers: mapLayersToWire(conventions.layers) } : {}),
    ...(declared.includes("testFiles") ? { testFiles: conventions.testFiles } : {}),
  };
};

export type ConventionsRefusal =
  | { readonly kind: "malformed"; readonly detail: string }
  | { readonly kind: "layers-object-form" };

const conventionsDocumentEntriesSchema = z.object({ layers: z.unknown() });

const mapDocumentToLayersForm = (document: unknown): "object-form" | "list-form" => {
  const entries = conventionsDocumentEntriesSchema.safeParse(document);
  return entries.success && objectFormLayersSchema.safeParse(entries.data.layers).success
    ? "object-form"
    : "list-form";
};

export const conventionsOf = (request: {
  readonly document: unknown;
}): Result<ConventionsReading, ConventionsRefusal> => {
  if (mapDocumentToLayersForm(request.document) === "object-form")
    return { outcome: "failed", error: { kind: "layers-object-form" } };
  const parsed = conventionsDocumentSchema.safeParse(request.document);
  return parsed.success
    ? { outcome: "ok", value: conventionsReadingOf({ document: parsed.data }) }
    : { outcome: "failed", error: { kind: "malformed", detail: z.prettifyError(parsed.error) } };
};
