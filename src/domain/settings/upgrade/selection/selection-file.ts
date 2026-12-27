import type { RepoPath } from "../../../repository/repo-path-types.ts";
import type { EngineId, RuleSetName } from "../../../rule-set/identifier-types.ts";
import type { ClauseAddress } from "../../../rule-set/upgrade/clause-address-types.ts";
import type { ClauseIndex } from "../../../rule-set/upgrade/clause-address.ts";
import type { Assessment, UnpinnedForfeitureAssessment } from "../../assessment.ts";
import type { JsonSettingValues } from "../../clause-settings/json-setting-values.ts";
import type { CheckEditions } from "../../clause-settings/settled-edition.ts";
import type { EslintConfigLookup } from "../../eslint-config-lookup.ts";
import type { ReportOutput } from "../../report-output.ts";
import type { FileExceptionWhyChains } from "./file-exception-why-chains.ts";

export type RuleSetLocation =
  | { readonly location: "repo-root" }
  | { readonly location: "folder"; readonly path: RepoPath };

export type ClauseChoice =
  | { readonly state: "run"; readonly mechanism: EngineId }
  | { readonly state: "not-run" }
  | { readonly state: "not-adopted" };

export type UnrunState = Exclude<ClauseChoice["state"], "run">;

export type ListedClause = { readonly clause: ClauseAddress; readonly choice: ClauseChoice };

export type GivenClauseSettings = {
  readonly clause: ClauseAddress;
  readonly values: JsonSettingValues;
};

export type ConsumerSelectionFile = {
  readonly version: 1;
  readonly ruleSets: readonly (readonly [RuleSetName, RuleSetLocation])[];
  readonly clauses: ClauseIndex<ListedClause>;
  readonly exclude: readonly RepoPath[];
  readonly eslintConfigLookup?: EslintConfigLookup;
  readonly eslintConfigRoots: readonly RepoPath[];
  readonly fileExceptionWhyChains: FileExceptionWhyChains;
  readonly reportOutput: ReportOutput;
  readonly assessment: Assessment<UnpinnedForfeitureAssessment>;
  readonly clauseSettings: ClauseIndex<GivenClauseSettings>;
  readonly checkEditions: CheckEditions;
};
