import { z } from "zod";

import type { StatedSetting } from "../../../application/ports/settings/settings-file-format.ts";
import type { LoadFailure } from "../../../domain/command-line/load-failure.ts";
import type { FieldRefused, TextForm } from "../../../domain/report/field-refused.ts";
import type { Result } from "../../../domain/result.ts";
import type { ClauseAddress } from "../../../domain/rule-set/clause-address-types.ts";
import {
  clauseAddressText,
  createMemberClauseIndex,
  findRepeatedClauses,
  readClauseEntry,
  TOOL_RULE_SET,
} from "../../../domain/rule-set/clause-address.ts";
import { NOT_ADOPTED, NOT_RUN } from "../../../domain/rule-set/identifiers.ts";
import {
  findReservedRuleSetName,
  findRuleSetNameCollision,
} from "../../../domain/rule-set/team-rule-set-names.ts";
import type { UnpinnedForfeitureAssessment } from "../../../domain/settings/assessment.ts";
import type { ReportOutput } from "../../../domain/settings/report-output.ts";
import type { RunSettings } from "../../../domain/settings/run-settings.ts";
import type {
  ClauseChoice,
  ConsumerSelectionFile,
} from "../../../domain/settings/selection/selection-file.ts";
import type { VersionOneSettingsFault } from "../../../domain/settings/selection/version-one-settings-fault.ts";
import { readDocumentFields } from "../../content-files/document-fields.ts";
import {
  clauseAddressSchema,
  clauseAddressTextSchema,
} from "../../discipline-exceptions-folder/clause-address.ts";
import { eslintConfigLookupSchema } from "../../engines/eslint/eslint-config-lookup.ts";
import type {
  DeepReadonlyKeepingTuples,
  Equal,
} from "../../engines/protocol/runner-module/type-equality.ts";
import { checkEditionsSchema } from "../../hone-config-file/check-editions.ts";
import { fileExceptionWhyChainsSchema } from "../../hone-config-file/file-exception-why-chains.ts";
import {
  declaredRuleSetNamesSchema,
  ruleSetNameSchema,
} from "../../hone-config-file/identifiers.ts";
import { reportOutputSchema } from "../../hone-config-file/report-output.ts";
import {
  ruleSetLocationSchema,
  ruleSetLocationTextSchema,
} from "../../hone-config-file/rule-set-location.ts";
import { literalRepoPathSchema } from "../../hone-records-folder/repo-path.ts";
import { versionOneEngineIdSchema } from "../version-one-rule-sets/version-one-engine-id.ts";
import { assessmentSchema, DEFAULT_ASSESSMENT, mapConcernToFault } from "./assessment.ts";
import { clauseSettingsSchema } from "./clause-settings.ts";

const CLAUSE_ADDRESS_RULE_SET_SEPARATOR = "/";

const clauseChoiceSchema = z.union([
  z.literal(NOT_RUN).transform((): ClauseChoice => ({ state: "not-run" })),
  z.literal(NOT_ADOPTED).transform((): ClauseChoice => ({ state: "not-adopted" })),
  versionOneEngineIdSchema.transform((mechanism): ClauseChoice => ({ state: "run", mechanism })),
]);

const clauseChoiceTextSchema = z.stringFormat<TextForm>(
  "check-state",
  (text) => clauseChoiceSchema.safeParse(text).success,
);

const selectionWireSchema = z.strictObject({
  version: z.literal(1),
  ruleSets: z
    .record(ruleSetNameSchema, ruleSetLocationTextSchema)
    .transform((ruleSets) => Object.entries(ruleSets))
    .pipe(z.array(z.tuple([ruleSetNameSchema, ruleSetLocationSchema]))),
  clauses: z
    .record(clauseAddressTextSchema, clauseChoiceTextSchema)
    .transform((clauses) => Object.entries(clauses))
    .pipe(z.array(z.tuple([clauseAddressSchema, clauseChoiceSchema]))),
  exclude: z.array(literalRepoPathSchema).default([]),
  eslintConfigLookup: eslintConfigLookupSchema.optional(),
  eslintConfigRoots: z.array(literalRepoPathSchema).default([]),
  fileExceptionWhyChains: fileExceptionWhyChainsSchema.default("required"),
  reportOutput: reportOutputSchema.default("full"),
  assessment: assessmentSchema.default(DEFAULT_ASSESSMENT),
  clauseSettings: clauseSettingsSchema.default([]),
  checkEditions: checkEditionsSchema.default("pinned"),
});

type SelectionWire = z.output<typeof selectionWireSchema>;

type TranslatedFields = "clauses" | "clauseSettings";

export const isConsumerSelectionFileEqual: Equal<
  DeepReadonlyKeepingTuples<Omit<SelectionWire, TranslatedFields>>,
  Omit<ConsumerSelectionFile, TranslatedFields>
> = true;

const mapSettingsToUnrunFaults = (request: {
  readonly clauses: ConsumerSelectionFile["clauses"];
  readonly settingsClauses: readonly ClauseAddress[];
}): readonly VersionOneSettingsFault[] =>
  request.settingsClauses.flatMap((clause): readonly VersionOneSettingsFault[] => {
    const listing = readClauseEntry({ index: request.clauses, clause })?.choice.state ?? "unlisted";
    return listing === "run" ? [] : [{ kind: "settings-of-unrun-clause", clause, listing }];
  });

const mapWireToSelectionFile = (request: {
  readonly wire: SelectionWire;
}): Result<ConsumerSelectionFile, readonly VersionOneSettingsFault[]> => {
  const { wire } = request;
  const clauses = createMemberClauseIndex({
    members: wire.clauses.map(([clause, choice]) => ({ clause, choice })),
  });
  const settingsClauses = wire.clauseSettings.map(([clause]) => clause);
  const faults = [
    ...mapSettingsToUnrunFaults({ clauses, settingsClauses }),
    ...findRepeatedClauses({ clauses: settingsClauses }).map((clause): VersionOneSettingsFault => ({
      kind: "clause-settings-given-twice",
      clause,
    })),
  ];
  return faults.length > 0
    ? { outcome: "failed", error: faults }
    : {
        outcome: "ok",
        value: {
          ...wire,
          clauses,
          clauseSettings: createMemberClauseIndex({
            members: wire.clauseSettings.map(([clause, values]) => ({ clause, values })),
          }),
        },
      };
};

const mapRefusedFieldToFault = (field: FieldRefused): VersionOneSettingsFault => {
  const [setting, concern] = field.path;
  return setting === "assessment" &&
    concern !== undefined &&
    field.refusal.kind === "key-not-allowed"
    ? mapConcernToFault({ concern: String(concern) })
    : field;
};

const mapDocumentToReservedNameRefusal = (request: {
  readonly document: unknown;
}): LoadFailure | undefined => {
  const name = findReservedRuleSetName({
    names: declaredRuleSetNamesSchema.parse(request.document),
  });
  return name === undefined ? undefined : { kind: "reserved-rule-set-name", name };
};

const mapWireToNameCollision = (request: {
  readonly wire: SelectionWire;
}): LoadFailure | undefined => {
  const collision = findRuleSetNameCollision({
    names: request.wire.ruleSets.map(([name]) => name),
  });
  return collision === undefined ? undefined : { kind: "rule-set-name-collision", ...collision };
};

const mapWireToDuplicateClause = (request: {
  readonly wire: SelectionWire;
}): LoadFailure | undefined => {
  const [repeated] = findRepeatedClauses({
    clauses: request.wire.clauses.map(([clause]) => clause),
  });
  if (repeated === undefined) {
    return undefined;
  }
  const address = clauseAddressText({ address: repeated });
  return {
    kind: "duplicate-clause",
    address,
    prefixedAddress: `${TOOL_RULE_SET}${CLAUSE_ADDRESS_RULE_SET_SEPARATOR}${address}`,
  };
};

const createMalformed = (request: {
  readonly path: string;
  readonly faults: readonly VersionOneSettingsFault[];
}): Result<never, LoadFailure> => ({
  outcome: "failed",
  error: {
    kind: "file-malformed",
    path: request.path,
    detail: { kind: "version-one-settings", faults: request.faults },
  },
});

export const createSelectionFile = (request: {
  readonly document: unknown;
  readonly path: string;
}): Result<ConsumerSelectionFile, LoadFailure> => {
  const { path } = request;
  const reserved = mapDocumentToReservedNameRefusal(request);
  if (reserved !== undefined) return { outcome: "failed", error: reserved };
  const wire = readDocumentFields({ schema: selectionWireSchema, document: request.document });
  if (wire.outcome === "failed") {
    return createMalformed({ path, faults: wire.error.map(mapRefusedFieldToFault) });
  }
  const file = mapWireToSelectionFile({ wire: wire.value });
  if (file.outcome === "failed") {
    return createMalformed({ path, faults: file.error });
  }
  const refusal =
    mapWireToNameCollision({ wire: wire.value }) ?? mapWireToDuplicateClause({ wire: wire.value });
  return refusal === undefined ? file : { outcome: "failed", error: refusal };
};

type VersionOneKey = keyof z.input<typeof selectionWireSchema>;

const VERSION_ONE_SETTING_PATHS = {
  version: { setting: "version", path: ["version"] },
  ruleSets: { setting: "ruleSets", path: ["ruleSets"] },
  checks: { setting: "checks", path: ["clauses"] },
  exclude: { setting: "exclude", path: ["exclude"] },
  checkSettings: { setting: "checkSettings", path: ["clauseSettings"] },
  forfeiture: { setting: "forfeiture", path: ["assessment", "forfeiture"] },
  reportOutput: { setting: "reportOutput", path: ["reportOutput"] },
  checkEditions: { setting: "checkEditions", path: ["checkEditions"] },
  eslintConfigLookup: { setting: "eslintConfigLookup", path: ["eslintConfigLookup"] },
  eslintConfigRoots: { setting: "eslintConfigRoots", path: ["eslintConfigRoots"] },
} as const satisfies {
  readonly [Setting in StatedSetting]: {
    readonly setting: Setting;
    readonly path: readonly [VersionOneKey, ...string[]];
  };
};

const statedDocumentSchema = z.record(z.string(), z.unknown());

type PathStatement = "stated" | "not-stated";

const mapPathToStatement = (request: {
  readonly document: unknown;
  readonly path: readonly string[];
}): PathStatement => {
  const [key, ...rest] = request.path;
  if (key === undefined) {
    return "stated";
  }
  const parsed = statedDocumentSchema.safeParse(request.document);
  return parsed.success && key in parsed.data
    ? mapPathToStatement({ document: parsed.data[key], path: rest })
    : "not-stated";
};

export const createStatedSettings = (request: {
  readonly document: unknown;
}): readonly StatedSetting[] => {
  const parsed = statedDocumentSchema.safeParse(request.document);
  if (!parsed.success) {
    return [];
  }
  const keys = Object.keys(parsed.data);
  return Object.values(VERSION_ONE_SETTING_PATHS)
    .filter(({ path }) => mapPathToStatement({ document: parsed.data, path }) === "stated")
    .toSorted((first, second) => keys.indexOf(first.path[0]) - keys.indexOf(second.path[0]))
    .map(({ setting }) => setting);
};

export const runSettingsOf = (request: {
  readonly file: ConsumerSelectionFile;
}): RunSettings<ReportOutput, UnpinnedForfeitureAssessment> => ({
  reportOutput: request.file.reportOutput,
  assessment: request.file.assessment,
});
