type OutdatedForms = readonly ["version-one-file", "layers-object-form"];

export type OutdatedForm = OutdatedForms[number];

export const OUTDATED_FORMS: OutdatedForms = ["version-one-file", "layers-object-form"];

export type UpgradeNeeded = {
  readonly kind: "upgrade-needed";
  readonly path: string;
  readonly outdated: OutdatedForm;
};

export type ReservedRuleSetNameFault = {
  readonly kind: "reserved-rule-set-name";
  readonly name: string;
};

export type RuleSetNameCollisionFault = {
  readonly kind: "rule-set-name-collision";
  readonly name: string;
  readonly other: string;
};

export type RuleSetNameFailure = ReservedRuleSetNameFault | RuleSetNameCollisionFault;

export type SettingsFileFailure =
  | RuleSetNameFailure
  | UpgradeNeeded
  | { readonly kind: "config-absent"; readonly repo: string }
  | { readonly kind: "settings-in-both-versions"; readonly repo: string };
