import { z } from "zod";

import {
  PROJECTION_KINDS,
  type ProjectionKind,
  type SettingsFileFormat,
  type StatedSetting,
  type VersionTwoSettingsFile,
} from "../../application/ports/settings/settings-file-format.ts";
import { NAMED_FOLDER_KINDS } from "../../domain/records/hone-records/named-folder-kind.ts";
import type { FieldRefused, TextForm } from "../../domain/report/field-refused.ts";
import type { Result } from "../../domain/result.ts";
import { NOT_ADOPTED, NOT_RUN } from "../../domain/rule-set/identifiers.ts";
import {
  findReservedRuleSetName,
  findRuleSetNameCollision,
} from "../../domain/rule-set/team-rule-set-names.ts";
import type { ClauseSettingValues } from "../../domain/runner/runner-module-types.ts";
import {
  type ForfeitureAssessment,
  OVERRIDE_FORFEITURES,
  type OverrideForfeiture,
} from "../../domain/settings/assessment.ts";
import type { CheckEditions } from "../../domain/settings/clause-settings/check-editions.ts";
import type { ConventionsReading } from "../../domain/settings/conventions.ts";
import type { EslintConfigLookup } from "../../domain/settings/eslint-config-lookup.ts";
import { listedAddressText } from "../../domain/settings/listed-address.ts";
import type { VersionTwoReportOutput } from "../../domain/settings/report-output.ts";
import type { SettingsFault } from "../../domain/settings/settings-fault.ts";
import {
  type CheckState,
  createEslintConfigLookupChoice,
  RENAMED_SETTINGS,
  type RuleSetLocation,
  type SettingsFileFault,
} from "../../domain/settings/settings-file.ts";
import { readDocumentFields } from "../content-files/document-fields.ts";
import { eslintConfigLookupSchema } from "../engines/eslint/eslint-config-lookup.ts";
import { literalRepoPathSchema, repoPathSchema } from "../hone-records-folder/repo-path.ts";
import { forfeitureAssessmentSchema } from "./assessment.ts";
import { checkEditionsSchema } from "./check-editions.ts";
import { checkSettingsWireSchema, settingValuesSchema } from "./check-settings-wire.ts";
import {
  type ConventionsWire,
  mapDocumentToConventions,
  mapConventionsReadingToWire,
} from "./conventions.ts";
import { declaredRuleSetNamesSchema, ruleSetNameSchema } from "./identifiers.ts";
import { mapLayersToDocument, readLayersObjectForm } from "./layers-object-form.ts";
import { listedAddressSchema, listedAddressTextSchema } from "./listed-address.ts";
import { versionTwoReportOutputSchema } from "./report-output.ts";

const LEADING_CURRENT_DIRECTORY = "./";

const ENGINE_NAME_TEXT = /^[a-z][a-z0-9-]*$/;

const SETTINGS_FILE_VERSION = 2;

const DEFAULT_PROJECTION_KIND: ProjectionKind = "mjs";

const REPOSITORY_ROOT_TEXT = ".";

const DEFAULT_FORFEITURE: ForfeitureAssessment = "this-run";

const DEFAULT_REPORT_OUTPUT: VersionTwoReportOutput = "full";

const DEFAULT_CHECK_EDITIONS: CheckEditions = "pinned";

const JSON_INDENT = 2;

const ruleSetLocationSchema = z.union([
  z
    .enum([".", LEADING_CURRENT_DIRECTORY])
    .transform((): RuleSetLocation => ({ location: "repo-root" })),
  z
    .string()
    .transform((text) =>
      text.startsWith(LEADING_CURRENT_DIRECTORY)
        ? text.slice(LEADING_CURRENT_DIRECTORY.length)
        : text,
    )
    .pipe(repoPathSchema)
    .transform((path): RuleSetLocation => ({ location: "folder", path })),
]);

const ruleSetLocationTextSchema = z.stringFormat<TextForm>(
  "rule-set-location",
  (text) => ruleSetLocationSchema.safeParse(text).success,
);

const checkStateTextSchema = z.stringFormat<TextForm>("check-state", ENGINE_NAME_TEXT);

const checkStateSchema = z.union([
  z.literal(NOT_RUN).transform((): CheckState => ({ state: "not-run" })),
  z.literal(NOT_ADOPTED).transform((): CheckState => ({ state: "not-adopted" })),
  checkStateTextSchema.transform((engine): CheckState => ({ state: "run", engine })),
]);

const folderListSchema = z.array(literalRepoPathSchema).default([]);

const settingsFileWireSchema = z.strictObject({
  version: z.literal(SETTINGS_FILE_VERSION),
  exclude: folderListSchema,
  ruleSets: z
    .record(ruleSetNameSchema, ruleSetLocationTextSchema)
    .transform((ruleSets) => Object.entries(ruleSets))
    .pipe(z.array(z.tuple([ruleSetNameSchema, ruleSetLocationSchema]))),
  checks: z
    .record(listedAddressTextSchema, checkStateTextSchema)
    .transform((checks) => Object.entries(checks))
    .pipe(z.array(z.tuple([listedAddressSchema, checkStateSchema]))),
  checkSettings: checkSettingsWireSchema
    .transform((settings) => Object.entries(settings))
    .pipe(z.array(z.tuple([listedAddressSchema, settingValuesSchema])))
    .default([]),
  forfeiture: forfeitureAssessmentSchema.default(DEFAULT_FORFEITURE),
  forfeitureOverrides: z
    .partialRecord(z.enum(OVERRIDE_FORFEITURES), z.array(listedAddressSchema))
    .default({}),
  reportOutput: versionTwoReportOutputSchema.default(DEFAULT_REPORT_OUTPUT),
  checkEditions: checkEditionsSchema.default(DEFAULT_CHECK_EDITIONS),
  eslintConfigLookup: eslintConfigLookupSchema.optional(),
  eslintConfigRoots: folderListSchema,
  eslintProjectionKind: z.enum(PROJECTION_KINDS).default(DEFAULT_PROJECTION_KIND),
  target: z.string().min(1).optional(),
  generated: z.unknown().optional(),
  layers: z.unknown().optional(),
  testFiles: z.unknown().optional(),
  fixtures: z.unknown().optional(),
});

const givenSettingNamesSchema = z
  .object({
    checkSettings: z.record(z.string(), settingValuesSchema.catch({})),
  })
  .catch({ checkSettings: {} });

const mapDocumentToRenamedSettings = (request: {
  readonly document: unknown;
}): readonly SettingsFault[] =>
  Object.entries(givenSettingNamesSchema.parse(request.document).checkSettings).flatMap(
    ([address, values]) =>
      RENAMED_SETTINGS.filter(({ pieceName }) => Object.hasOwn(values, pieceName)).map(
        ({ name, pieceName }): SettingsFault => ({
          kind: "field-refused",
          path: ["checkSettings", address, pieceName],
          refusal: { kind: "key-renamed", to: name },
        }),
      ),
  );

const mapFieldToUnknownSetting = (field: FieldRefused): readonly string[] => {
  const [setting, ...within] = field.path;
  return field.refusal.kind === "key-not-allowed" && setting !== undefined && within.length === 0
    ? [String(setting)]
    : [];
};

const mapRefusedFieldsToFaults = (request: {
  readonly fields: readonly FieldRefused[];
}): readonly SettingsFault[] => {
  const settings = request.fields.flatMap(mapFieldToUnknownSetting);
  const others = request.fields.filter((field) => mapFieldToUnknownSetting(field).length === 0);
  return settings.length === 0 ? others : [...others, { kind: "settings-unknown", settings }];
};

type SettingsFileWire = z.infer<typeof settingsFileWireSchema>;

const mapDocumentToReservedNameFault = (request: {
  readonly document: unknown;
}): SettingsFileFault | undefined => {
  const names = declaredRuleSetNamesSchema.parse(request.document);
  const reserved =
    findReservedRuleSetName({ names }) ??
    names.find((name) => NAMED_FOLDER_KINDS.some((kind) => kind === name));
  return reserved === undefined ? undefined : { kind: "reserved-rule-set-name", name: reserved };
};

const mapWireToSettingsFile = (request: {
  readonly wire: SettingsFileWire;
  readonly conventions: ConventionsReading;
}): VersionTwoSettingsFile => ({
  exclude: request.wire.exclude,
  ruleSets: request.wire.ruleSets.map(([name, location]) => ({ name, location })),
  checks: request.wire.checks.map(([address, state]) => ({ address, state })),
  checkSettings: request.wire.checkSettings.map(([address, values]) => ({ address, values })),
  forfeiture: request.wire.forfeiture,
  forfeitureOverrides: OVERRIDE_FORFEITURES.flatMap((forfeiture) =>
    (request.wire.forfeitureOverrides[forfeiture] ?? []).map((address) => ({
      address,
      forfeiture,
    })),
  ),
  reportOutput: request.wire.reportOutput,
  checkEditions: request.wire.checkEditions,
  eslintConfigLookup: createEslintConfigLookupChoice({ declared: request.wire.eslintConfigLookup }),
  eslintConfigRoots: request.wire.eslintConfigRoots,
  eslintProjectionKind: request.wire.eslintProjectionKind,
  target: request.wire.target,
  conventions: request.conventions,
});

type WireEntry<Value> = readonly [string, Value];

export type SettingsWire = {
  readonly version: typeof SETTINGS_FILE_VERSION;
  readonly ruleSets: Readonly<Record<string, string>>;
  readonly checks: Readonly<Record<string, string>>;
  readonly checkSettings?: Readonly<Record<string, ClauseSettingValues>>;
  readonly exclude?: readonly string[];
  readonly eslintConfigRoots?: readonly string[];
  readonly forfeiture?: ForfeitureAssessment;
  readonly forfeitureOverrides?: Readonly<Partial<Record<OverrideForfeiture, readonly string[]>>>;
  readonly reportOutput?: VersionTwoReportOutput;
  readonly checkEditions?: CheckEditions;
  readonly eslintConfigLookup?: EslintConfigLookup;
  readonly eslintProjectionKind?: ProjectionKind;
  readonly target?: string;
} & ConventionsWire;

const locationTextOf = (request: { readonly location: RuleSetLocation }): string =>
  request.location.location === "repo-root" ? REPOSITORY_ROOT_TEXT : request.location.path;

const stateTextOf = (request: { readonly state: CheckState }): string => {
  switch (request.state.state) {
    case "run":
      return request.state.engine;
    case "not-run":
      return NOT_RUN;
    case "not-adopted":
      return NOT_ADOPTED;
  }
};

type WithheldSetting = Exclude<
  StatedSetting,
  "version" | "ruleSets" | "checks" | "eslintConfigLookup"
>;

type SettingValue = "default" | "changed";

const SETTING_VALUES: {
  readonly [Setting in WithheldSetting]: (settings: VersionTwoSettingsFile) => SettingValue;
} = {
  exclude: (settings) => (settings.exclude.length === 0 ? "default" : "changed"),
  checkSettings: (settings) => (settings.checkSettings.length === 0 ? "default" : "changed"),
  forfeiture: (settings) => (settings.forfeiture === DEFAULT_FORFEITURE ? "default" : "changed"),
  reportOutput: (settings) =>
    settings.reportOutput === DEFAULT_REPORT_OUTPUT ? "default" : "changed",
  checkEditions: (settings) =>
    settings.checkEditions === DEFAULT_CHECK_EDITIONS ? "default" : "changed",
  eslintConfigRoots: (settings) =>
    settings.eslintConfigRoots.length === 0 ? "default" : "changed",
};

const mapForfeitureOverridesToWire = (request: {
  readonly forfeitureOverrides: VersionTwoSettingsFile["forfeitureOverrides"];
}): NonNullable<SettingsWire["forfeitureOverrides"]> =>
  Object.fromEntries(
    OVERRIDE_FORFEITURES.flatMap((forfeiture) => {
      const addresses = request.forfeitureOverrides
        .filter((given) => given.forfeiture === forfeiture)
        .map((given) => listedAddressText({ address: given.address }))
        .toSorted();
      return addresses.length === 0 ? [] : [[forfeiture, addresses]];
    }),
  );

const mapDefaultsToSettingsWire = (request: {
  readonly settings: VersionTwoSettingsFile;
  readonly stated: readonly StatedSetting[];
}): Omit<SettingsWire, "version" | "ruleSets" | "checks"> => {
  const { settings, stated } = request;
  const isGiven = (setting: WithheldSetting) =>
    SETTING_VALUES[setting](settings) === "changed" || stated.some((given) => given === setting);
  return {
    ...(isGiven("checkSettings")
      ? {
          checkSettings: Object.fromEntries(
            settings.checkSettings.map((entry): WireEntry<ClauseSettingValues> => [
              listedAddressText({ address: entry.address }),
              entry.values,
            ]),
          ),
        }
      : {}),
    ...(isGiven("exclude") ? { exclude: settings.exclude } : {}),
    ...(isGiven("eslintConfigRoots") ? { eslintConfigRoots: settings.eslintConfigRoots } : {}),
    ...(isGiven("forfeiture") ? { forfeiture: settings.forfeiture } : {}),
    ...(settings.forfeitureOverrides.length === 0
      ? {}
      : { forfeitureOverrides: mapForfeitureOverridesToWire(settings) }),
    ...(isGiven("reportOutput") ? { reportOutput: settings.reportOutput } : {}),
    ...(isGiven("checkEditions") ? { checkEditions: settings.checkEditions } : {}),
    ...(settings.eslintConfigLookup.lookup === "declared"
      ? { eslintConfigLookup: settings.eslintConfigLookup.value }
      : {}),
    ...(settings.eslintProjectionKind === DEFAULT_PROJECTION_KIND
      ? {}
      : { eslintProjectionKind: settings.eslintProjectionKind }),
    ...(settings.target === undefined ? {} : { target: settings.target }),
    ...mapConventionsReadingToWire({ reading: settings.conventions }),
  };
};

const createSettingsWire = (request: {
  readonly settings: VersionTwoSettingsFile;
  readonly stated: readonly StatedSetting[];
}): SettingsWire => ({
  version: SETTINGS_FILE_VERSION,
  ruleSets: Object.fromEntries(
    request.settings.ruleSets.map(({ name, location }): WireEntry<string> => [
      name,
      locationTextOf({ location }),
    ]),
  ),
  checks: Object.fromEntries(
    request.settings.checks.map(({ address, state }): WireEntry<string> => [
      listedAddressText({ address }),
      stateTextOf({ state }),
    ]),
  ),
  ...mapDefaultsToSettingsWire(request),
});

export const mapSettingsToDocument = (request: {
  readonly settings: VersionTwoSettingsFile;
  readonly stated: readonly StatedSetting[];
}): unknown => {
  const rank = (key: string): number => {
    const position = request.stated.findIndex((stated) => stated === key);
    return position === -1 ? request.stated.length : position;
  };
  return Object.fromEntries(
    Object.entries(createSettingsWire(request)).toSorted(
      ([first], [second]) => rank(first) - rank(second),
    ),
  );
};

type SettingsLayout = {
  readonly indent: string;
  readonly lineEnding: "\n" | "\r\n";
  readonly closingLineEnding: "\n" | "\r\n" | "";
};

const createSettingsLayout = (request: { readonly text: string }): SettingsLayout => {
  const lineEnding = request.text.includes("\r\n") ? "\r\n" : "\n";
  return {
    indent: /\n([ \t]+)\S/u.exec(request.text)?.[1] ?? " ".repeat(JSON_INDENT),
    lineEnding,
    closingLineEnding: request.text.endsWith("\n") ? lineEnding : "",
  };
};

export const mapDocumentToSettingsText = (request: {
  readonly document: unknown;
  readonly layoutText: string;
}): string => {
  const layout = createSettingsLayout({ text: request.layoutText });
  return `${JSON.stringify(request.document, null, layout.indent).replaceAll("\n", layout.lineEnding)}${layout.closingLineEnding}`;
};

export const mapDocumentToSettingsFile = (request: {
  readonly document: unknown;
}): Result<VersionTwoSettingsFile, SettingsFileFault> => {
  const reserved = mapDocumentToReservedNameFault(request);
  if (reserved !== undefined) return { outcome: "failed", error: reserved };
  const read = readDocumentFields({ schema: settingsFileWireSchema, document: request.document });
  const renamed = mapDocumentToRenamedSettings(request);
  if (read.outcome === "failed" || renamed.length > 0) {
    const refused = read.outcome === "failed" ? read.error : [];
    return {
      outcome: "failed",
      error: {
        kind: "malformed",
        faults: [...mapRefusedFieldsToFaults({ fields: refused }), ...renamed],
      },
    };
  }
  const conventions = mapDocumentToConventions({
    document: {
      generated: read.value.generated,
      layers: read.value.layers,
      testFiles: read.value.testFiles,
      fixtures: read.value.fixtures,
    },
  });
  if (conventions.outcome === "failed") return conventions;
  const file = mapWireToSettingsFile({ wire: read.value, conventions: conventions.value });
  const collision = findRuleSetNameCollision({ names: file.ruleSets.map(({ name }) => name) });
  return collision === undefined
    ? { outcome: "ok", value: file }
    : { outcome: "failed", error: { kind: "rule-set-name-collision", ...collision } };
};

export const SETTINGS_FILE_FORMAT: SettingsFileFormat = {
  fileOf: mapDocumentToSettingsFile,
  mapSettingsToDocument,
  mapDocumentToText: mapDocumentToSettingsText,
  readLayersObjectForm,
  mapLayersToDocument,
};
