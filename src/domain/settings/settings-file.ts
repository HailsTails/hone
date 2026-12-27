import { NAMED_FOLDER_KINDS } from "../records/hone-records/named-folder-kind.ts";
import type { RepoPath } from "../repository/repo-path-types.ts";
import type { RuleSetName } from "../rule-set/identifier-types.ts";
import {
  findReservedRuleSetName,
  findRuleSetNameCollision,
} from "../rule-set/team-rule-set-names.ts";
import type { ClauseSettingValues } from "../runner/runner-module-types.ts";
import type { ForfeitureAssessment, OverrideForfeiture } from "./assessment.ts";
import type { CheckEditions } from "./clause-settings/settled-edition.ts";
import type { ConventionsReading } from "./conventions.ts";
import type { EslintConfigLookup } from "./eslint-config-lookup.ts";
import type { ListedAddress } from "./listed-address.ts";
import type { VersionTwoReportOutput } from "./report-output.ts";
import type { SettingsFault } from "./settings-fault.ts";

export const SETTINGS_FILE_NAME = "hone.config.json";

export const VERSION_ONE_SETTINGS_FILE_NAME = "disciplines.json";

export type SettingsFileName = typeof SETTINGS_FILE_NAME | typeof VERSION_ONE_SETTINGS_FILE_NAME;

export const VERSION_ONE_PROJECTION_FILE_NAME = "disciplines.eslint.mjs";

export const PROJECTION_FILE_NAME = "hone.eslint.mjs";

export const VERSION_ONE_EXCEPTIONS_FILE_NAME = "discipline-exceptions.json";

export const VERSION_ONE_EXCEPTIONS_FOLDER_NAME = "discipline-exceptions";

export type RuleSetLocation =
  | { readonly location: "repo-root" }
  | { readonly location: "folder"; readonly path: RepoPath };

export type DeclaredRuleSet = { readonly name: RuleSetName; readonly location: RuleSetLocation };

export type CheckState =
  | { readonly state: "run"; readonly engine: string }
  | { readonly state: "not-run" }
  | { readonly state: "not-adopted" };

export type ListedCheck = { readonly address: ListedAddress; readonly state: CheckState };

export type GivenCheckSettings = {
  readonly address: ListedAddress;
  readonly values: ClauseSettingValues;
};

export type GivenForfeitureOverride = {
  readonly address: ListedAddress;
  readonly forfeiture: OverrideForfeiture;
};

export type EslintConfigLookupChoice =
  | { readonly lookup: "detected" }
  | { readonly lookup: "declared"; readonly value: EslintConfigLookup };

export type SettingsFile = {
  readonly exclude: readonly RepoPath[];
  readonly ruleSets: readonly DeclaredRuleSet[];
  readonly checks: readonly ListedCheck[];
  readonly checkSettings: readonly GivenCheckSettings[];
  readonly forfeiture: ForfeitureAssessment;
  readonly forfeitureOverrides: readonly GivenForfeitureOverride[];
  readonly reportOutput: VersionTwoReportOutput;
  readonly checkEditions: CheckEditions;
  readonly eslintConfigLookup: EslintConfigLookupChoice;
  readonly eslintConfigRoots: readonly RepoPath[];
  readonly conventions: ConventionsReading;
};

type ReservedRuleSetNameFault = { readonly kind: "reserved-rule-set-name"; readonly name: string };

type RuleSetNameCollisionFault = {
  readonly kind: "rule-set-name-collision";
  readonly name: string;
  readonly other: string;
};

export type SettingsFileFault =
  | { readonly kind: "malformed"; readonly faults: readonly SettingsFault[] }
  | ReservedRuleSetNameFault
  | RuleSetNameCollisionFault
  | { readonly kind: "layers-object-form" };

const mapReservedNameToFault = (name: string | undefined): ReservedRuleSetNameFault | undefined =>
  name === undefined ? undefined : { kind: "reserved-rule-set-name", name };

export const createHoneReservedRuleSetNameFault = (request: {
  readonly names: readonly string[];
}): ReservedRuleSetNameFault | undefined =>
  mapReservedNameToFault(findReservedRuleSetName(request));

export const createSettingsReservedRuleSetNameFault = (request: {
  readonly names: readonly string[];
}): ReservedRuleSetNameFault | undefined =>
  createHoneReservedRuleSetNameFault(request) ??
  mapReservedNameToFault(
    request.names.find((name) => NAMED_FOLDER_KINDS.some((kind) => kind === name)),
  );

export const createRuleSetNameCollisionFault = (request: {
  readonly names: readonly RuleSetName[];
}): RuleSetNameCollisionFault | undefined => {
  const collision = findRuleSetNameCollision(request);
  return collision === undefined ? undefined : { kind: "rule-set-name-collision", ...collision };
};

export const RENAMED_SETTINGS = [
  { name: "confinedOutsideDependencies", pieceName: "confinedPackages" },
] as const;

export const createEslintConfigLookupChoice = (request: {
  readonly declared: EslintConfigLookup | undefined;
}): EslintConfigLookupChoice =>
  request.declared === undefined
    ? { lookup: "detected" }
    : { lookup: "declared", value: request.declared };
