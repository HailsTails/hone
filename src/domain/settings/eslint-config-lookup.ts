type EslintConfigLookups = readonly ["nearest-to-file", "repository-root"];

export type EslintConfigLookup = EslintConfigLookups[number];

export const ESLINT_CONFIG_LOOKUPS: EslintConfigLookups = ["nearest-to-file", "repository-root"];
