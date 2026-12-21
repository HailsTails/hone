import { z } from "zod";

import type { FileTextPort } from "../../application/ports/file-system/file-text-port.ts";
import type { PathPort } from "../../application/ports/host/path-port.ts";
import type { AnchorKind } from "../../domain/finding/anchor.ts";
import { CATALOGUE_NAME } from "../../domain/language-layer/catalogue-name.ts";
import {
  type AddressedCheck,
  CHECK_ADDRESS_SEPARATOR,
  mapCheckToAddressText,
  mapTextToCheckNames,
  type CheckNames,
} from "../../domain/language-layer/check-address-text.ts";
import type { VersionTwoLoadFailure } from "../../domain/report/load-failure.ts";
import type { Result } from "../../domain/result.ts";
import type { ClauseAddress, RuleSetIdentity } from "../../domain/rule-set/clause-address-types.ts";
import {
  type ClauseIndex,
  clauseAddressText,
  createMemberClauseIndex,
  findRepeatedClauses,
  readClauseEntries,
  readClauseEntry,
  compareClauseAddresses,
} from "../../domain/rule-set/clause-address.ts";
import { RULE_SET_NAMES_SEGMENTS } from "../../domain/rule-set/version-one-names-location.ts";
import {
  anchorKindSchema,
  readVersionOneJson,
} from "../content-files/rule-sets/rule-set-documents.ts";
import {
  type CatalogueFile,
  recordKindNameSchema,
  recordKindWireSchema,
  sightWireSchema,
} from "../content-files/symptom-catalogues/symptom-catalogue-wire.ts";
import { clauseAddressSchema } from "../discipline-exceptions-folder/clause-address.ts";

export const VERSION_ONE_NAMES_SEGMENTS: readonly string[] = [
  "src",
  "infrastructure",
  "disciplines-file",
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

export type FormatsOfToday = Readonly<
  Partial<Record<z.output<typeof recordKindNameSchema>, z.output<typeof formatOfTodaySchema>>>
>;

export type NamedClause =
  | {
      readonly clause: ClauseAddress;
      readonly kind: "mechanical";
      readonly anchor: AnchorKind;
      readonly checks: readonly AddressedCheck[];
    }
  | { readonly clause: ClauseAddress; readonly kind: "judgement" };

export type VersionOneNames = {
  readonly clauses: CatalogueFile["clauses"];
  readonly claimsPieceForms: readonly ClauseAddress[];
  readonly namedClauses: ClauseIndex<NamedClause>;
  readonly clauseOfCheck: ReadonlyMap<string, ClauseAddress>;
  readonly formatsOfToday: FormatsOfToday;
};

const checkAddressSchema = z.string().regex(new RegExp(`^${CATALOGUE_NAME}#${CATALOGUE_NAME}$`), {
  error: "is not a check address of the form <symptom>#<check>",
});

const versionOneNamesSchema = z
  .strictObject({
    version: z.literal(1),
    clauses: z.array(
      z.strictObject({
        clause: clauseAddressSchema,
        sight: z.union([sightWireSchema, z.literal("piece-forms")]),
        checks: z.array(checkAddressSchema),
        anchor: anchorKindSchema.optional(),
        review: z.string().min(1).optional(),
      }),
    ),
    recordKinds: z.partialRecord(recordKindNameSchema, formatOfTodaySchema),
  })
  .superRefine((file, context) => {
    const checks = file.clauses.flatMap((entry) => entry.checks);
    [...new Set(checks.filter((check, index) => checks.indexOf(check) !== index))].forEach(
      (check) => {
        context.addIssue({ code: "custom", message: `${check} is named by more than one clause` });
      },
    );
    findRepeatedClauses({ clauses: file.clauses.map(({ clause }) => clause) }).forEach((clause) => {
      context.addIssue({
        code: "custom",
        message: `${clauseAddressText({ address: clause })} is listed more than once`,
      });
    });
    file.clauses
      .filter((entry) => (entry.anchor === undefined) === entry.checks.length > 0)
      .forEach((entry) => {
        context.addIssue({
          code: "custom",
          message: `${clauseAddressText({ address: entry.clause })} needs an anchor exactly when it names a check`,
        });
      });
  });

export const NO_VERSION_ONE_NAMES: VersionOneNames = {
  clauses: [],
  claimsPieceForms: [],
  namedClauses: createMemberClauseIndex({ members: [] }),
  clauseOfCheck: new Map(),
  formatsOfToday: {},
};

type NamesEntry = z.output<typeof versionOneNamesSchema>["clauses"][number];

const addressedCheckOf = (address: string): AddressedCheck => {
  const mark = address.indexOf(CHECK_ADDRESS_SEPARATOR);
  return { name: address.slice(mark + 1), symptom: { name: address.slice(0, mark) } };
};

const namedClauseOf = (entry: NamesEntry): NamedClause =>
  entry.anchor === undefined
    ? { clause: entry.clause, kind: "judgement" }
    : {
        clause: entry.clause,
        kind: "mechanical",
        anchor: entry.anchor,
        checks: entry.checks.map(addressedCheckOf),
      };

const mapWireToVersionOneNames = (
  file: z.output<typeof versionOneNamesSchema>,
): VersionOneNames => ({
  clauses: file.clauses.flatMap(({ clause, sight }) =>
    sight === "piece-forms" ? [] : [{ clause, sight }],
  ),
  claimsPieceForms: file.clauses.flatMap(({ clause, sight }) =>
    sight === "piece-forms" ? [clause] : [],
  ),
  namedClauses: createMemberClauseIndex({ members: file.clauses.map(namedClauseOf) }),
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

export const versionOneNamesOf = (request: {
  readonly document: unknown;
}): Result<VersionOneNames, string> => {
  const parsed = versionOneNamesSchema.safeParse(request.document);
  return parsed.success
    ? { outcome: "ok", value: mapWireToVersionOneNames(parsed.data) }
    : { outcome: "failed", error: z.prettifyError(parsed.error) };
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
}): Result<VersionOneNames, VersionTwoLoadFailure> => {
  const document = readVersionOneJson(request);
  if (document.outcome === "failed") {
    return document;
  }
  const names = versionOneNamesOf({ document: document.value });
  return names.outcome === "failed"
    ? {
        outcome: "failed",
        error: { kind: "file-malformed", path: request.path, detail: names.error },
      }
    : names;
};

export const readVersionOneNames = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: string;
  readonly ruleSet: RuleSetIdentity;
}): Result<VersionOneNames, VersionTwoLoadFailure> => {
  const names = readNamesText(request);
  if (names.outcome === "failed") {
    return names;
  }
  const others = listOtherClauses({ names: names.value, ruleSet: request.ruleSet });
  return others.length > 0
    ? {
        outcome: "failed",
        error: {
          kind: "file-malformed",
          path: request.path,
          detail: others
            .map(
              (clause) =>
                `✖ ${clauseAddressText({ address: clause })} is not a clause of this rule set`,
            )
            .join("\n"),
        },
      }
    : names;
};

export const readRuleSetVersionOneNames = (request: {
  readonly fileText: Pick<FileTextPort, "exists" | "read">;
  readonly path: Pick<PathPort, "join">;
  readonly ruleSetRoot: string;
  readonly installRoot: string;
  readonly ruleSet: RuleSetIdentity;
}): Result<VersionOneNames, VersionTwoLoadFailure> => {
  const path = request.path.join({
    segments: [request.ruleSetRoot, ...locateVersionOneNames(request)],
  });
  return request.fileText.exists({ path }) === "present"
    ? readVersionOneNames({ fileText: request.fileText, path, ruleSet: request.ruleSet })
    : { outcome: "ok", value: NO_VERSION_ONE_NAMES };
};
