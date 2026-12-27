import { z } from "zod";

import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type {
  TeamDefinition,
  TeamDefinitionAddress,
} from "../../../application/ports/upgrade/version-one-team-layout.ts";
import { findCaseNameFaults } from "../../../domain/language-layer/case-name.ts";
import { listRepeats } from "../../../domain/language-layer/catalogue-fault.ts";
import {
  mapCheckNamesToAddressText,
  type CheckNames,
} from "../../../domain/language-layer/check-address-text.ts";
import { findUnowedPointFaults } from "../../../domain/language-layer/owed-points.ts";
import type { VersionTwoNamesFault } from "../../../domain/language-layer/upgrade/version-two-names-fault.ts";
import type { UpgradeReadFailure } from "../../../domain/records/upgrade/upgrade-read-failure.ts";
import type { Result } from "../../../domain/result.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import { mapTextToJson } from "../../content-files/parsed-json.ts";
import {
  caseWireSchema,
  catalogueFileSchema,
  catalogueNameSchema,
  checkNamesSchema,
  mapWireToOwedPoint,
  symptomWireSchema,
} from "../../content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import {
  clauseIdSchema,
  disciplineIdSchema,
} from "../version-one-rule-sets/version-one-identifier-schemas.ts";
import { CLAUSE_SEPARATOR } from "./clause-names-key.ts";

export const VERSION_TWO_NAMES_FILE = "version-two-names.json";

export type ClauseName = { readonly check: CheckNames; readonly title: string };

export type VersionTwoNames = {
  readonly clauses: ReadonlyMap<string, ClauseName>;
  readonly definitions: readonly TeamDefinition[];
};

const NO_NAMES: VersionTwoNames = { clauses: new Map(), definitions: [] };

const mapTextToClauseKind = (text: string): "a-clause" | "not-a-clause" => {
  const [discipline, clause, trailing] = text.split(CLAUSE_SEPARATOR);
  return trailing === undefined &&
    disciplineIdSchema.safeParse(discipline).success &&
    clauseIdSchema.safeParse(clause).success
    ? "a-clause"
    : "not-a-clause";
};

const NAME_OMITTED = { name: true } as const;

const NAME_LISTINGS = {
  clauses: z.record(
    z.string(),
    z.strictObject({ check: checkNamesSchema, title: z.string().min(1) }),
  ),
  symptoms: z.record(catalogueNameSchema, symptomWireSchema.omit({ ...NAME_OMITTED, seen: true })),
  cases: z.record(catalogueNameSchema, caseWireSchema.omit(NAME_OMITTED)),
  principles: z.record(
    catalogueNameSchema,
    catalogueFileSchema.shape.principles.element.omit(NAME_OMITTED),
  ),
  rules: z.record(catalogueNameSchema, catalogueFileSchema.shape.rules.element.omit(NAME_OMITTED)),
};

const versionTwoNamesSchema = z.strictObject(NAME_LISTINGS);

type VersionTwoNamesFile = z.output<typeof versionTwoNamesSchema>;

const wellFormedListingsSchema = z.object({
  clauses: NAME_LISTINGS.clauses.catch({}),
  symptoms: NAME_LISTINGS.symptoms.catch({}),
  cases: NAME_LISTINGS.cases.catch({}),
});

type WellFormedListings = z.output<typeof wellFormedListingsSchema>;

const findClauseFaults = (request: {
  readonly listings: WellFormedListings;
}): readonly VersionTwoNamesFault[] => {
  const clauses = Object.entries(request.listings.clauses);
  const checks = clauses.map(([, { check }]) => mapCheckNamesToAddressText(check));
  const repeated = new Set(listRepeats({ entries: checks, mapEntryToKey: (check) => check }));
  return [
    ...clauses
      .filter(([clause]) => mapTextToClauseKind(clause) === "not-a-clause")
      .map(([clause]): VersionTwoNamesFault => ({ kind: "clause-key-malformed", clause })),
    ...[...repeated].map((check): VersionTwoNamesFault => ({ kind: "check-named-twice", check })),
  ];
};

const findIndicationFaults = (request: {
  readonly listings: WellFormedListings;
}): readonly VersionTwoNamesFault[] =>
  Object.entries(request.listings.symptoms).flatMap(([symptom, { mayIndicate }]) =>
    mayIndicate.flatMap((indication) => {
      const owing = request.listings.cases[indication.case];
      return owing === undefined
        ? []
        : findUnowedPointFaults({
            symptom,
            owing: {
              name: indication.case,
              owes: owing.owes.map((point) => mapWireToOwedPoint({ point })),
            },
            points: indication.points.map((point) => mapWireToOwedPoint({ point })),
          });
    }),
  );

const findNamesFaults = (request: {
  readonly listings: WellFormedListings;
}): readonly VersionTwoNamesFault[] => [
  ...findClauseFaults(request),
  ...Object.entries(request.listings.cases).flatMap(([name, { title }]) =>
    findCaseNameFaults({ name, title }),
  ),
  ...findIndicationFaults(request),
];

const readNamesFaults = (request: {
  readonly document: unknown;
}): readonly VersionTwoNamesFault[] => {
  const listings = readDocumentFields({
    schema: wellFormedListingsSchema,
    document: request.document,
  });
  return listings.outcome === "failed" ? [] : findNamesFaults({ listings: listings.value });
};

const readNamesFile = (request: {
  readonly document: unknown;
}): Result<VersionTwoNamesFile, readonly VersionTwoNamesFault[]> => {
  const file = readDocumentFields({ schema: versionTwoNamesSchema, document: request.document });
  const faults = readNamesFaults(request);
  if (file.outcome === "failed") {
    return { outcome: "failed", error: [...file.error, ...faults] };
  }
  return faults.length > 0 ? { outcome: "failed", error: faults } : file;
};

type Pointed = VersionTwoNamesFile["cases"][string]["owes"][number];

const pointedAddressOf = (point: Pointed): TeamDefinitionAddress =>
  "rule" in point
    ? { kind: "rule", name: point.rule }
    : { kind: "principle", name: point.principle };

const definitionsOf = (file: VersionTwoNamesFile): readonly TeamDefinition[] => [
  ...Object.entries(file.principles).map(([name, { title, ...facts }]): TeamDefinition => ({
    kind: "principle",
    name,
    title,
    facts,
    refers: [],
  })),
  ...Object.entries(file.rules).map(([name, { title, ...facts }]): TeamDefinition => ({
    kind: "rule",
    name,
    title,
    facts,
    refers: [{ kind: "principle", name: facts.principle }],
  })),
  ...Object.entries(file.cases).map(([name, { title, ...facts }]): TeamDefinition => ({
    kind: "case",
    name,
    title,
    facts,
    refers: facts.owes.map(pointedAddressOf),
  })),
  ...Object.entries(file.symptoms).map(([name, { title, ...facts }]): TeamDefinition => ({
    kind: "symptom",
    name,
    title,
    facts,
    refers: facts.mayIndicate.flatMap((indication): readonly TeamDefinitionAddress[] => [
      { kind: "case", name: indication.case },
      ...indication.points.map(pointedAddressOf),
    ]),
  })),
];

export const readVersionTwoNames = (request: {
  readonly fileText: FileTextPort;
  readonly path: string;
}): Result<VersionTwoNames, UpgradeReadFailure> => {
  const { path } = request;
  if (request.fileText.exists({ path }) === "absent") {
    return { outcome: "ok", value: NO_NAMES };
  }
  const text = request.fileText.read({ path });
  if (text.outcome === "failed") {
    return {
      outcome: "failed",
      error: { kind: "file-unreadable", path, detail: text.error.detail },
    };
  }
  const document = mapTextToJson({ text: text.value });
  if (document.outcome === "failed") {
    return { outcome: "failed", error: { kind: "file-malformed", path, detail: document.error } };
  }
  const names = readNamesFile({ document: document.value });
  return names.outcome === "failed"
    ? {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path,
          detail: { kind: "version-two-names", faults: names.error },
        },
      }
    : {
        outcome: "ok",
        value: {
          clauses: new Map(Object.entries(names.value.clauses)),
          definitions: definitionsOf(names.value),
        },
      };
};
