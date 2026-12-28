import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";
import type { Result } from "../../domain/result.ts";
import type { FolderCasing } from "../../domain/settings/casing.ts";
import {
  CONVENTION_KEYS,
  type ConventionKey,
  type ConventionsReading,
  type DeclaredLayer,
  DEFAULT_CONVENTIONS,
  type GeneratedFiles,
} from "../../domain/settings/conventions.ts";
import type { ConventionsFault } from "../../domain/settings/settings-fault.ts";
import type { TestFiles } from "../../domain/settings/test-files.ts";
import { readDocumentFields } from "../content-files/document-fields.ts";
import { casingWireSchema, mapCasingToFaults } from "./casing.ts";
import { readLayersObjectForm } from "./layers-object-form.ts";
import { layersWireSchema, mapLayersToFaults, mapLayersToWire } from "./layers.ts";
import { NAME_PART } from "./name-part.ts";

const UNDER_A_NAMED_FOLDER = /^(?!\.\.?\/)[^*?[\]{}!/]+\//;

const GLOB_OUTSIDE_STARS = /[[\]{}!]/;

const generatedGlobSchema = z.string().check(
  z.stringFormat<TextForm>("generated-folder", UNDER_A_NAMED_FOLDER),
  z.stringFormat<TextForm>("generated-wildcards", (glob) => !GLOB_OUTSIDE_STARS.test(glob)),
  z.stringFormat<TextForm>("generated-ending", (glob) => !glob.endsWith("/")),
);

const generatedWireSchema = z
  .array(
    z.strictObject({ files: z.array(generatedGlobSchema).min(1), outsideParty: z.string().min(1) }),
  )
  .optional();

const testFileSuffixSchema = z.stringFormat<TextForm>("test-file-suffix", NAME_PART);

const folderNameSchema = z.stringFormat<TextForm>("folder-name", NAME_PART);

const testFilesWireSchema = z
  .strictObject({
    suffixes: z.tuple([testFileSuffixSchema], testFileSuffixSchema),
    folders: z.array(folderNameSchema),
    integrationSuffixes: z.array(testFileSuffixSchema).optional(),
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

const fixturesWireSchema = z.array(folderNameSchema).optional();

const conventionsDocumentSchema = z.strictObject({
  generated: generatedWireSchema,
  layers: layersWireSchema.optional(),
  testFiles: testFilesWireSchema,
  fixtures: fixturesWireSchema,
  casing: casingWireSchema.optional(),
});

const wellFormedConventionsSchema = z.object({
  layers: layersWireSchema.catch([]),
  testFiles: testFilesWireSchema.catch(undefined),
  fixtures: fixturesWireSchema.catch(undefined),
  casing: casingWireSchema.catch([]),
});

type ConventionsDocument = z.infer<typeof conventionsDocumentSchema>;

const mapConventionsDocumentToReading = (request: {
  readonly document: ConventionsDocument;
}): ConventionsReading => {
  const generated = request.document.generated;
  const layers = request.document.layers;
  const testFiles = request.document.testFiles;
  const fixtures = request.document.fixtures;
  const casing = request.document.casing;
  const presence: Readonly<Record<ConventionKey, "declared" | "absent">> = {
    generated: generated === undefined ? "absent" : "declared",
    layers: layers === undefined ? "absent" : "declared",
    testFiles: testFiles === undefined ? "absent" : "declared",
    fixtures: fixtures === undefined ? "absent" : "declared",
    casing: casing === undefined ? "absent" : "declared",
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
      casing: casing ?? DEFAULT_CONVENTIONS.casing,
    },
    declared,
  };
};

export type ConventionsWire = {
  readonly generated?: readonly GeneratedFiles[];
  readonly layers?: readonly DeclaredLayer[];
  readonly testFiles?: TestFiles;
  readonly fixtures?: readonly string[];
  readonly casing?: readonly FolderCasing[];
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
    ...(declared.includes("casing") ? { casing: conventions.casing } : {}),
  };
};

export type ConventionsRefusal =
  | { readonly kind: "malformed"; readonly faults: readonly ConventionsFault[] }
  | { readonly kind: "layers-object-form" };

const mapTestFilesToFaults = (request: {
  readonly testFiles: TestFiles;
  readonly fixtures: readonly string[];
}): readonly ConventionsFault[] => {
  const { suffixes, folders, integrationSuffixes } = request.testFiles;
  return [
    ...integrationSuffixes
      .filter((suffix) => suffixes.includes(suffix))
      .map((suffix): ConventionsFault => ({ kind: "suffix-in-two-roles", suffix })),
    ...request.fixtures
      .filter((folder) => folders.includes(folder))
      .map((folder): ConventionsFault => ({ kind: "folder-in-two-roles", folder })),
  ];
};

const mapDocumentToRoleFaults = (request: {
  readonly document: unknown;
}): readonly ConventionsFault[] => {
  const { layers, testFiles, fixtures, casing } = wellFormedConventionsSchema.parse(
    request.document,
  );
  return [
    ...mapLayersToFaults(layers),
    ...(testFiles === undefined
      ? []
      : mapTestFilesToFaults({ testFiles, fixtures: fixtures ?? [] })),
    ...mapCasingToFaults(casing),
  ];
};

export const mapDocumentToConventions = (request: {
  readonly document: Readonly<Record<string, unknown>>;
}): Result<ConventionsReading, ConventionsRefusal> => {
  const objectForm = readLayersObjectForm({ document: request.document });
  if (objectForm.kind === "object-form")
    return { outcome: "failed", error: { kind: "layers-object-form" } };
  if (objectForm.kind === "malformed")
    return { outcome: "failed", error: { kind: "malformed", faults: objectForm.fields } };
  const read = readDocumentFields({
    schema: conventionsDocumentSchema,
    document: request.document,
  });
  const roleFaults = mapDocumentToRoleFaults(request);
  if (read.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "malformed", faults: [...read.error, ...roleFaults] },
    };
  }
  return roleFaults.length === 0
    ? { outcome: "ok", value: mapConventionsDocumentToReading({ document: read.value }) }
    : { outcome: "failed", error: { kind: "malformed", faults: roleFaults } };
};
