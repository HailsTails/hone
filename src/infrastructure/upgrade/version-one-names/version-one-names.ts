import { z } from "zod";

import type { FormatsOfToday } from "../../../application/ports/catalogue-additions.ts";
import type { FileTextPort } from "../../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../../application/ports/host/path-port.ts";
import type { AnchorKind } from "../../../domain/finding/anchor.ts";
import type { CatalogueReadFailure } from "../../../domain/language-layer/catalogue-failure.ts";
import {
  type AddressedCheck,
  CHECK_ADDRESS_SEPARATOR,
  mapCheckToAddressText,
  mapTextToCheckNames,
  type CheckNames,
} from "../../../domain/language-layer/check-address-text.ts";
import type { Result } from "../../../domain/result.ts";
import type { RuleSetIdentity } from "../../../domain/rule-set/rule-set-identity-types.ts";
import type { ClauseAddress } from "../../../domain/rule-set/upgrade/clause-address-types.ts";
import {
  type ClauseIndex,
  clauseAddressOf,
  createMemberClauseIndex,
  findRepeatedClauses,
  readClauseEntries,
  readClauseEntry,
  compareClauseAddresses,
} from "../../../domain/rule-set/upgrade/clause-address.ts";
import type { VersionOneNamesFault } from "../../../domain/rule-set/upgrade/version-one-names-fault.ts";
import { RULE_SET_NAMES_SEGMENTS } from "../../../domain/rule-set/upgrade/version-one-names-location.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import { anchorKindSchema } from "../../content-files/rule-sets/rule-set-documents.ts";
import {
  recordKindNameSchema,
  recordKindWireSchema,
} from "../../content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { readVersionOneJson } from "../version-one-rule-sets/version-one-json.ts";
import { type SightedClause, sightWireSchema } from "./clause-sight-wire.ts";

export const VERSION_ONE_NAMES_SEGMENTS: readonly string[] = [
  "src",
  "infrastructure",
  "upgrade",
  "version-one-names",
  "version-one-names.json",
];

export const locateVersionOneNames = (request: {
  readonly ruleSetRoot: string;
  readonly installRoot: string;
}): readonly string[] =>
  request.ruleSetRoot === request.installRoot
    ? VERSION_ONE_NAMES_SEGMENTS
    : RULE_SET_NAMES_SEGMENTS;

const formatOfTodaySchema = recordKindWireSchema.shape.todaysFormat.exclude(["none-yet"]);

export type NamedClause =
  | {
      readonly clause: ClauseAddress;
      readonly kind: "mechanical";
      readonly anchor: AnchorKind;
      readonly checks: readonly AddressedCheck[];
    }
  | { readonly clause: ClauseAddress; readonly kind: "judgement" };

export type VersionOneNames = {
  readonly clauses: readonly SightedClause[];
  readonly claimsPieceForms: readonly ClauseAddress[];
  readonly namedClauses: ClauseIndex<NamedClause>;
  readonly clauseOfCheck: ReadonlyMap<string, ClauseAddress>;
  readonly formatsOfToday: FormatsOfToday;
};

const versionOneNamesSchema = z.strictObject({
  version: z.literal(1),
  clauses: z.array(
    z.strictObject({
      clause: z.string(),
      sight: z.union([sightWireSchema, z.literal("piece-forms")]),
      checks: z.array(z.string()),
      anchor: anchorKindSchema.optional(),
      review: z.string().min(1).optional(),
    }),
  ),
  recordKinds: z.partialRecord(recordKindNameSchema, formatOfTodaySchema),
});

export const NO_VERSION_ONE_NAMES: VersionOneNames = {
  clauses: [],
  claimsPieceForms: [],
  namedClauses: createMemberClauseIndex({ members: [] }),
  clauseOfCheck: new Map(),
  formatsOfToday: {},
};

type NamesFile = z.output<typeof versionOneNamesSchema>;

type NamesEntry = Omit<NamesFile["clauses"][number], "clause"> & { readonly clause: ClauseAddress };

type AddressedNames = Pick<NamesFile, "recordKinds"> & { readonly clauses: readonly NamesEntry[] };

const mapTextToAddressedCheck = (address: string): AddressedCheck => {
  const mark = address.indexOf(CHECK_ADDRESS_SEPARATOR);
  return { name: address.slice(mark + 1), symptom: { name: address.slice(0, mark) } };
};

const mapEntryToNamedClause = (entry: NamesEntry): NamedClause =>
  entry.anchor === undefined
    ? { clause: entry.clause, kind: "judgement" }
    : {
        clause: entry.clause,
        kind: "mechanical",
        anchor: entry.anchor,
        checks: entry.checks.map(mapTextToAddressedCheck),
      };

const mapAddressedToVersionOneNames = (file: AddressedNames): VersionOneNames => ({
  clauses: file.clauses.flatMap(({ clause, sight }) =>
    sight === "piece-forms" ? [] : [{ clause, sight }],
  ),
  claimsPieceForms: file.clauses.flatMap(({ clause, sight }) =>
    sight === "piece-forms" ? [clause] : [],
  ),
  namedClauses: createMemberClauseIndex({ members: file.clauses.map(mapEntryToNamedClause) }),
  clauseOfCheck: new Map(
    file.clauses.flatMap(({ clause, checks }) =>
      checks.map((check): readonly [string, ClauseAddress] => [check, clause]),
    ),
  ),
  formatsOfToday: file.recordKinds,
});

export const mapClauseToNamedChecks = (request: {
  readonly names: Pick<VersionOneNames, "namedClauses">;
  readonly clause: ClauseAddress;
}): readonly CheckNames[] => {
  const named = readClauseEntry({ index: request.names.namedClauses, clause: request.clause });
  return named?.kind === "mechanical"
    ? named.checks.flatMap((check) => {
        const names = mapTextToCheckNames({ text: mapCheckToAddressText({ check }) });
        return names === undefined ? [] : [names];
      })
    : [];
};

const listRepeatedChecks = (request: {
  readonly entries: readonly NamesEntry[];
}): readonly string[] => {
  const checks = request.entries.flatMap((entry) => entry.checks);
  return [...new Set(checks.filter((check, index) => checks.indexOf(check) !== index))];
};

const mapEntryToFaults = (request: {
  readonly entry: NamesEntry;
}): readonly VersionOneNamesFault[] => {
  const { entry } = request;
  const { clause } = entry;
  const malformed = entry.checks
    .filter((check) => mapTextToCheckNames({ text: check }) === undefined)
    .map((check): VersionOneNamesFault => ({ kind: "check-address-malformed", clause, check }));
  if ((entry.anchor === undefined) === (entry.checks.length === 0)) {
    return malformed;
  }
  return [
    ...malformed,
    { kind: entry.anchor === undefined ? "check-without-anchor" : "anchor-without-check", clause },
  ];
};

const mapEntriesToFaults = (request: {
  readonly entries: readonly NamesEntry[];
}): readonly VersionOneNamesFault[] => [
  ...listRepeatedChecks(request).map((check): VersionOneNamesFault => ({
    kind: "check-named-twice",
    check,
  })),
  ...findRepeatedClauses({ clauses: request.entries.map(({ clause }) => clause) }).map(
    (clause): VersionOneNamesFault => ({ kind: "clause-listed-twice", clause }),
  ),
  ...request.entries.flatMap((entry) => mapEntryToFaults({ entry })),
];

const mapFileToAddressedNames = (request: {
  readonly file: NamesFile;
}): Result<AddressedNames, readonly VersionOneNamesFault[]> => {
  const addressed = request.file.clauses.map((entry) => ({
    entry,
    clause: clauseAddressOf({ text: entry.clause }),
  }));
  const faults = addressed.flatMap(({ entry, clause }): readonly VersionOneNamesFault[] =>
    clause === "not-a-clause-address"
      ? [{ kind: "clause-address-malformed", clause: entry.clause }]
      : [],
  );
  const clauses = addressed.flatMap(({ entry, clause }) =>
    clause === "not-a-clause-address" ? [] : [{ ...entry, clause }],
  );
  const every = [...faults, ...mapEntriesToFaults({ entries: clauses })];
  return every.length > 0
    ? { outcome: "failed", error: every }
    : { outcome: "ok", value: { clauses, recordKinds: request.file.recordKinds } };
};

const createNamesFailure = (request: {
  readonly path: string;
  readonly faults: readonly VersionOneNamesFault[];
}): { readonly outcome: "failed"; readonly error: CatalogueReadFailure } => ({
  outcome: "failed",
  error: {
    kind: "file-malformed",
    path: request.path,
    detail: { kind: "version-one-names", faults: request.faults },
  },
});

export const mapDocumentToVersionOneNames = (request: {
  readonly document: unknown;
  readonly path: string;
}): Result<VersionOneNames, CatalogueReadFailure> => {
  const { path } = request;
  const file = readDocumentFields({
    schema: versionOneNamesSchema,
    document: request.document,
  });
  if (file.outcome === "failed") {
    return createNamesFailure({ path, faults: file.error });
  }
  const names = mapFileToAddressedNames({ file: file.value });
  return names.outcome === "failed"
    ? createNamesFailure({ path, faults: names.error })
    : { outcome: "ok", value: mapAddressedToVersionOneNames(names.value) };
};

const listOtherClauses = (request: {
  readonly names: Pick<VersionOneNames, "namedClauses">;
  readonly ruleSet: RuleSetIdentity;
}): readonly ClauseAddress[] =>
  readClauseEntries({ index: request.names.namedClauses })
    .map(({ clause }) => clause)
    .filter(
      (clause) =>
        compareClauseAddresses({ left: clause, right: { ...clause, ruleSet: request.ruleSet } }) ===
        "different",
    );

const readNamesText = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: string;
}): Result<VersionOneNames, CatalogueReadFailure> => {
  const document = readVersionOneJson(request);
  if (document.outcome === "failed") {
    return document;
  }
  return mapDocumentToVersionOneNames({ document: document.value, path: request.path });
};

export const readVersionOneNames = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: string;
  readonly ruleSet: RuleSetIdentity;
}): Result<VersionOneNames, CatalogueReadFailure> => {
  const names = readNamesText(request);
  if (names.outcome === "failed") {
    return names;
  }
  const others = listOtherClauses({ names: names.value, ruleSet: request.ruleSet });
  return others.length > 0
    ? createNamesFailure({
        path: request.path,
        faults: others.map((clause) => ({ kind: "clause-of-another-rule-set", clause })),
      })
    : names;
};

export const readRuleSetVersionOneNames = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: Pick<PathPort, "join">;
  readonly ruleSetRoot: string;
  readonly installRoot: string;
  readonly ruleSet: RuleSetIdentity;
}): Result<VersionOneNames, CatalogueReadFailure> => {
  const path = request.path.join({
    segments: [request.ruleSetRoot, ...locateVersionOneNames(request)],
  });
  return request.fileText.exists({ path }) === "present"
    ? readVersionOneNames({ fileText: request.fileText, path, ruleSet: request.ruleSet })
    : { outcome: "ok", value: NO_VERSION_ONE_NAMES };
};
