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
import { readLayersObjectForm } from "./layers-object-form.ts";
import { layersWireSchema, mapLayersToWire } from "./layers.ts";
import { NAME_PART } from "./name-part.ts";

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

const fixturesWireSchema = z
  .array(namePartSchema({ refusal: "a fixture folder is one folder name, not a path" }))
  .optional();

const conventionsDocumentSchema = z
  .strictObject({
    generated: generatedWireSchema,
    layers: layersWireSchema.optional(),
    testFiles: testFilesWireSchema,
    fixtures: fixturesWireSchema,
  })
  .superRefine((document, context) => {
    (document.fixtures ?? [])
      .filter((folder) => (document.testFiles?.folders ?? []).includes(folder))
      .forEach((folder) => {
        context.addIssue({
          code: "custom",
          path: ["fixtures"],
          message: `${folder} is both a test folder and a fixture folder; a folder holds one role`,
        });
      });
  });

type ConventionsDocument = z.infer<typeof conventionsDocumentSchema>;

const mapConventionsDocumentToReading = (request: {
  readonly document: ConventionsDocument;
}): ConventionsReading => {
  const generated = request.document.generated;
  const layers = request.document.layers;
  const testFiles = request.document.testFiles;
  const fixtures = request.document.fixtures;
  const presence: Readonly<Record<ConventionKey, "declared" | "absent">> = {
    generated: generated === undefined ? "absent" : "declared",
    layers: layers === undefined ? "absent" : "declared",
    testFiles: testFiles === undefined ? "absent" : "declared",
    fixtures: fixtures === undefined ? "absent" : "declared",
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
      fixtures: fixtures ?? DEFAULT_CONVENTIONS.fixtures,
    },
    declared,
  };
};

export type ConventionsWire = {
  readonly generated?: readonly GeneratedFiles[];
  readonly layers?: readonly DeclaredLayer[];
  readonly testFiles?: TestFiles;
  readonly fixtures?: readonly string[];
};

export const mapConventionsReadingToWire = (request: {
  readonly reading: ConventionsReading;
}): ConventionsWire => {
  const { conventions, declared } = request.reading;
  return {
    ...(declared.includes("generated") ? { generated: conventions.generated } : {}),
    ...(declared.includes("layers") ? { layers: mapLayersToWire(conventions.layers) } : {}),
    ...(declared.includes("testFiles") ? { testFiles: conventions.testFiles } : {}),
    ...(declared.includes("fixtures") ? { fixtures: conventions.fixtures } : {}),
  };
};

export type ConventionsRefusal =
  | { readonly kind: "malformed"; readonly detail: string }
  | { readonly kind: "layers-object-form" };

export const mapDocumentToConventions = (request: {
  readonly document: unknown;
}): Result<ConventionsReading, ConventionsRefusal> => {
  const objectForm = readLayersObjectForm({ document: request.document });
  if (objectForm.kind === "object-form")
    return { outcome: "failed", error: { kind: "layers-object-form" } };
  if (objectForm.kind === "malformed")
    return { outcome: "failed", error: { kind: "malformed", detail: objectForm.detail } };
  const parsed = conventionsDocumentSchema.safeParse(request.document);
  return parsed.success
    ? { outcome: "ok", value: mapConventionsDocumentToReading({ document: parsed.data }) }
    : { outcome: "failed", error: { kind: "malformed", detail: z.prettifyError(parsed.error) } };
};
