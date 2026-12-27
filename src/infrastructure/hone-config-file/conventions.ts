import { z } from "zod";

import type { TextForm } from "../../domain/json-values/field-refused.ts";
import type { Result } from "../../domain/result.ts";
import type { FolderCasing } from "../../domain/settings/casing.ts";
import {
  CONVENTION_KEYS,
  type ConventionKey,
  type ConventionsReading,
  type DeclaredLayer,
  type EarlierFormKey,
  DEFAULT_CONVENTIONS,
  type GeneratedFiles,
  type Layer,
} from "../../domain/settings/conventions.ts";
import type { FolderFixtures } from "../../domain/settings/folder-fixtures.ts";
import type { ConventionsFault } from "../../domain/settings/settings-fault.ts";
import type { VendoredFolder } from "../../domain/settings/vendored.ts";
import { readDocumentFields } from "../content-files/document-fields.ts";
import { casingWireSchema, mapCasingToFaults } from "./casing.ts";
import { findEarlierForms } from "./earlier-forms.ts";
import { findFixturesSchema, mapFixturesToFaults } from "./fixtures.ts";
import { mapFolderRolesToFaults } from "./folder-roles.ts";
import { readLayersObjectForm } from "./layers-object-form.ts";
import { layersWireSchema, mapLayersToFaults, mapLayersToWire } from "./layers.ts";
import {
  findTestFilesSchema,
  mapEntriesToTestFiles,
  mapTestFilesToFaults,
  mapTestFilesToWire,
  type TestFilesEntry,
  type TestFilesWire,
} from "./test-files.ts";
import { mapVendoredToFaults, vendoredWireSchema } from "./vendored.ts";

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

type FolderNamedSettings = { readonly testFiles: unknown; readonly fixtures: unknown };

const createConventionsDocumentSchema = (request: FolderNamedSettings) =>
  z.strictObject({
    generated: generatedWireSchema,
    layers: layersWireSchema.optional(),
    testFiles: findTestFilesSchema(request).optional(),
    fixtures: findFixturesSchema(request).optional(),
    casing: casingWireSchema.optional(),
    vendored: vendoredWireSchema.optional(),
  });

const createWellFormedConventionsSchema = (request: FolderNamedSettings) =>
  z.object({
    layers: layersWireSchema.catch([]),
    testFiles: findTestFilesSchema(request).catch([]),
    fixtures: findFixturesSchema(request).catch([]),
    casing: casingWireSchema.catch([]),
    vendored: vendoredWireSchema.catch([]),
  });

type ConventionsDocument = {
  readonly generated?: readonly GeneratedFiles[] | undefined;
  readonly layers?: readonly Layer[] | undefined;
  readonly testFiles?: readonly TestFilesEntry[] | undefined;
  readonly fixtures?: readonly FolderFixtures[] | undefined;
  readonly casing?: readonly FolderCasing[] | undefined;
  readonly vendored?: readonly VendoredFolder[] | undefined;
};

const mapConventionsDocumentToReading = (request: {
  readonly document: ConventionsDocument;
  readonly earlierForms: readonly EarlierFormKey[];
}): ConventionsReading => {
  const generated = request.document.generated;
  const layers = request.document.layers;
  const testFiles = request.document.testFiles;
  const fixtures = request.document.fixtures;
  const casing = request.document.casing;
  const vendored = request.document.vendored;
  const presence: Readonly<Record<ConventionKey, "declared" | "absent">> = {
    generated: generated === undefined ? "absent" : "declared",
    layers: layers === undefined ? "absent" : "declared",
    testFiles: testFiles === undefined ? "absent" : "declared",
    fixtures: fixtures === undefined ? "absent" : "declared",
    casing: casing === undefined ? "absent" : "declared",
    vendored: vendored === undefined ? "absent" : "declared",
  };
  const declared = CONVENTION_KEYS.filter((key) => presence[key] === "declared");
  return {
    conventions: {
      generated:
        generated === undefined
          ? DEFAULT_CONVENTIONS.generated
          : generated.map((entry) => ({ files: entry.files, outsideParty: entry.outsideParty })),
      layers: layers ?? DEFAULT_CONVENTIONS.layers,
      testFiles:
        testFiles === undefined ? DEFAULT_CONVENTIONS.testFiles : mapEntriesToTestFiles(testFiles),
      fixtures: fixtures ?? DEFAULT_CONVENTIONS.fixtures,
      casing: casing ?? DEFAULT_CONVENTIONS.casing,
      vendored: vendored ?? DEFAULT_CONVENTIONS.vendored,
    },
    declared,
    ...(request.earlierForms.length === 0 ? {} : { earlierForms: request.earlierForms }),
  };
};

export type ConventionsWire = {
  readonly generated?: readonly GeneratedFiles[];
  readonly layers?: readonly DeclaredLayer[];
  readonly testFiles?: readonly TestFilesWire[];
  readonly fixtures?: readonly FolderFixtures[];
  readonly casing?: readonly FolderCasing[];
  readonly vendored?: readonly VendoredFolder[];
};

export const mapConventionsReadingToWire = (request: {
  readonly reading: ConventionsReading;
}): ConventionsWire => {
  const { conventions, declared } = request.reading;
  return {
    ...(declared.includes("generated") ? { generated: conventions.generated } : {}),
    ...(declared.includes("layers") ? { layers: mapLayersToWire(conventions.layers) } : {}),
    ...(declared.includes("testFiles")
      ? { testFiles: mapTestFilesToWire(conventions.testFiles) }
      : {}),
    ...(declared.includes("fixtures") ? { fixtures: conventions.fixtures } : {}),
    ...(declared.includes("casing") ? { casing: conventions.casing } : {}),
    ...(declared.includes("vendored") ? { vendored: conventions.vendored } : {}),
  };
};

export type ConventionsRefusal =
  | { readonly kind: "malformed"; readonly faults: readonly ConventionsFault[] }
  | { readonly kind: "layers-object-form" };

type ConventionsRequest = { readonly document: Readonly<Record<string, unknown>> };

const mapDocumentToFolderNamedSettings = (request: ConventionsRequest): FolderNamedSettings => ({
  testFiles: request.document["testFiles"],
  fixtures: request.document["fixtures"],
});

const mapDocumentToRoleFaults = (request: {
  readonly document: ConventionsRequest["document"];
}): readonly ConventionsFault[] => {
  const { layers, testFiles, fixtures, casing, vendored } = createWellFormedConventionsSchema(
    mapDocumentToFolderNamedSettings(request),
  ).parse(request.document);
  return [
    ...mapLayersToFaults(layers),
    ...mapTestFilesToFaults({ testFiles }),
    ...mapFixturesToFaults(fixtures),
    ...mapFolderRolesToFaults({
      testFolders: testFiles.map(({ folders, names }) => ({ folders, names: names.folders })),
      fixtures,
    }),
    ...mapCasingToFaults(casing),
    ...mapVendoredToFaults(vendored),
  ];
};

export const mapDocumentToConventions = (
  request: ConventionsRequest,
): Result<ConventionsReading, ConventionsRefusal> => {
  const objectForm = readLayersObjectForm({ document: request.document });
  if (objectForm.kind === "object-form")
    return { outcome: "failed", error: { kind: "layers-object-form" } };
  if (objectForm.kind === "malformed")
    return { outcome: "failed", error: { kind: "malformed", faults: objectForm.fields } };
  const read = readDocumentFields({
    schema: createConventionsDocumentSchema(mapDocumentToFolderNamedSettings(request)),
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
    ? {
        outcome: "ok",
        value: mapConventionsDocumentToReading({
          document: read.value,
          earlierForms: findEarlierForms(request),
        }),
      }
    : { outcome: "failed", error: { kind: "malformed", faults: roleFaults } };
};
