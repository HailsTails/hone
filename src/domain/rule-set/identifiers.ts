import type { RuleSetName } from "./identifier-types.ts";

export const LOWERCASE_NAME = /^[a-z][a-z0-9-]*$/;

export const NOT_RUN = "not-run";

export const NOT_ADOPTED = "not-adopted";

export const isRuleSetName = (text: string): text is RuleSetName => LOWERCASE_NAME.test(text);
